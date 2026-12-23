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
          The school marks a class as held, and one fee per child becomes its own. It never holds money for a class it has not taught.
        </Rule>
        <Rule row={['ink', 'ink', 'refused', 'returned', 'returned', 'returned']} title="A class that did not happen can be refused">
          A new mark is only in pencil. Until it turns to ink, the family can say the class did not happen, and leaves with that fee and
          every unused one. Lying costs the school a pupil, and leaving costs the family its seat, so neither side gains by it.
        </Rule>
        <Rule row={['ink', 'ink', 'ink', 'returned', 'returned', 'returned']} title="Silence ends the course">
          If the school stops teaching for longer than it promised, anyone can send the unused money home. It can only go to the families.
        </Rule>
      </section>
    </>
  )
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
