import { useState } from 'react'
import { collect, markClass, removeSeat, stopCourse } from '../chain/act'
import type { Person } from '../chain/people'
import { nameOf } from '../lib/people'
import { canRefuse, nextClassAt, phase, takenSeats, whereMoneyIs, wouldReturn } from '../lib/register'
import { useKeepFocus } from '../lib/useKeepFocus'
import { countdown, dollars, short } from '../lib/words'
import type { PanelProps } from './Actions'
import { Press } from './Press'

/** What the school of this course can do. */
export function SchoolPanel({ state, clock, action, school }: PanelProps & { school: Person }) {
  const { id, course, now } = state
  const [sure, setSure] = useState(false)
  const place = useKeepFocus(sure)
  const running = phase(course, now) === 'running'
  const { earned, open } = whereMoneyIs(course, now)
  const opens = nextClassAt(course)
  const wait =
    course.seats === 0 ? 'Nobody is enrolled yet' : now < opens ? `The next class can be marked ${countdown(opens - clock)}` : undefined
  return (
    <section className="panel">
      <p className="role">You are {school.name}</p>
      {running && (
        <Press action={action} name="mark" wait={wait} onPress={() => action.run('mark', (tell) => markClass(school, id, tell))}>
          Mark class {course.held + 1} as held
        </Press>
      )}
      {(earned > 0n || open > 0n) && (
        <Press
          action={action}
          name="collect"
          quiet={running}
          wait={earned === 0n ? `Families can still object to ${dollars(open)}` : undefined}
          onPress={() => action.run('collect', (tell) => collect(school, id, tell))}
        >
          Collect {dollars(earned)}
        </Press>
      )}
      {running &&
        (sure ? (
          <div className="sure" ref={place} tabIndex={-1}>
            <p>No class can be marked after this. Once nobody can object any more, anyone can send the unused fees back to the families. It cannot be undone.</p>
            <Press action={action} name="stop" onPress={() => action.run('stop', (tell) => stopCourse(school, id, tell))}>End the course now</Press>
            <button type="button" className="quiet" onClick={() => setSure(false)}>Keep teaching</button>
          </div>
        ) : (
          <button type="button" className="text" ref={place} onClick={() => setSure(true)}>End the course early</button>
        ))}
      {running && course.seats > 0 && <EndSeat {...{ state, clock, action, school }} />}
      {!running && earned === 0n && open === 0n && (
        <p>{course.collected > 0n ? 'Everything you earned has been paid to you.' : 'You earned no fees in this course, so there is nothing to collect.'}</p>
      )}
    </section>
  )
}

/** For a family that attends and then says it was not taught. The school pays for the choice, so it cannot profit by it. */
function EndSeat({ state: { id, course, seats }, clock, action, school }: Omit<PanelProps, 'history'> & { school: Person }) {
  const [asked, setAsked] = useState(false)
  const place = useKeepFocus(asked)
  // The family, not the seat's number: a seat can change hands while this is open.
  const [chosen, setChosen] = useState('')
  const taken = takenSeats(seats)
  const target = taken.find(({ seat }) => seat.family === chosen)
  if (!asked) return <button type="button" className="text" ref={place} onClick={() => setAsked(true)}>End one family’s seat</button>
  const close = () => {
    setAsked(false)
    setChosen('')
  }
  return (
    <div className="sure" ref={place} tabIndex={-1}>
      <label>
        Whose seat?
        <select value={target ? chosen : ''} onChange={(e) => setChosen(e.target.value)}>
          <option value="">Choose a family</option>
          {taken.map(({ seat }) => <option key={seat.family} value={seat.family}>{nameOf(seat.family) ?? short(seat.family)}</option>)}
        </select>
      </label>
      {target && (
        <>
          <p>
            They get {dollars(wouldReturn(course, canRefuse(course, target.seat, clock)))} back: every unused class, and every one they
            could still object to. That account cannot take a seat in this course again.
          </p>
          <Press
            action={action}
            name="remove"
            quiet
            onPress={() => void action.run('remove', (tell) => removeSeat(school, id, target.n, chosen, tell)).then((done) => done && close())}
          >
            End this seat
          </Press>
        </>
      )}
      <button type="button" className="text" onClick={close}>{target ? 'Keep them' : 'Close'}</button>
    </div>
  )
}
