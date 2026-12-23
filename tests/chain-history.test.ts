import { Address, Keypair, nativeToScVal, rpc } from '@stellar/stellar-sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readHistory } from '../src/chain/history'

const LATEST = 6_407_022
const OLDEST = LATEST - 120_959
const net = rpc.Server.prototype

type Ask = { startLedger?: number; endLedger?: number; cursor?: string; limit?: number }
let events: { id: string; ledger: number; topic: unknown[]; value: unknown; txHash: string; ledgerClosedAt: string }[]
let asked: Ask[]
let atOnce = 0
let mostAtOnce = 0

const idAt = (ledger: number, order: number) => `${String(BigInt(ledger) << 32n).padStart(19, '0')}-${String(order).padStart(10, '0')}`

function happen(ledger: number, name = 'class_marked', order = 0) {
  const data = name === 'class_marked' ? { class: ledger, seats: 3 } : {}
  events.push({
    id: idAt(ledger, order),
    ledger,
    topic: [nativeToScVal(name, { type: 'symbol' }), nativeToScVal(7, { type: 'u32' })],
    value: nativeToScVal(data),
    txHash: `tx${ledger}`,
    ledgerClosedAt: new Date(ledger * 5_000).toISOString(),
  })
}

/** Follows the rules of the real one: oldest first, 10,000 ledgers at a time, an end that is not included, and one page per request. */
async function getEvents({ startLedger, endLedger, cursor, limit = 100 }: Ask) {
  asked.push({ startLedger, endLedger, cursor, limit })
  if (cursor && (startLedger || endLedger)) throw { code: -32602, message: 'ledger ranges and cursor cannot both be set' }
  if (limit > 10_000) throw { code: -32602, message: 'limit must not exceed 10000' }
  const start = cursor ? Number(BigInt(cursor.split('-')[0]!) >> 32n) : startLedger!
  if (start < OLDEST || start > LATEST) throw { code: -32600, message: `startLedger must be within the ledger range: ${OLDEST} - ${LATEST}` }
  mostAtOnce = Math.max(mostAtOnce, ++atOnce)
  await new Promise((done) => setTimeout(done, 1))
  atOnce--
  const end = Math.min(endLedger ?? Infinity, start + 10_000, LATEST + 1)
  const found = events
    .filter((event) => event.ledger >= start && event.ledger < end && (!cursor || event.id > cursor))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .slice(0, limit)
  return { events: found, cursor: found.length === limit ? found.at(-1)!.id : `${(BigInt(end) << 32n) - 1n}-4294967295`, latestLedger: LATEST }
}

beforeEach(() => {
  ;[events, asked, atOnce, mostAtOnce] = [[], [], 0, 0]
  vi.spyOn(net, 'getHealth').mockResolvedValue({ status: 'healthy', latestLedger: LATEST, oldestLedger: OLDEST, ledgerRetentionWindow: 120_960 })
  vi.spyOn(net, 'getEvents').mockImplementation(getEvents as never)
})
afterEach(() => void vi.restoreAllMocks())

const ledgers = (lines: { hash: string }[]) => lines.map((line) => Number(line.hash.slice(2)))

describe('all of the history', () => {
  it('goes back as far as the network remembers, newest first', async () => {
    const week = Array.from({ length: 40 }, (_, n) => LATEST - n * 3_010)
    week.forEach((ledger) => happen(ledger))
    expect(ledgers(await readHistory(7, 'all'))).toEqual(week)
    expect(mostAtOnce).toBeLessThanOrEqual(4)
  })
  it('loses nothing where two pages meet', async () => {
    const around = Array.from({ length: 13 }, (_, n) => LATEST + 1 - 9_000 * (n + 1)).flatMap((edge) => [edge, edge - 1])
    around.forEach((ledger) => happen(ledger))
    expect(ledgers(await readHistory(7, 'all'))).toEqual(around)
  })
  it('stops at the opening of the course', async () => {
    happen(LATEST - 20, 'course_opened')
    happen(LATEST - 10)
    expect((await readHistory(7, 'all')).map((line) => line.kind)).toEqual(['marked', 'opened'])
    expect(asked).toHaveLength(1)
  })
})

describe('the latest history', () => {
  it('is only the newest page', async () => {
    happen(LATEST - 100_000)
    happen(LATEST - 8_000)
    expect(ledgers(await readHistory(7, 'latest'))).toEqual([LATEST - 8_000])
    expect(asked).toHaveLength(1)
  })
  it('includes the ledger that has just closed', async () => {
    happen(LATEST)
    expect(ledgers(await readHistory(7, 'latest'))).toEqual([LATEST])
  })
})

it.each(['all', 'latest'] as const)('reads on when a page is full, for %s', async (reach) => {
  for (let order = 0; order < 2_500; order++) happen(LATEST - 4_000 + (order % 50), 'class_marked', order)
  const lines = await readHistory(7, reach)
  expect(lines).toHaveLength(2_500)
  expect(new Set(lines.map((line) => line.id)).size).toBe(2_500)
  expect(lines.map((line) => line.id)).toEqual(events.map((event) => event.id).sort().reverse())
})

it('gives two events of one transaction a name of their own', async () => {
  happen(LATEST - 5, 'class_marked', 0)
  happen(LATEST - 5, 'collected', 1)
  const lines = await readHistory(7, 'latest')
  expect(lines.map(({ id, hash, kind }) => ({ id, hash, kind }))).toEqual([
    { id: idAt(LATEST - 5, 1), hash: `tx${LATEST - 5}`, kind: 'collected' },
    { id: idAt(LATEST - 5, 0), hash: `tx${LATEST - 5}`, kind: 'marked' },
  ])
})

describe('each thing that can happen', () => {
  const family = Keypair.random().publicKey()
  const u32 = (n: number) => nativeToScVal(n, { type: 'u32' })
  const money = nativeToScVal(140n, { type: 'i128' })
  const says = (name: string, data: Record<string, unknown>, who?: string) => {
    happen(LATEST, name)
    const event = events.at(-1)!
    if (who) event.topic.push(new Address(who).toScVal())
    event.value = nativeToScVal(data)
  }

  // The names and the order are the contract's own, from `types.rs`.
  it.each<[string, Record<string, unknown>, boolean, object]>([
    ['joined', { seat: u32(2), paid: money }, true, { kind: 'joined', family, seat: 2, amount: 140n }],
    ['class_marked', { class: u32(3), seats: u32(4) }, false, { kind: 'marked', number: 3, seats: 4 }],
    ['refunded', { seat: u32(1), amount: money, not_held: u32(1) }, true, { kind: 'left', family, seat: 1, amount: 140n, notHeld: 1 }],
    ['removed', { seat: u32(1) }, false, { kind: 'removed', seat: 1 }],
    ['owed', { seat: u32(1), amount: money }, true, { kind: 'owed', family, amount: 140n }],
    ['claimed', { amount: money }, true, { kind: 'claimed', family, amount: 140n }],
    ['course_stopped', {}, false, { kind: 'stopped' }],
    ['collected', { amount: money }, false, { kind: 'collected', amount: 140n }],
  ])('%s', async (name, data, hasFamily, line) => {
    says(name, data, hasFamily ? family : undefined)
    expect(await readHistory(7, 'latest')).toEqual([expect.objectContaining(line)])
  })
  it('leaves out what it does not know', async () => {
    says('something_new', {})
    expect(await readHistory(7, 'latest')).toEqual([])
  })
})
