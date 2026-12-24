import { Keypair } from '@stellar/stellar-sdk'
import { type AssembledTransaction, basicNodeSigner } from '@stellar/stellar-sdk/contract'
import { approve, submit } from './account'
import { Client, type Terms } from './contract.gen'
import { ActionError, explain, refusedByResult } from './errors'
import { Client as MoneyClient } from './money.gen'
import { HANDOUT, MONEY_ID, NETWORK, PASSPHRASE, ROLLCALL_ID } from './network'
import type { Passkey } from './passkey'
import type { Person } from './people'
import { accountExists } from './read'

/** Something that happened on the network, with the transaction that proves it. */
export interface Done<T> {
  value: T
  hash: string
}

/** How far an action has got: the dry run, then the passkey if the account has one, then signing and sending. */
export type Stage = 'asking' | 'approving' | 'writing'
export type Tell = (stage: Stage) => void

/** Signing happens in the browser and the key goes nowhere. */
const signedBy = ({ secret }: Pick<Person, 'secret'>) => {
  const key = Keypair.fromSecret(secret)
  return { ...NETWORK, publicKey: key.publicKey(), ...basicNodeSigner(key, PASSPHRASE) }
}
const moneyFor = (person: Pick<Person, 'secret'>) => new MoneyClient({ ...signedBy(person), contractId: MONEY_ID })

interface ResultLike<T> {
  isErr(): boolean
  unwrap(): T
  unwrapErr(): { message: string }
}

function unwrap<T>(result: ResultLike<T>): T {
  if (result.isErr()) throw refusedByResult(result.unwrapErr())
  return result.unwrap()
}

type Call<T> = (rollcall: Client) => Promise<AssembledTransaction<ResultLike<T>>>

/** How often to do a call again that collided with another one, and the longest pause before that. A ledger takes about 5 seconds. */
const MORE_TRIES = 4
const LONGEST_PAUSE = 4_000

/**
 * Two calls at the same moment can get in each other's way. When two schools open a course, both are prepared for the
 * same next number, and the second one fails. A transaction that failed changed nothing, so it is safe to prepare it
 * afresh and send that. One that may still go through is never repeated, and nobody is asked for a passkey twice.
 */
async function send<T>(person: Person, call: Call<T>, tell?: Tell, passkey?: Passkey): Promise<Done<T>> {
  for (let tries = 0; ; tries++) {
    try {
      return await sendOnce(person, call, tell, passkey)
    } catch (error) {
      const trouble = error as ActionError
      // It ran on the network and failed, and not because our contract said no.
      const collided = trouble.kind === 'other' && trouble.hash !== undefined
      if (!collided || passkey || tries === MORE_TRIES) throw trouble
    }
    // Those who collided would do it again if they all came back at the same moment.
    await new Promise((done) => setTimeout(done, Math.random() * LONGEST_PAUSE))
  }
}

/**
 * Checks the call with the network first, so a refusal costs nothing, then signs it and waits until it is final.
 * A family with a passkey is asked to approve it in between.
 */
async function sendOnce<T>(person: Person, call: Call<T>, tell?: Tell, passkey?: Passkey): Promise<Done<T>> {
  try {
    tell?.('asking')
    const tx = await call(new Client({ ...signedBy(person), contractId: ROLLCALL_ID }))
    unwrap(tx.result)
    if (passkey) {
      tell?.('approving')
      await approve(tx, person.address, passkey)
      unwrap(tx.result)
    }
    tell?.('writing')
    const { value, hash } = await submit(tx)
    return { value: unwrap(value), hash }
  } catch (error) {
    throw await explainFor(person, error)
  }
}

/** The SDK says "Account not found" whatever goes wrong while it looks one up. So look again before telling anyone that theirs is gone. */
async function explainFor({ secret }: Pick<Person, 'secret'>, error: unknown): Promise<ActionError> {
  const missing = error instanceof Error && error.message.startsWith('Account not found')
  if (!missing || (await accountExists(Keypair.fromSecret(secret).publicKey()))) return explain(error)
  return new ActionError(
    'This test account is not on the network any more. Stellar clears its test network a few times a year. Make a new account and try again.',
    'other',
    'NoAccount',
  )
}

const seconds = (n: number) => BigInt(Math.round(n))

