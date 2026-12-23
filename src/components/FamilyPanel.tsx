import { useState } from 'react'
import { leave } from '../chain/act'
import type { Person } from '../chain/people'
import type { Seat } from '../chain/read'
import { answerNow, type Answer } from '../lib/leaving'
import { canRefuse, objectedByOthers, objectionsEnd, wouldReturn } from '../lib/register'
import { dollars, duration, listed } from '../lib/words'
import type { PanelProps } from './Actions'
import { Press } from './Press'

interface Props extends PanelProps {
  person: Person
  seat: Seat
  n: number
}

/** What a family in this browser can do with its seat. */
export function FamilyPanel(props: Props) {
  const { state: { course, seats }, clock, person, seat } = props
  const [answer, setAnswer] = useState<Answer>()
  const others = objectedByOthers(course, seats, seat, clock)
  return (
    <section className="panel">
      <p className="role">You are {person.name}’s parent</p>
      {others.length > 0 && (
        <p className="warn">
          Another family says {others.length === 1 ? 'class' : 'classes'} {listed(others)} did not happen. You have{' '}
          {duration(objectionsEnd(course) - clock)} to say so too.
        </p>
      )}
      {answer ? (
        <Leave {...props} answer={answer} onAnswer={setAnswer} />
      ) : (
        <>
          <p>{dollars(wouldReturn(course))} of what you paid is still yours.</p>
          <button type="button" className="quiet" onClick={() => setAnswer({ held: course.held, accepts: course.held })}>
            Leave, or say a class did not happen
          </button>
        </>
      )}
    </section>
  )
}

function Leave({ state: { id, course }, clock, action, person, seat, n, answer, onAnswer }: Props & { answer: Answer; onAnswer: (answer?: Answer) => void }) {
  const { held } = course
  const open = canRefuse(course, seat, clock)
  const { notHeld, stale } = answerNow(answer, held, open)
  const back = wouldReturn(course, notHeld)
  const say = (count: number) => onAnswer({ held, accepts: held - count })
  const name = `leave-${n}`
  return (
    <div className="sure">
      {open > 0 ? (
        <label>
          How many of the latest classes did not happen?
          <select value={stale ? '' : notHeld} onChange={(e) => say(Number(e.target.value))}>
            {stale && <option value="" disabled>Choose again</option>}
            {Array.from({ length: open + 1 }, (_, k) => (
              <option key={k} value={k}>
                {k === 0 ? 'None. I am just leaving' : k === 1 ? `Class ${held}` : `Classes ${held - k + 1} to ${held}`}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>{held > seat.from ? 'The time to object to the marked classes has passed.' : 'No class has been marked since you joined.'}</p>
      )}
      {!stale && <p>{person.name}’s seat ends for good, and {dollars(back)} comes back to you straight away.</p>}
      <Press action={action} name={name} wait={stale} onPress={() => action.run(name, (tell) => leave(person, id, n, held - notHeld, tell))}>
        {stale ? 'Leave' : `Leave and take ${dollars(back)} back`}
      </Press>
      {stale && open === 0 && <button type="button" className="quiet" onClick={() => say(0)}>Leave without objecting</button>}
      <button type="button" className="quiet" onClick={() => onAnswer(undefined)}>Stay</button>
    </div>
  )
}
