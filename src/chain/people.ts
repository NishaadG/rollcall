import { Keypair } from '@stellar/stellar-sdk'
import { accountAddress, openAccount, readOwner } from './account'
import { sendTestMoney } from './act'
import { ActionError, explain } from './errors'
import { FRIENDBOT } from './network'
import { findPasskey, makePasskey, type Passkey } from './passkey'
import { readBalance } from './read'

export type Role = 'centre' | 'family' | 'visitor'

/** A test account that this browser can act for. The name never leaves the browser. */
export interface Person {
  name: string
  role: Role
  address: string
  /** Signs for the account. When there is a passkey it only pays the network's fees, and cannot touch the money. */
  secret: string
  /** The one thing that can spend from the account, when it was opened with a passkey. */
  passkey?: Passkey
}

/** Makes a new account and has the test network fund it, so the person needs no wallet. */
export async function newPerson(name: string, role: Role): Promise<Person> {
  const key = Keypair.random()
  await fund(key.publicKey())
  return { name, role, address: key.publicKey(), secret: key.secret() }
}

/** Makes a passkey and opens an account that belongs to it, with play money inside. */
export async function newPasskeyFamily(name: string): Promise<Person> {
  const { seed, ...passkey } = await makePasskey()
  const payer = Keypair.fromRawEd25519Seed(seed)
  await fund(payer.publicKey())
  try {
    const family: Person = { name, role: 'family', address: await openAccount(payer, passkey), secret: payer.secret(), passkey }
    await sendTestMoney(family)
    return family
  } catch (error) {
    throw explain(error)
  }
}

/** Finds a passkey's account again. It needs the passkey and the network, and nothing saved in this browser. */
export async function findPasskeyFamily(): Promise<Omit<Person, 'name'>> {
  const { id, seed } = await findPasskey()
  const payer = Keypair.fromRawEd25519Seed(seed)
  const address = accountAddress(payer.publicKey(), id)
  try {
    const key = await readOwner(address)
    if (!key) throw new ActionError('That passkey has no account on the test network. Pick another one, or make a new one.')
    const family: Omit<Person, 'name'> = { role: 'family', address, secret: payer.secret(), passkey: { id, key } }
    // Only if the page was closed after the account was opened and before the money reached it.
    if ((await readBalance(address)) === 0n) await sendTestMoney(family)
    return family
  } catch (error) {
    throw explain(error)
  }
}

async function fund(address: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const reply = await fetch(`${FRIENDBOT}?addr=${address}`).catch(() => undefined)
    if (reply?.ok) return
    if (attempt === 4) throw new ActionError('The Stellar test network could not open a test account. Try again in a minute.')
    await new Promise((done) => setTimeout(done, 1500 * attempt))
  }
}
