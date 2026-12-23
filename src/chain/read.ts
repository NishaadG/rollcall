import { Contract, Keypair, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk'
import { Client, type Course, type Seat } from './contract.gen'
import { ActionError, explain, refusedByResult } from './errors'
import { Client as MoneyClient } from './money.gen'
import { MONEY_ID, NETWORK, ROLLCALL_ID, server } from './network'

export type { Course, Seat }

/** One course and its seats. `seats[n]` is undefined when nobody has ever taken seat `n`. */
export interface CourseState {
  id: number
  course: Course
  seats: (Seat | undefined)[]
  /** The network's own clock when this was read, in seconds. */
  now: number
  /** The ledger all of this comes from. */
  ledger: number
}

const rollcall = new Client({ ...NETWORK, contractId: ROLLCALL_ID })
const money = new MoneyClient({ ...NETWORK, contractId: MONEY_ID })

/** The most entries the network returns in one request. */
const MOST_ENTRIES = 200
/** A long list must not turn into a burst that the network refuses. */
const REQUESTS_AT_ONCE = 4

/** The newest ledger that one of our own transactions went into. */
let ours = 0
/** Any reading after this has to be at least as new, or the page would show things as they were before the press. */
export function wroteIn(ledger: number): void {
  ours = Math.max(ours, ledger)
}

/** The network's computers can be a ledger or two apart, and a ledger takes about 5 seconds. */
const MOST_READINGS = 8
const BETWEEN_READINGS = 1_000

/** Reads a course and its seats as they were at one moment, which is not before our own last transaction. */
export async function readCourse(id: number): Promise<CourseState> {
  try {
    for (let readings = 1; ; readings++) {
      const [{ course, seats, oldest, newest }, clock] = await Promise.all([readTogether(id), server.getLatestLedger()])
      const oneMoment = oldest === newest && oldest >= Math.max(ours, clock.sequence)
      // If the network stays behind, an older reading is still better than none.
      if (oneMoment || readings === MOST_READINGS) return { id, course, seats, now: Number(clock.closeTime), ledger: oldest }
      await new Promise((done) => setTimeout(done, BETWEEN_READINGS))
    }
  } catch (error) {
    throw explain(error)
  }
}

/** How many seats each course has. It never changes, so it is asked once, and then the course and its seats fit in one request. */
const places = new Map<number, number>()

async function readTogether(id: number) {
  const length = places.get(id) ?? (await askPlaces(id))
  places.set(id, length)
  const keys = [['Course', id], ...Array.from({ length }, (_, n) => ['Seat', id, n])]
  const { found, ...ledgers } = await readEntries<Course | Seat>(keys)
  const [course, ...seats] = found as [Course | undefined, ...(Seat | undefined)[]]
  if (!course) {
    // It was there before. The contract knows best what is wrong, and if it can still answer, this was only a hiccup.
    places.delete(id)
    await askPlaces(id)
    throw new ActionError('The Stellar test network did not answer. Wait a few seconds and try again.', 'unreachable')
  }
  return { course, seats: seats.map((s) => s && { ...s, until: s.until ?? undefined }), ...ledgers }
}

/** Asks the contract itself, which can say that there is no such course. */
async function askPlaces(id: number): Promise<number> {
  const { result } = await rollcall.course({ course: id })
  if (result.isErr()) throw refusedByResult(result.unwrapErr())
  return result.unwrap().terms.seats
}

/** Which of these accounts have had a seat in a course. The contract remembers that for good, even when another family has the seat now. */
export async function whoJoined(course: number, accounts: string[]): Promise<string[]> {
  try {
    const { found } = await readEntries<null>(accounts.map((account) => ['Joined', course, account]))
    return accounts.filter((_, i) => found[i] !== undefined)
  } catch (error) {
    throw explain(error)
  }
}

/** Every course ever opened, newest first, as it was last saved on the network, and the network's time when they were read. */
export async function readCourses(): Promise<{ now: number; courses: { id: number; course: Course }[] }> {
  try {
    const [{ result: count }, now] = await Promise.all([rollcall.courses(), readClock()])
    const ids = Array.from({ length: count }, (_, n) => count - 1 - n)
    const { found } = await readEntries<Course>(ids.map((id) => ['Course', id]))
    return { now, courses: ids.flatMap((id, i) => (found[i] ? [{ id, course: found[i] }] : [])) }
  } catch (error) {
    throw explain(error)
  }
}

/** The network's own time, in seconds. The contract goes by this one, and a computer's clock can be minutes away from it. */
export async function readClock(): Promise<number> {
  try {
    return Number((await server.getLatestLedger()).closeTime)
  } catch (error) {
    throw explain(error)
  }
}

export async function readBalance(address: string): Promise<bigint> {
  try {
    return (await money.balance({ id: address })).result
  } catch (error) {
    throw explain(error)
  }
}

/** Whether an account is on the network: a plain one, or a passkey's, which is a contract. Clearing the test network removes both. */
export async function accountExists(address: string): Promise<boolean> {
  const key = address.startsWith('C')
    ? new Contract(address).getFootprint()
    : xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(address).xdrAccountId() }))
  try {
    return (await server.getLedgerEntries(key)).entries.length > 0
  } catch (error) {
    throw explain(error)
  }
}

/** A name first, and then numbers or accounts, as in the contract's `Key`. */
const typeOf = (part: string | number, n: number) => (n === 0 ? 'symbol' : typeof part === 'string' ? 'address' : 'u32')

/** Reads saved entries straight from the ledger, in the order asked for, and says which ledgers they come from. */
async function readEntries<T>(keys: (string | number)[][]): Promise<{ found: (T | undefined)[]; oldest: number; newest: number }> {
  const contract = new Contract(ROLLCALL_ID).address().toScAddress()
  const ledgerKeys = keys.map((parts) =>
    xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract,
        key: nativeToScVal(parts, { type: parts.map(typeOf) }),
        durability: xdr.ContractDataDurability.persistent,
      }),
    ),
  )
  const byName = new Map<string, T>()
  const ledgers: number[] = []
  const batches = Array.from({ length: Math.ceil(keys.length / MOST_ENTRIES) }, (_, n) =>
    ledgerKeys.slice(n * MOST_ENTRIES, (n + 1) * MOST_ENTRIES),
  ).values()
  const takeBatches = async () => {
    for (const batch of batches) {
      const { entries, latestLedger } = await server.getLedgerEntries(...batch)
      ledgers.push(latestLedger)
      for (const { val } of entries) {
        if (val.type !== 'contractData') continue
        byName.set(keyName(scValToNative(val.value.key)), scValToNative(val.value.val) as T)
      }
    }
  }
  // They all take from the same list, so each batch is read once.
  await Promise.all(Array.from({ length: REQUESTS_AT_ONCE }, takeBatches))
  return { found: keys.map((parts) => byName.get(keyName(parts))), oldest: Math.min(...ledgers), newest: Math.max(...ledgers) }
}

const keyName = (parts: unknown[]) => parts.join('/')