export type NewCourse = Omit<Terms, 'school' | 'token' | 'starts' | 'gap' | 'objection' | 'silence'> &
  Record<'starts' | 'gap' | 'objection' | 'silence', number> & {
    /** The contract of the money it is paid in. The play money, unless told otherwise. */
    token?: string
  }

export const openCourse = (school: Person, terms: NewCourse, tell?: Tell): Promise<Done<number>> =>
  send(
    school,
    (rollcall) =>
      rollcall.open({
        terms: {
          token: MONEY_ID,
          ...terms,
          school: school.address,
          starts: seconds(terms.starts),
          gap: seconds(terms.gap),
          objection: seconds(terms.objection),
          silence: seconds(terms.silence),
        },
      }),
    tell,
  )

export const takeSeat = (family: Person, course: number, seat: number, tell?: Tell): Promise<Done<bigint>> =>
  send(family, (rollcall) => rollcall.join({ course, seat, family: family.address }), tell, family.passkey)

export const markClass = (school: Person, course: number, tell?: Tell): Promise<Done<number>> =>
  send(school, (rollcall) => rollcall.hold({ course }), tell)

export const collect = (school: Person, course: number, tell?: Tell): Promise<Done<bigint>> =>
  send(school, (rollcall) => rollcall.collect({ course }), tell)

export const stopCourse = (school: Person, course: number, tell?: Tell): Promise<Done<void>> =>
  send(school, (rollcall) => rollcall.stop({ course }), tell)

/** `accepts` is how many of the course's classes the family agrees were held. The rest are refunded as not held. */
export const leave = (family: Person, course: number, seat: number, accepts: number, tell?: Tell): Promise<Done<bigint>> =>
  send(family, (rollcall) => rollcall.leave({ course, seat, accepts }), tell, family.passkey)

/** The school ends this family's seat. The family gets back everything that is not final. */
export const removeSeat = (school: Person, course: number, seat: number, family: string, tell?: Tell): Promise<Done<bigint>> =>
  send(school, (rollcall) => rollcall.remove({ course, seat, family }), tell)

/** One transaction has room to report this many refunds. */
const REFUNDS_AT_ONCE = 30

/** Anyone can call this once the course is over. The money only ever goes to the families. */
export async function sendMoneyHome(anyone: Person, course: number, seats: number[], tell?: Tell): Promise<Done<bigint>> {
  let total = 0n
  let hash = ''
  let nothing: unknown
  for (let i = 0; i < Math.max(1, seats.length); i += REFUNDS_AT_ONCE) {
    const batch = seats.slice(i, i + REFUNDS_AT_ONCE)
    try {
      const done = await send(anyone, (rollcall) => rollcall.give_back({ course, seats: batch }), tell)
      total += done.value
      hash = done.hash
    } catch (error) {
      const trouble = explain(error)
      // Nobody in this batch can be paid. The families in the next one still can.
      if (trouble.reason === 'NothingToReturn') nothing = trouble
      else if (!hash) throw trouble
      else throw new ActionError(`Some families have their money by now, and the others do not. ${trouble.message}`, 'other', undefined, undefined, trouble.hash)
    }
  }
  if (!hash) throw nothing
  return { value: total, hash }
}

/** Fills a test account up with play money. */
export async function takeTestMoney(person: Pick<Person, 'address' | 'secret'>): Promise<void> {
  try {
    const tx = await moneyFor(person).take({ to: person.address })
    if (tx.result > 0n) await submit(tx)
  } catch (error) {
    throw await moneyTrouble(person, error)
  }
}

/** Fills a passkey's account up with play money. The key that pays its fees takes the money and passes all of it on. */
export async function sendTestMoney({ address, secret }: Pick<Person, 'address' | 'secret'>): Promise<void> {
  const payer = Keypair.fromSecret(secret).publicKey()
  await takeTestMoney({ address: payer, secret })
  try {
    await submit(await moneyFor({ secret }).transfer({ from: payer, to: address, amount: HANDOUT }))
  } catch (error) {
    throw await moneyTrouble({ secret }, error)
  }
}

/** Play money is not on any register, and nobody is worse off if it comes twice. So when its fate is unknown, just try again. */
async function moneyTrouble(person: Pick<Person, 'secret'>, error: unknown): Promise<ActionError> {
  const trouble = await explainFor(person, error)
  if (trouble.kind !== 'unknown') return trouble
  return new ActionError('The play money has not arrived yet. Wait a minute and try again.', 'unreachable')
}
