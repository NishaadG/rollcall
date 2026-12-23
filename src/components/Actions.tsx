import { type FormEvent, useState } from 'react'
import { collect, leave, markClass, removeSeat, sendMoneyHome, stopCourse, takeSeat } from '../chain/act'
import type { CourseState } from '../chain/read'
import { passkeysWork } from '../chain/passkey'
import type { Person } from '../chain/people'
import { addPasskeyFamily, addPerson, aStranger, nameOf } from '../lib/people'
import { canRefuse, nextClassAt, objectionsEnd, phase, silentAfter, whereMoneyIs, wouldReturn } from '../lib/register'
import { count, countdown, dollars, duration, short } from '../lib/words'
import { APPROVE, FindSeat, type Way, Ways } from './Passkey'
import { Press } from './Press'
import type { Action } from './useAction'

interface Props {
  state: CourseState
  /** The running clock, for countdowns and for what is about to be too late. */
  clock: number
  people: Person[]
  action: Action
}

/** Everything that can be done to a course, for whoever is using this browser. */
export function Actions({ state, clock, people, action }: Props) {
  const { course, seats, now } = state
  const school = people.find((p) => p.address === course.terms.centre)
  const families = seats.flatMap((seat, n) => {
    const person = seat && seat.until === undefined && people.find((p) => p.address === seat.family)
    return person ? [{ person, seat, n }] : []
  })
  const now_ = phase(course, now)
  const running = now_ === 'running'
  return (
    <div className="actions">
      {school && <School {...{ state, clock, action, school }} />}
      {families.map((family) => (
        <Family key={family.n} {...{ state, clock, action, ...family }} />
      ))}
      {running && course.seats < course.terms.seats && <Join {...{ state, people, action }} />}
      <FindSeat {...{ seats, action }} />
      {(now_ === 'silent' || now_ === 'stopped') && course.seats > 0 && <Home {...{ state, clock, action }} />}
      {now_ === 'finished' && !school && <p className="lead">Every class was held, so there is nothing to send back.</p>}
      {(now_ === 'silent' || now_ === 'stopped') && course.seats === 0 && !school && <p className="lead">This course is over, and nobody is owed anything.</p>}
      {action.error && <p className="refusal" role="alert"><strong>Refused.</strong> {action.error}</p>}
    </div>
  )
}

function School({ state: { id, course, seats, now }, clock, action, school }: Omit<Props, 'people'> & { school: Person }) {
  const [sure, setSure] = useState(false)
  const running = phase(course, now) === 'running'
  const { earned, open } = whereMoneyIs(course, now)
  const opens = nextClassAt(course)
  const wait =
    course.seats === 0 ? 'Nobody is enrolled yet' : now < opens ? `The next class can be marked ${countdown(opens - clock)}` : undefined
  return (
    <section className="panel">
      <p className="role">You are {school.name}</p>
      {running && (
        <Press action={action} name="mark" wait={wait} onPress={() => action.run('mark', () => markClass(school, id))}>
          Mark class {course.held + 1} as held
        </Press>
      )}
      {(earned > 0n || open > 0n) && (
        <Press
          action={action}
          name="collect"
          quiet={running}
          wait={earned === 0n ? `Families can still object to ${dollars(open)}` : undefined}
          onPress={() => action.run('collect', () => collect(school, id))}
        >
          Collect {dollars(earned)}
        </Press>
      )}
      {running &&
        (sure ? (
          <div className="sure">
            <p>No class can be marked after this, and every unused fee goes back to the families. It cannot be undone.</p>
            <Press action={action} name="stop" onPress={() => action.run('stop', () => stopCourse(school, id))}>End the course now</Press>
            <button type="button" className="quiet" onClick={() => setSure(false)}>Keep teaching</button>
          </div>
        ) : (
          <button type="button" className="text" onClick={() => setSure(true)}>End the course early</button>
        ))}
      {running && course.seats > 0 && <EndSeat {...{ id, course, seats, clock, action, school }} />}
      {!running && earned === 0n && open === 0n && <p>Everything you earned has been paid to you.</p>}
    </section>
  )
}

interface EndSeatProps extends Pick<Props, 'clock' | 'action'>, Pick<CourseState, 'id' | 'course' | 'seats'> {
  school: Person
}

/** For a family that attends and then says it was not taught. The school pays for the choice, so it cannot profit by it. */
function EndSeat({ id, course, seats, clock, action, school }: EndSeatProps) {
  const [asked, setAsked] = useState(false)
  const [chosen, setChosen] = useState<number>()
  const taken = seats.flatMap((seat, n) => (seat && seat.until === undefined ? [{ seat, n }] : []))
  const target = taken.find(({ n }) => n === chosen) ?? taken[0]
  if (!target) return null
  if (!asked) return <button type="button" className="text" onClick={() => setAsked(true)}>End one family’s seat</button>
  const back = wouldReturn(course, canRefuse(course, target.seat, clock))
  return (
    <div className="sure">
      <label>
        Whose seat?
        <select value={target.n} onChange={(e) => setChosen(Number(e.target.value))}>
          {taken.map(({ seat, n }) => <option key={n} value={n}>{nameOf(seat.family) ?? short(seat.family)}</option>)}
        </select>
      </label>
      <p>They get {dollars(back)} back: every unused class, and every one they could still object to.</p>
      <Press action={action} name="remove" quiet onPress={() => action.run('remove', () => removeSeat(school, id, target.n))}>End this seat</Press>
      <button type="button" className="text" onClick={() => setAsked(false)}>Keep them</button>
    </div>
  )
}

