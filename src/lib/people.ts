import { useSyncExternalStore } from 'react'
import { newPerson, type Person, type Role } from '../chain/people'
import { takeTestMoney } from '../chain/act'

/** The test accounts this browser made. Their keys stay in this browser and only ever hold play money. */
const KEY = 'rollcall.people'

let people: Person[] = load()
const listeners = new Set<() => void>()

function load(): Person[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? (saved as Person[]) : []
  } catch {
    return []
  }
}

function save(next: Person[]): void {
  people = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // A browser that blocks storage still works until the page is closed.
  }
  for (const tell of listeners) tell()
}

addEventListener('storage', (event) => {
  if (event.key !== KEY) return
  people = load()
  for (const tell of listeners) tell()
})

export function usePeople(): Person[] {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell)
      return () => listeners.delete(tell)
    },
    () => people,
  )
}

export const nameOf = (address: string): string | undefined => people.find((p) => p.address === address)?.name

/** Opens a test account and remembers it here. Families also get play money to pay with. */
export async function addPerson(name: string, role: Role): Promise<Person> {
  const person = await newPerson(name, role)
  if (role === 'family') await takeTestMoney(person)
  save([...people, person])
  return person
}

/** Someone with no part in the course, to show that anyone at all can send the money home. */
export async function aStranger(): Promise<Person> {
  return people.find((p) => p.role === 'visitor') ?? (await addPerson('A stranger', 'visitor'))
}
