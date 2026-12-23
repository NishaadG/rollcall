import { Contract, Keypair, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk'
import { Client, type Course, type Seat } from './contract.gen'
import { explain, refusedByResult } from './errors'
import { Client as MoneyClient } from './money.gen'
import { MONEY_ID, PASSPHRASE, ROLLCALL_ID, RPC_URL, server } from './network'

export type { Course, Seat }

/** One course and its seats. `seats[n]` is undefined when nobody has ever taken seat `n`. */
export interface CourseState {
  id: number
  course: Course
  seats: (Seat | undefined)[]
  /** The network's own clock when this was read, in seconds. */
  now: number
}

const network = { networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL, server }
const rollcall = new Client({ ...network, contractId: ROLLCALL_ID })
const money = new MoneyClient({ ...network, contractId: MONEY_ID })

/** The most entries the network returns in one request. */
const MOST_ENTRIES = 200
/** A long list must not turn into a burst that the network refuses. */
const REQUESTS_AT_ONCE = 4

export async function readCourse(id: number): Promise<CourseState> {
  try {
    const [reply, now] = await Promise.all([rollcall.course({ course: id }), readClock()])
    if (reply.result.isErr()) throw refusedByResult(reply.result.unwrapErr())
    const course = reply.result.unwrap()
    const keys = Array.from({ length: course.terms.seats }, (_, n) => ['Seat', id, n])
    const seats = await readEntries<Seat>(keys)
    return { id, course, seats: seats.map((s) => s && { ...s, until: s.until ?? undefined }), now }
  } catch (error) {
    throw explain(error)
  }
}

/** Every course ever opened, newest first, as it was last saved on the network, and the network's time when they were read. */
export async function readCourses(): Promise<{ now: number; courses: { id: number; course: Course }[] }> {
  try {
    const [{ result: count }, now] = await Promise.all([rollcall.courses(), readClock()])
    const ids = Array.from({ length: count }, (_, n) => count - 1 - n)
    const courses = await readEntries<Course>(ids.map((id) => ['Course', id]))
    return { now, courses: ids.flatMap((id, i) => (courses[i] ? [{ id, course: courses[i] }] : [])) }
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

/** Reads saved entries straight from the ledger, in the order asked for. One request covers a whole class. */
async function readEntries<T>(keys: (string | number)[][]): Promise<(T | undefined)[]> {
  const contract = new Contract(ROLLCALL_ID).address().toScAddress()
  const ledgerKeys = keys.map((parts) =>
    xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract,
        key: nativeToScVal(parts, { type: parts.map((part) => (typeof part === 'string' ? 'symbol' : 'u32')) }),
        durability: xdr.ContractDataDurability.persistent,
      }),
    ),
  )
  const found = new Map<string, T>()
  const batches = Array.from({ length: Math.ceil(keys.length / MOST_ENTRIES) }, (_, n) =>
    ledgerKeys.slice(n * MOST_ENTRIES, (n + 1) * MOST_ENTRIES),
  ).values()
  const takeBatches = async () => {
    for (const batch of batches) {
      const { entries } = await server.getLedgerEntries(...batch)
      for (const { val } of entries) {
        if (val.type !== 'contractData') continue
        found.set(keyName(scValToNative(val.value.key)), scValToNative(val.value.val) as T)
      }
    }
  }
  // They all take from the same list, so each batch is read once.
  await Promise.all(Array.from({ length: REQUESTS_AT_ONCE }, takeBatches))
  return keys.map((parts) => found.get(keyName(parts)))
}

const keyName = (parts: unknown[]) => parts.join('/')
