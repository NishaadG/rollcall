import { Contract, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk'
import { Client, type Course, type Seat } from './contract.gen'
import { explain } from './errors'
import { Client as MoneyClient } from './money.gen'
import { MONEY_ID, PASSPHRASE, ROLLCALL_ID, RPC_URL } from './network'

export type { Course, Seat }

/** One course and its seats. `seats[n]` is undefined when nobody has ever taken seat `n`. */
export interface CourseState {
  id: number
  course: Course
  seats: (Seat | undefined)[]
  /** The network's own clock when this was read, in seconds. */
  now: number
}

const network = { networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL }
const server = new rpc.Server(RPC_URL)
const rollcall = new Client({ ...network, contractId: ROLLCALL_ID })
const money = new MoneyClient({ ...network, contractId: MONEY_ID })

/** The most entries the network returns in one request. */
const MOST_ENTRIES = 200

export async function readCourse(id: number): Promise<CourseState> {
  try {
    const [reply, ledger] = await Promise.all([rollcall.course({ course: id }), server.getLatestLedger()])
    if (reply.result.isErr()) throw explain(reply.result.unwrapErr().message)
    const course = reply.result.unwrap()
    const keys = Array.from({ length: course.terms.seats }, (_, n) => ['Seat', id, n])
    const seats = await readEntries<Seat>(keys)
    return { id, course, seats: seats.map((s) => s && { ...s, until: s.until ?? undefined }), now: Number(ledger.closeTime) }
  } catch (error) {
    throw explain(error)
  }
}

/** Every course ever opened, newest first, as it was last saved on the network. */
export async function readCourses(): Promise<{ id: number; course: Course }[]> {
  try {
    const count = (await rollcall.courses()).result
    const ids = Array.from({ length: Math.min(count, MOST_ENTRIES) }, (_, n) => count - 1 - n)
    const courses = await readEntries<Course>(ids.map((id) => ['Course', id]))
    return ids.flatMap((id, i) => (courses[i] ? [{ id, course: courses[i] }] : []))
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

/** Reads saved entries straight from the ledger, in the order asked for. One request covers a whole class. */
async function readEntries<T>(keys: (string | number)[][]): Promise<(T | undefined)[]> {
  if (keys.length === 0) return []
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
  const { entries } = await server.getLedgerEntries(...ledgerKeys)
  const found = new Map<string, T>()
  for (const { val } of entries) {
    if (val.type !== 'contractData') continue
    found.set(keyName(scValToNative(val.value.key)), scValToNative(val.value.val) as T)
  }
  return keys.map((parts) => found.get(keyName(parts)))
}

const keyName = (parts: unknown[]) => parts.join('/')
