import { nativeToScVal, type rpc, scValToNative } from '@stellar/stellar-sdk'
import { explain } from './errors'
import { ROLLCALL_ID, server } from './network'

/** One line of a course's history, read from the network. The network gives each event an id that never changes. */
export type Happened = { id: string; hash: string; at: number } & (
  | { kind: 'opened' }
  | { kind: 'joined'; family: string; seat: number; amount: bigint }
  | { kind: 'marked'; number: number; seats: number }
  | { kind: 'left'; family: string; seat: number; amount: bigint; notHeld: number }
  | { kind: 'removed'; seat: number }
  | { kind: 'owed'; family: string; amount: bigint }
  | { kind: 'claimed'; family: string; amount: bigint }
  | { kind: 'stopped' }
  | { kind: 'collected'; amount: bigint }
)

/** The network searches at most 10,000 ledgers per request. A few less leave room for those that close in the meantime. */
const PAGE = 9_000
/** The most events to take in one request. When a reply holds this many, there may be more behind it. */
const FULL = 1_000
const REQUESTS_AT_ONCE = 4
/** The oldest ledgers are dropped while we read, and asking for one that is gone is an error. */
const MARGIN = 100

/**
 * What happened in a course, newest first. `latest` covers about the last half a day. `all` goes back to the opening of
 * the course, or as far as the network remembers, which is about a week.
 */
export async function readHistory(course: number, reach: 'all' | 'latest'): Promise<Happened[]> {
  try {
    const { latestLedger, oldestLedger } = await server.getHealth()
    const topics = [['*', nativeToScVal(course, { type: 'u32' }).toXDR('base64'), '**']]
    const filters: rpc.Api.EventFilter[] = [{ type: 'contract', contractIds: [ROLLCALL_ID], topics }]
    const oldest = oldestLedger + MARGIN
    let from = Math.max(latestLedger - PAGE + 1, oldest)
    // The newest page has no end, or it would miss the ledger that has just closed.
    const lines = await readPage(filters, from)
    while (reach === 'all' && from > oldest && !lines.some((line) => line.kind === 'opened')) {
      const pages: Promise<Happened[]>[] = []
      for (; from > oldest && pages.length < REQUESTS_AT_ONCE; from = Math.max(from - PAGE, oldest)) {
        pages.push(readPage(filters, Math.max(from - PAGE, oldest), from))
      }
      lines.push(...(await Promise.all(pages)).flat())
    }
    return newestFirst(lines)
  } catch (error) {
    throw explain(error)
  }
}

/** Puts readings together, with each event once. Ids sort in the order things happened. */
export function newestFirst(lines: Happened[]): Happened[] {
  return [...new Map(lines.map((line) => [line.id, line])).values()].sort((a, b) => (a.id < b.id ? 1 : -1))
}

/** From one ledger up to, but not including, another. */
async function readPage(filters: rpc.Api.EventFilter[], startLedger: number, endLedger?: number): Promise<Happened[]> {
  const lines: Happened[] = []
  let reply = await server.getEvents({ filters, startLedger, endLedger, limit: FULL })
  for (;;) {
    lines.push(...reply.events.map(toLine).filter((line) => line !== undefined))
    if (reply.events.length < FULL) return lines
    // Going on from a full reply can run past the end of this page. `newestFirst` drops what was read twice.
    reply = await server.getEvents({ filters, cursor: reply.cursor, limit: FULL })
  }
}

function toLine(event: rpc.Api.EventResponse): Happened | undefined {
  const [name, , who] = event.topic.map((topic) => scValToNative(topic) as unknown) as [string, number, string]
  const data = scValToNative(event.value) as Record<string, never>
  const line = { id: event.id, hash: event.txHash, at: Date.parse(event.ledgerClosedAt) / 1000 }
  switch (name) {
    case 'course_opened':
      return { ...line, kind: 'opened' }
    case 'joined':
      return { ...line, kind: 'joined', family: who, seat: data.seat!, amount: data.paid! }
    case 'class_marked':
      return { ...line, kind: 'marked', number: data.class!, seats: data.seats! }
    case 'refunded':
      return { ...line, kind: 'left', family: who, seat: data.seat!, amount: data.amount!, notHeld: data.not_held! }
    case 'removed':
      return { ...line, kind: 'removed', seat: data.seat! }
    case 'owed':
      return { ...line, kind: 'owed', family: who, amount: data.amount! }
    case 'claimed':
      return { ...line, kind: 'claimed', family: who, amount: data.amount! }
    case 'course_stopped':
      return { ...line, kind: 'stopped' }
    case 'collected':
      return { ...line, kind: 'collected', amount: data.amount! }
    default:
      return undefined
  }
}