interface FamilyProps extends Omit<Props, 'people'> {
  person: Person
  seat: NonNullable<CourseState['seats'][number]>
  n: number
}

function Family({ state: { id, course }, clock, action, person, seat, n }: FamilyProps) {
  const [chosen, setNotHeld] = useState(0)
  const [sure, setSure] = useState(false)
  const most = canRefuse(course, seat, clock)
  const notHeld = Math.min(chosen, most)
  const back = wouldReturn(course, notHeld)
  return (
    <section className="panel">
      <p className="role">You are {person.name}’s parent</p>
      {!sure ? (
        <>
          <p>{dollars(wouldReturn(course))} of what you paid is still yours.</p>
          <button type="button" className="quiet" onClick={() => setSure(true)}>Leave, or say a class did not happen</button>
        </>
      ) : (
        <div className="sure">
          {most > 0 ? (
            <label>
              How many of the latest classes did not happen?
              <select value={notHeld} onChange={(e) => setNotHeld(Number(e.target.value))}>
                {Array.from({ length: most + 1 }, (_, k) => (
                  <option key={k} value={k}>{k === 0 ? 'None. I am just leaving' : k === 1 ? `Class ${course.held}` : `The last ${k} classes`}</option>
                ))}
              </select>
            </label>
          ) : (
            <p>{course.held > seat.from ? 'The time to object to the marked classes has passed.' : 'No class has been marked since you joined.'}</p>
          )}
          <p>{person.name}’s seat ends for good, and {dollars(back)} comes back to you straight away.</p>
          <Press action={action} name={`leave-${n}`} doing={person.passkey && APPROVE} onPress={() => action.run(`leave-${n}`, () => leave(person, id, n, course.held - notHeld))}>
            Leave and take {dollars(back)} back
          </Press>
          <button type="button" className="quiet" onClick={() => setSure(false)}>Stay</button>
        </div>
      )}
    </section>
  )
}

function Join({ state, people, action }: Omit<Props, 'clock'>) {
  const [name, setName] = useState('')
  const [way, setWay] = useState<Way>('quick')
  const [another, setAnother] = useState(false)
  const { id, course, seats } = state
  const cost = wouldReturn(course)
  // Paying with a passkey is a press of its own, because some browsers only show a passkey right after one.
  const ready = way === 'passkey' && !another ? people.findLast((p) => p.passkey && !seats.some((seat) => seat?.family === p.address)) : undefined
  const opening = way === 'passkey' && !ready
  const doing =
    action.busy === 'open' ? 'Opening your account, about 25 seconds'
    : action.busy !== 'join' ? undefined
    : ready ? APPROVE
    : 'Opening an account and paying, about 15 seconds'
  const join = async (event: FormEvent) => {
    event.preventDefault()
    if (action.busy || (!ready && !name.trim())) return
    if (opening) {
      await action.run('open', async () => {
        await addPasskeyFamily(name.trim())
        setAnother(false)
      })
      return
    }
    // The first free seat, counted again at the last moment because someone else may be joining too.
    const free = Array.from({ length: course.terms.seats }, (_, n) => n).find((n) => !seats[n] || seats[n].until !== undefined)
    if (free === undefined) return
    await action.run('join', async () => takeSeat(ready ?? (await addPerson(name.trim(), 'family')), id, free))
    setName('')
  }
  return (
    <form className="panel" onSubmit={(event) => void join(event)}>
      <p className="role">Take a seat</p>
      {passkeysWork() && <Ways way={way} onPick={setWay} />}
      {!ready && (
        <label>
          Child’s name, kept only in this browser
          <input value={name} maxLength={24} autoComplete="off" required onChange={(e) => setName(e.target.value)} />
        </label>
      )}
      <p>
        {course.held > 0 && `${count(course.held, 'class has', 'classes have')} been held already, so you pay only for the rest. `}
        {ready
          ? `${ready.name}’s account is open, with play money in it. Only your passkey can spend it.`
          : opening
            ? 'Your passkey opens an account with play money in it. You pay in the next step.'
            : 'A test account with play money is made for you.'}
      </p>
      <span className="press">
        <button className="main" aria-disabled={Boolean(action.busy)}>
          {opening ? 'Make a passkey' : `Pay ${dollars(cost)} for ${count(course.terms.classes - course.held, 'class', 'classes')}`}
        </button>
        <span className="press-note" role="status">
          {doing && <><span className="pen" aria-hidden="true" />{doing}</>}
        </span>
      </span>
      {ready && <button type="button" className="text" onClick={() => setAnother(true)}>Not for {ready.name}? Make another passkey</button>}
    </form>
  )
}

function Home({ state: { id, course, seats, now }, clock, action }: Omit<Props, 'people'>) {
  const closes = objectionsEnd(course)
  const taken = seats.flatMap((seat, n) => (seat && seat.until === undefined ? [n] : []))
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
        onPress={() => action.run('home', async () => sendMoneyHome(await aStranger(), id, taken))}
      >
        Send {dollars(whereMoneyIs(course, now).unused)} home to {count(taken.length, 'family', 'families')}
      </Press>
    </section>
  )
}
