import { sendMoneyHome } from '../chain/act'
import type { Happened } from '../chain/history'
import type { Person } from '../chain/people'
import type { CourseState } from '../chain/read'
import { aStranger } from '../lib/people'
import { objectionsEnd, phase, silentAfter, takenSeats, whereMoneyIs } from '../lib/register'
import { useKeepFocus } from '../lib/useKeepFocus'
import { count, countdown, dollars, duration } from '../lib/words'
import { FamilyPanel } from './FamilyPanel'
import { JoinPanel } from './JoinPanel'
import { FindSeat } from './Passkey'
import { Press } from './Press'
import { SchoolPanel } from './SchoolPanel'
import { Trouble } from './Trouble'
import type { Action } from './useAction'

export interface PanelProps {
  state: CourseState
  history: Happened[]
  /** The running clock, for countdowns and for what is about to be too late. */
  clock: number
  action: Action
}

/** Everything that can be done to a course, for whoever is using this browser. */
export function Actions({ state, history, clock, people, action }: PanelProps & { people: Person[] }) {
  const { course, seats, now } = state
  const known = (address: string) => people.find((p) => p.address === address)
  const school = known(course.terms.school)
  const standing = phase(course, now)
  const over = standing === 'silent' || standing === 'stopped'
  const { earned, open } = whereMoneyIs(course, now)
  // A whole panel can go once its button has done its work.
  const place = useKeepFocus(action.busy)
  return (
    <div className="actions" role="group" aria-label="What you can do" ref={place} tabIndex={-1}>
      {school && <SchoolPanel {...{ state, history, clock, action, school }} />}
      {takenSeats(seats).map(({ seat, n }) => {
        const person = known(seat.family)
        return person && <FamilyPanel key={seat.family} {...{ state, history, clock, action, person, seat, n }} />
      })}
      {standing === 'running' && course.seats < course.terms.seats && <JoinPanel {...{ state, people, action }} />}
      <FindSeat {...{ state, action }} />
      {over && course.seats > 0 && <SendHome {...{ state, clock, action }} />}
      {over && course.seats === 0 && !school && (
        <p className="lead">
          This course is over, and no family has money left in it.
          {earned + open > 0n && ` The school has not collected ${dollars(earned + open)} yet.`}
        </p>
      )}
      {standing === 'finished' && !school && (
        <p className="lead">
          Every class was marked, so there are no unused fees.
          {clock < objectionsEnd(course) && ` Families can object to the latest classes for ${duration(objectionsEnd(course) - clock)} more.`}
        </p>
      )}
      <Trouble trouble={action.trouble} />
    </div>
  )
}

/** Once a course is over, anyone at all can send the unused money back to the families. */
function SendHome({ state: { id, course, seats, now }, clock, action }: Omit<PanelProps, 'history'>) {
  const closes = objectionsEnd(course)
  const taken = takenSeats(seats).map(({ n }) => n)
  return (
    <section className="panel">
      <p className="role">You are anyone at all</p>
      <p>
        {course.stopped
          ? 'The school ended this course.'
          : `No class for ${duration(Number(course.terms.silence))}, so this course ended ${duration(now - silentAfter(course))} ago.`}{' '}
        The money can only go to the families who paid it.
      </p>
      <Press
        action={action}
        name="home"
        wait={now < closes ? `Families can still object to the last class. This opens ${countdown(closes - clock)}` : undefined}
        onPress={() => action.run('home', async (tell) => sendMoneyHome(await aStranger(), id, taken, tell))}
      >
        Send {dollars(whereMoneyIs(course, now).unused)} home to {count(taken.length, 'family', 'families')}
      </Press>
    </section>
  )
}
