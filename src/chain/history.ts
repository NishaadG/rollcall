import { nativeToScVal, rpc, scValToNative } from '@stellar/stellar-sdk'
import { explain } from './errors'
import { ROLLCALL_ID, RPC_URL } from './network'

/** One line of a course's history, read from the network. */
export type Happened = { hash: string; at: number } & (
  | { kind: 'opened' }
  | { kind: 'joined'; family: string; seat: number; amount: bigint }
  | { kind: 'marked'; number: number; seats: number }
  | { kind: 'left'; family: string; seat: number; amount: bigint; notHeld: number }
  | { kind: 'removed'; seat: number }
  | { kind: 'stopped' }
  | { kind: 'collected'; amount: bigint }
)

const server = new rpc.Server(RPC_URL)

/** The network searches this many ledgers per request, about half a day. */
const PAGE = 9_000

/** Everything that happened in a course lately, newest first. The network keeps about a week of history. */
export async function readHistory(course: number, pages = 1): Promise<Happened[]> {
  try {
    const { latestLedger, oldestLedger } = await server.getHealth()
    const topics = [['*', nativeToScVal(course, { type: 'u32' }).toXDR('base64'), '**']]
    const starts = Array.from({ length: pages }, (_, n) => latestLedger - PAGE * (n + 1)).filter((from) => from + PAGE > oldestLedger)
    const replies = await Promise.all(
      starts.map((from) =>
        server.getEvents({
          startLedger: Math.max(from, oldestLedger + 100),
          endLedger: from + PAGE,
          filters: [{ type: 'contract', contractIds: [ROLLCALL_ID], topics }],
          limit: 1_000,
        }),
      ),
    )
    return replies.flatMap((reply) => reply.events.map(toLine).toReversed()).filter((line) => line !== undefined)
  } catch (error) {
    throw explain(error)
  }
}

function toLine(event: rpc.Api.EventResponse): Happened | undefined {
  const [name, , who] = event.topic.map((topic) => scValToNative(topic) as unknown) as [string, number, string]
  const data = scValToNative(event.value) as Record<string, never>
  const line = { hash: event.txHash, at: Date.parse(event.ledgerClosedAt) / 1000 }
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
    case 'course_stopped':
      return { ...line, kind: 'stopped' }
    case 'collected':
      return { ...line, kind: 'collected', amount: data.amount! }
    default:
      return undefined
  }
}
