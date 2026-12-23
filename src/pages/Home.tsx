import type { ReactNode } from 'react'
import { Box } from '../components/Box'
import { Sample } from '../components/Sample'
import { StartButton } from '../components/StoryCard'
import type { Box as BoxKind } from '../lib/register'

export function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-words">
          <h1>Pay for the whole course. The school earns it one class at a time.</h1>
          <p>
            Music lessons, swim school, exam coaching: they all want the money up front, and when one shuts, the money goes with
            it. Rollcall holds the fees instead. If a class never happens, its fee goes back to the family who paid.
          </p>
          <StartButton />
          <p className="small">Free, with no wallet and no sign-up. You play the parent, the school and a stranger, on a real network.</p>
        </div>
        <Sample />
      </section>
      <section className="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Three rules, and nobody to ask for permission</h2>
        <Rule row={['ink', 'ink', 'ink', 'blank', 'blank', 'blank']} title="A class earns a fee">
          The school marks a class as held, and one fee per child becomes its own. It never holds money for a class that is still to come.
        </Rule>
        <Rule row={['ink', 'ink', 'refused', 'returned', 'returned', 'returned']} title="A class that did not happen can be refused">
          A new mark is only in pencil. Until it turns to ink, the family can say the class did not happen, and leaves with that fee and
          every unused one. A school that lies loses the pupil. A family that lies loses the seat, and cannot take another.
        </Rule>
        <Rule row={['ink', 'ink', 'ink', 'returned', 'returned', 'returned']} title="Silence ends the course">
          If the school stops teaching for longer than it promised, anyone can send the unused money home. It can only go to the families.
        </Rule>
      </section>
      <section className="why" aria-labelledby="why-title">
        <h2 id="why-title">It keeps happening</h2>
        <ul className="facts">
          <li>
            <strong>14,411 students</strong>
            India’s Enforcement Directorate alleges that one coaching chain closed 32 centres and left them without classes they had paid
            for. <Source href="https://www.deccanherald.com/india/ed-files-chargesheet-against-fiitjee-director-couple-in-money-laundering-case-4183978">Deccan Herald, October 2026</Source>
          </li>
          <li>
            <strong>5,619 complaints</strong>
            About a single gym chain that shut in Hong Kong, over contracts worth almost HK$200 million.{' '}
            <Source href="https://www.consumer.org.hk/en/press-release/p-top10-consumer-2025">Consumer Council, February 2025</Source>
          </li>
          <li>
            <strong>S$6.69 million</strong>
            Lost prepayments reported in Singapore in the first nine months of 2026, more than double all of 2025.{' '}
            <Source href="https://sg.news.yahoo.com/consumer-protection-panel-proposes-cooling-034500441.html">The Straits Times, November 2026</Source>
          </li>
        </ul>
        <p>
          A right to a refund is worth little once the money is spent. With Rollcall the school never holds fees for classes still to
          come, so there is nothing to win back.
        </p>
      </section>
    </>
  )
}

function Source({ href, children }: { href: string; children: ReactNode }) {
  return <a className="small" href={href} target="_blank" rel="noreferrer">{children}</a>
}

function Rule({ row, title, children }: { row: BoxKind[]; title: string; children: ReactNode }) {
  return (
    <div className="rule">
      <div className="strip" aria-hidden="true">{row.map((kind, i) => <Box key={i} kind={kind} />)}</div>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  )
}
