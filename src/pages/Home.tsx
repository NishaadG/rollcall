import type { ReactNode } from 'react'
import { Box } from '../components/Box'
import { Sample } from '../components/Sample'
import { StartButton } from '../components/StartButton'
import { usePeople } from '../lib/people'
import type { Box as BoxKind } from '../lib/register'
import { courseHref, useTitle } from '../lib/route'
import { FINISHED } from '../lib/saved'
import { savedStory } from '../lib/story'

export function Home() {
  useTitle()
  const people = usePeople()
  const story = savedStory()
  const started = story && people.some((p) => p.address === story.you) ? story.course : undefined
  return (
    <>
      <section className="hero">
        <div className="hero-words">
          <h1>Pay for the whole course. The school earns it one class at a time.</h1>
          <p>
            Music lessons, swim school, exam coaching: they all want the money up front, and when one shuts, the money goes with
            it. Rollcall holds the fees in a contract on Stellar instead. If a class never happens and the family says so in time, its fee
            goes back.
          </p>
          <StartButton />
          <p className="small">
            You play the parent, the school and a stranger, with real transactions on Stellar’s test network. Free, with no wallet and no
            sign-up.
          </p>
          {(started !== undefined || FINISHED !== undefined) && (
            <p>
              {started !== undefined && <><a href={courseHref(started)}>Go back to the course you started</a>{FINISHED !== undefined && ' or '}</>}
              {FINISHED !== undefined && <a href={courseHref(FINISHED)}>{started === undefined ? 'Rather just look? See a finished course' : 'see a finished one'}</a>}
            </p>
          )}
        </div>
        <Sample />
      </section>
      <section className="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Three rules, and nobody to ask for permission</h2>
        <Rule row={['ink', 'ink', 'ink', 'blank', 'blank', 'blank']} title="A class earns a fee">
          The school marks a class as held. Once families have had time to object, one fee per child is the school’s to collect. It cannot
          collect for a class it has not marked.
        </Rule>
        <Rule row={['ink', 'ink', 'refused', 'returned', 'returned', 'returned']} title="A class that did not happen can be refused">
          A new mark is only in pencil. Until it turns to ink, the family can say the class did not happen, and leaves with that fee and
          every unused one. A school that lies loses the pupil. A family that lies loses the seat, and that account cannot take another in
          the course.
        </Rule>
        <Rule row={['ink', 'ink', 'ink', 'returned', 'returned', 'returned']} title="Silence ends the course">
          If the school stops teaching for longer than it promised, anyone can send the unused money home. It can only go to the families.
        </Rule>
      </section>
      <section className="why" aria-labelledby="why-title">
        <h2 id="why-title">It keeps happening</h2>
        <ul className="facts">
          <Fact where="Singapore">
            People reported losing S$6.69 million in prepayments, across all trades, in the first nine months of 2026. In all of 2025 it was S$2.71 million.{' '}
            <Source href="https://sg.news.yahoo.com/consumer-protection-panel-proposes-cooling-034500441.html">The Straits Times, November 2026</Source>
          </Fact>
          <Fact where="Hong Kong">
            A gym and beauty chain shut without warning, and the Consumer Council received 5,619 complaints with claims of almost HK$200 million.{' '}
            <Source href="https://www.consumer.org.hk/en/press-release/p-top10-consumer-2025">Consumer Council, February 2025</Source>
          </Fact>
          <Fact where="India">
            The Enforcement Directorate alleges that one coaching chain closed 32 centres and left 14,411 students without classes they had
            paid for. <Source href="https://www.deccanherald.com/india/ed-files-chargesheet-against-fiitjee-director-couple-in-money-laundering-case-4183978">Deccan Herald, October 2026</Source>
          </Fact>
        </ul>
        <p>
          A right to a refund is worth little once the money is spent. With Rollcall the school cannot collect for a class it has not marked,
          so the unused part is still there to send home.
        </p>
      </section>
      <section className="why" aria-labelledby="agree-title">
        <h2 id="agree-title">Why a school would agree</h2>
        <p>
          It gives up spending next month’s fees today. In return, a parent who has never heard of it risks only the classes it marks, not
          the whole fee. Online tutors already work this way:
        </p>
        <ul className="facts">
          <Fact where="Preply">
            <Source href="https://help.preply.com/en/articles/4966680-how-does-my-preply-subscription-work">Charges students every 28 days</Source>{' '}
            for a fixed number of lessons, and{' '}
            <Source href="https://help.preply.com/en/articles/4171348-when-and-how-you-get-paid-for-lessons">adds a lesson’s earnings to the tutor’s balance</Source>{' '}
            only once that lesson is confirmed.
          </Fact>
          <Fact where="italki">
            Students buy credits in advance.{' '}
            <Source href="https://www.italki.com/en/paymentterms">The teacher receives them</Source> only after the student confirms the
            lesson, or automatically after 72 hours.
          </Fact>
        </ul>
        <p>
          There, a company holds the money and settles complaints. Here, a contract holds it and nobody has to be trusted to settle
          anything, so one teacher with one class can offer the same promise. No school uses Rollcall yet, so whether they will is still an
          open question.
        </p>
      </section>
    </>
  )
}

const Fact = ({ where, children }: { where: string; children: ReactNode }) => <li><h3>{where}</h3><p>{children}</p></li>

function Source({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}</a>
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
