import { Keypair } from '@stellar/stellar-sdk'
import { type AssembledTransaction, basicNodeSigner } from '@stellar/stellar-sdk/contract'
import { approve } from './account'
import { Client, type Terms } from './contract.gen'
import { ActionError, explain } from './errors'
import { Client as MoneyClient } from './money.gen'
import { HANDOUT, MONEY_ID, PASSPHRASE, ROLLCALL_ID, RPC_URL } from './network'
import type { Person } from './people'

/** Something that happened on the network, with the transaction that proves it. */
export interface Done<T> {
  value: T
  hash: string
}

const network = { networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL }

/** Signing happens in the browser and the key goes nowhere. */
const signedBy = ({ secret }: Pick<Person, 'secret'>) => {
  const key = Keypair.fromSecret(secret)
  return { ...network, publicKey: key.publicKey(), ...basicNodeSigner(key, PASSPHRASE) }
}
const as = (person: Person) => new Client({ ...signedBy(person), contractId: ROLLCALL_ID })

interface ResultLike<T> {
  isErr(): boolean
  unwrap(): T
  unwrapErr(): { message: string }
}

function unwrap<T>(result: ResultLike<T>): T {
  if (result.isErr()) throw explain(result.unwrapErr().message)
  return result.unwrap()
}

/**
 * Checks the call with the network first, so a refusal costs nothing, then signs it and waits until it is final.
 * A family with a passkey is asked to approve it in between.
 */
async function send<T>(call: Promise<AssembledTransaction<ResultLike<T>>>, family?: Person): Promise<Done<T>> {
  try {
    const tx = await call
    unwrap(tx.result)
    if (family?.passkey) {
      await approve(tx, family.address, family.passkey)
      unwrap(tx.result)
    }
    const sent = await tx.signAndSend()
    const hash = sent.sendTransactionResponse?.hash
    if (!hash) throw new ActionError('The network did not accept the transaction. Try again.')
    return { value: unwrap(sent.result), hash }
  } catch (error) {
    throw explain(error)
  }
}

const seconds = (n: number) => BigInt(Math.round(n))

export type NewCourse = Omit<Terms, 'centre' | 'token' | 'starts' | 'gap' | 'objection' | 'silence'> &
  Record<'starts' | 'gap' | 'objection' | 'silence', number>

export const openCourse = (centre: Person, terms: NewCourse): Promise<Done<number>> =>
  send(
    as(centre).open({
      terms: {
        ...terms,
        centre: centre.address,
        token: MONEY_ID,
        starts: seconds(terms.starts),
        gap: seconds(terms.gap),
        objection: seconds(terms.objection),
        silence: seconds(terms.silence),
      },
    }),
  )

export const takeSeat = (family: Person, course: number, seat: number): Promise<Done<bigint>> =>
  send(as(family).join({ course, seat, family: family.address }), family)

export const markClass = (centre: Person, course: number): Promise<Done<number>> => send(as(centre).hold({ course }))

export const collect = (centre: Person, course: number): Promise<Done<bigint>> => send(as(centre).collect({ course }))

export const stopCourse = (centre: Person, course: number): Promise<Done<void>> => send(as(centre).stop({ course }))

/** `accepts` is how many of the course's classes the family agrees were held. The rest are refunded as not held. */
export const leave = (family: Person, course: number, seat: number, accepts: number): Promise<Done<bigint>> =>
  send(as(family).leave({ course, seat, accepts }), family)

/** The school ends a seat. The family gets back everything that is not final. */
export const removeSeat = (centre: Person, course: number, seat: number): Promise<Done<bigint>> =>
  send(as(centre).remove({ course, seat }))

/** One transaction has room to report this many refunds. */
const REFUNDS_AT_ONCE = 30

/** Anyone can call this once the course is over. The money only ever goes to the families. */
export async function sendMoneyHome(anyone: Person, course: number, seats: number[]): Promise<Done<bigint>> {
  let total = 0n
  let hash = ''
  for (let i = 0; i < Math.max(1, seats.length); i += REFUNDS_AT_ONCE) {
    const done = await send(as(anyone).give_back({ course, seats: seats.slice(i, i + REFUNDS_AT_ONCE) }))
    total += done.value
    hash = done.hash
  }
  return { value: total, hash }
}

/** Fills a test account up with play money. */
export async function takeTestMoney(person: Pick<Person, 'address' | 'secret'>): Promise<void> {
  try {
    const tx = await new MoneyClient({ ...signedBy(person), contractId: MONEY_ID }).take({ to: person.address })
    if (tx.result > 0n) await tx.signAndSend()
  } catch (error) {
    throw explain(error)
  }
}

/** Fills a passkey's account up with play money. The key that pays its fees takes the money and passes all of it on. */
export async function sendTestMoney({ address, secret }: Pick<Person, 'address' | 'secret'>): Promise<void> {
  const payer = Keypair.fromSecret(secret).publicKey()
  await takeTestMoney({ address: payer, secret })
  try {
    const money = new MoneyClient({ ...signedBy({ secret }), contractId: MONEY_ID })
    await (await money.transfer({ from: payer, to: address, amount: HANDOUT })).signAndSend()
  } catch (error) {
    throw explain(error)
  }
}
