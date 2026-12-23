import type { Course } from '../chain/read'
import { whereMoneyIs } from '../lib/register'
import { dollars } from '../lib/words'

/** Where every dollar paid into the course is right now. */
export function MoneyBar({ course, now }: { course: Course; now: number }) {
  const money = whereMoneyIs(course, now)
  const held = money.unused + money.open + money.earned
  const parts = [
    { key: 'unused', text: 'Still the families’', amount: money.unused },
    { key: 'open', text: 'Can be objected to', amount: money.open },
    { key: 'earned', text: 'Earned, not collected', amount: money.earned },
    { key: 'collected', text: 'Paid to the school', amount: money.collected },
  ]
  return (
    <section className="money" aria-labelledby="money-title">
      <h2 id="money-title">Where the money is</h2>
      <p className="lead">
        {held > 0n ? (
          <><strong>{dollars(held)}</strong> is held by the contract, not by the school.</>
        ) : money.collected > 0n ? (
          'Nothing is left in the contract.'
        ) : (
          'The contract holds nothing for this course right now.'
        )}
      </p>
      <div className="bar" aria-hidden="true">
        {parts.map((p) => p.amount > 0n && <span key={p.key} className={`part ${p.key}`} style={{ flexGrow: Number(p.amount / 100_000n) }} />)}
      </div>
      <dl>
        {parts.map((p) => (
          <div key={p.key}>
            <dt><span className={`dot ${p.key}`} aria-hidden="true" />{p.text}</dt>
            <dd>{dollars(p.amount)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
