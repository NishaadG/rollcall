import { Keypair } from '@stellar/stellar-sdk'
import { ActionError } from './errors'
import { FRIENDBOT } from './network'

export type Role = 'centre' | 'family' | 'visitor'

/** A throwaway test account that lives in this browser. The name never leaves it. */
export interface Person {
  name: string
  role: Role
  address: string
  secret: string
}

/** Makes a new account and has the test network fund it, so the person needs no wallet. */
export async function newPerson(name: string, role: Role): Promise<Person> {
  const key = Keypair.random()
  await fund(key.publicKey())
  return { name, role, address: key.publicKey(), secret: key.secret() }
}

async function fund(address: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const reply = await fetch(`${FRIENDBOT}?addr=${address}`).catch(() => undefined)
    if (reply?.ok) return
    if (attempt === 4) throw new ActionError('The Stellar test network could not open a test account. Try again in a minute.')
    await new Promise((done) => setTimeout(done, 1500 * attempt))
  }
}
