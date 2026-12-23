import type { Happened } from '../chain/history'
import { contractLink, ROLLCALL_ID, txLink } from '../chain/network'
import { count, dollars, short } from '../lib/words'

type Name = (address: string) => string | undefined

function sentence(line: Happened, nameOf: Name): string {
  const who = (address: string) => nameOf(address) ?? short(address)
  switch (line.kind) {
    case 'opened': return 'The school opened the course'
    case 'joined': return `${who(line.family)}: paid ${dollars(line.amount)}`
    case 'marked': return `Class ${line.number} marked for ${count(line.seats, 'family', 'families')}`
    case 'left':
      return line.notHeld > 0
        ? `${who(line.family)}: said ${count(line.notHeld, 'class', 'classes')} did not happen, and got ${dollars(line.amount)} back`
        : `${who(line.family)}: got ${dollars(line.amount)} back`
    case 'removed': return `The school ended the seat in row ${line.seat + 1}`
    case 'stopped': return 'The school ended the course'
    case 'collected': return `The school collected ${dollars(line.amount)}`
  }
}

/** Everything that happened, read from the network rather than from this site, with a link to check each line. */
export function History({ lines, nameOf }: { lines: Happened[]; nameOf: Name }) {
  return (
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title">On the record</h2>
      {lines.length === 0 ? (
        <p className="lead">Nothing to show. A new step takes a few seconds to appear, and the network drops the details after about a week.</p>
      ) : (
        <ol>
          {lines.map((line, i) => (
            <li key={`${line.hash}-${line.kind}-${i}`}>
              <span>{sentence(line, nameOf)}</span>
              <a href={txLink(line.hash)} target="_blank" rel="noreferrer">
                See proof<span className="sr"> of “{sentence(line, nameOf)}” (opens stellar.expert)</span>
              </a>
            </li>
          ))}
        </ol>
      )}
      <p className="small">
        Every line comes from <a href={contractLink(ROLLCALL_ID)} target="_blank" rel="noreferrer">the contract on stellar.expert</a>. Names are only in your browser. The network sees account numbers.
      </p>
    </section>
  )
}
