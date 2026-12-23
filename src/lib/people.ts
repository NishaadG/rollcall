import { Keypair } from '@stellar/stellar-sdk'
import { useSyncExternalStore } from 'react'
import { accountAddress } from '../chain/account'
import { takeTestMoney } from '../chain/act'
import { ROLLCALL_ID } from '../chain/network'
import { findPasskeyFamily, newPasskeyFamily, newPerson, type Person, type Role } from '../chain/people'
import { accountExists } from '../chain/read'

/**
 * The test accounts this browser can act for. Their keys stay in this browser and only ever hold play money.
 * The contract is part of the name, because people from another copy of it have no seats here, and may be gone altogether.
 */
const KEY = `rollcall.people.${ROLLCALL_ID}`
const ROLES: unknown[] = ['school', 'family', 'visitor'] satisfies Role[]

let people: Person[] = load()
const listeners = new Set<() => void>()

function load(): Person[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.flatMap(checked) : []
  } catch {
    return []
  }
}

/** Keeps an entry only if its key really belongs to its account. With any other key, every press would fail. */
function checked(saved: unknown): Person[] {
  const { name, role, address, secret, passkey } = Object(saved) as Record<keyof Person, unknown>
  if (typeof name !== 'string' || !ROLES.includes(role) || typeof secret !== 'string') return []
  try {
    const signer = Keypair.fromSecret(secret).publicKey()
    const person = { name, role: role as Role, secret }
    if (passkey === undefined) return address === signer ? [{ ...person, address: signer }] : []
    // A passkey's account is a contract, and where it is follows from the passkey and the key that pays its fees.
    const { id, key } = Object(passkey) as Record<'id' | 'key', unknown>
    if (typeof id !== 'string' || !/^([0-9a-f]{2})+$/.test(id) || typeof key !== 'string' || !/^04[0-9a-f]{128}$/.test(key)) return []
    return address === accountAddress(signer, id) ? [{ ...person, address, passkey: { id, key } }] : []
  } catch {
    return []
  }
}

function show(next: Person[]): void {
  people = next
  for (const tell of listeners) tell()
}

/** Everyone in either list. Another tab may have saved someone, and this one may know someone it could not save. */
const together = (here: Person[], stored: Person[]): Person[] => [...new Map([...here, ...stored].map((p) => [p.address, p])).values()]

function save(change: (known: Person[]) => Person[]): void {
  const next = change(together(people, load()))
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // A browser that blocks storage still works until the page is closed.
  }
  show(next)
}

const remember = (person: Person) => save((known) => [...known.filter((p) => p.address !== person.address), person])

// There is no window when a page is drawn outside a browser, as the tests do.
globalThis.addEventListener?.('storage', (event) => {
  // The key is null when everything was cleared at once.
  if (event.key !== KEY && event.key !== null) return
  show(event.newValue === null ? [] : together(people, load()))
})

export function usePeople(): Person[] {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell)
      return () => listeners.delete(tell)
    },
    () => people,
    () => people,
  )
}

export const nameOf = (address: string): string | undefined => people.find((p) => p.address === address)?.name

/** Opens a test account and remembers it here. Families also get play money to pay with. */
export async function addPerson(name: string, role: Role): Promise<Person> {
  const person = await newPerson(name, role)
  if (role === 'family') await takeTestMoney(person)
  remember(person)
  return person
}

/** Makes a passkey, opens an account that only it can spend from, and remembers here where that account is. */
export async function addPasskeyFamily(name: string): Promise<Person> {
  const family = await newPasskeyFamily(name)
  remember(family)
  return family
}

/** Finds a passkey's account again. The child's name was only ever in the browser, so a cleared one has to be told it. */
export async function findFamily(name: string): Promise<Person> {
  const found = await findPasskeyFamily()
  const family = { ...found, name: name || nameOf(found.address) || 'Your child' }
  remember(family)
  return family
}

/** Someone with no part in the course, to show that anyone at all can send the money home. */
export async function aStranger(): Promise<Person> {
  const known = people.find((p) => p.role === 'visitor')
  // Clearing the test network removes accounts, and one that is gone can do nothing any more.
  if (known && (await accountExists(known.address))) return known
  if (known) save((all) => all.filter((p) => p.address !== known.address))
  return addPerson('A stranger', 'visitor')
}
