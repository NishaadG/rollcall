import type { Happened } from '../chain/history'
import { contractLink, ROLLCALL_ID, txLink } from '../chain/network'
import { count, dollars, short } from '../lib/words'

type Name = (address: string) => string | undefined

function sentence(line: Happened, lines: Happened[], nameOf: Name): string {
  const who = (address: string) => nameOf(address) ?? short(address)
  switch (line.kind) {
    case 'opened': return 'The school opened the course'
    case 'joined': return `${who(line.family)}: paid ${dollars(line.amount)}`
    case 'marked': return `Class ${line.number} marked for ${count(line.seats, 'family', 'families')}`
    case 'left':
      return line.notHeld > 0
        ? `${who(line.family)}: said ${count(line.notHeld, 'class', 'classes')} did not happen, and got ${dollars(line.amount)} back`
        : `${who(line.family)}: got ${dollars(line.amount)} back`
    case 'removed': {
      // The event names only the seat. What the family got back is in the same transaction, with its account.
      const paid = lines.find((other) => other.hash === line.hash && 'family' in other)
      return paid && 'family' in paid ? `The school ended the seat of ${who(paid.family)}` : 'The school ended a seat'
    }
    case 'owed': return `${who(line.family)}: ${dollars(line.amount)} could not be paid out, so it waits in the contract for them`
    case 'claimed': return `${who(line.family)}: got the ${dollars(line.amount)} that was waiting`
    case 'stopped': return 'The school ended the course'
    case 'collected': return `The school collected ${dollars(line.amount)}`
  }
}

interface Props {
  lines: Happened[]
  /** Why the list could not be read. */
  error?: string
  /** What was written down at the time, for when the network has dropped the details. */
  saved: { what: string; hash: string }[]
  nameOf: Name
}

/** Everything that happened, read from the network rather than from this site, with a link to check each line. */
export function History({ lines, error, saved, nameOf }: Props) {
  const known = new Set(lines.map(({ hash }) => hash))
  const kept = saved.filter(({ hash }) => !known.has(hash)).toReversed()
  const shown = [
    ...lines.map((line) => ({ key: line.id, says: sentence(line, lines, nameOf), hash: line.hash })),
    ...kept.map(({ what, hash }) => ({ key: hash, says: what, hash })),
  ]
  const cut = lines.length > 0 && kept.length === 0 && !lines.some(({ kind }) => kind === 'opened')
  return (
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title">On the record</h2>
      {error && <p className="warn">The newest steps may be missing. {error}</p>}
      {lines.length === 0 && kept.length > 0 && <p className="lead">The network drops these details after about a week, so they were saved when the course ran.</p>}
      {cut && <p className="lead">The oldest steps are not here. The network drops the details after about a week.</p>}
      {shown.length > 0 ? (
        <ol>
          {shown.map(({ key, says, hash }) => (
            <li key={key}>
              <span>{says}</span>
              <a href={txLink(hash)} target="_blank" rel="noreferrer">
                See proof<span className="sr"> of “{says}” (opens stellar.expert)</span>
              </a>
            </li>
          ))}
        </ol>
      ) : (
        !error && <p className="lead">Nothing to show. A new step takes a few seconds to appear, and the network drops the details after about a week.</p>
      )}
      <p className="small">
        Every line is a transaction with <a href={contractLink(ROLLCALL_ID)} target="_blank" rel="noreferrer">the contract, here on stellar.expert</a>.
        Names stay in your browser. The network sees account numbers.
      </p>
    </section>
  )
}
