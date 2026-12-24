import { type FormEvent, useState } from 'react'
import { openCourse } from '../chain/act'
import { type ActionError, explain } from '../chain/errors'
import { readClock } from '../chain/read'
import { Doing } from '../components/Press'
import { Trouble } from '../components/Trouble'
import { addPerson, usePeople } from '../lib/people'
import { courseHref, go, useTitle } from '../lib/route'
import { type Draft, MOST_CLASSES, MOST_SEATS, mostRefused, problems, warnings } from '../lib/terms'
import { useHere } from '../lib/useHere'
import { count, date, dollars, duration, parseDollars } from '../lib/words'

const DAY = 86_400
const SIZES = { second: 1, minute: 60, hour: 3_600, day: DAY } as const
type Size = keyof typeof SIZES
interface Span { n: string; size: Size }

const PRESETS: { name: string; gap: Span; objection: Span; silence: Span }[] = [
  { name: 'Weekly lessons', gap: { n: '5', size: 'day' }, objection: { n: '6', size: 'day' }, silence: { n: '21', size: 'day' } },
  { name: 'Daily coaching', gap: { n: '18', size: 'hour' }, objection: { n: '3', size: 'day' }, silence: { n: '10', size: 'day' } },
  { name: 'Quick test', gap: { n: '5', size: 'second' }, objection: { n: '45', size: 'second' }, silence: { n: '5', size: 'minute' } },
]

const seconds = ({ n, size }: Span) => (/^\d{1,6}$/.test(n.trim()) ? Number(n) * SIZES[size] : Number.NaN)

/** The day on this device's calendar, as a date field writes it. */
const dayOf = (at: Date) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
/** When that day begins here, in seconds. Not a number while the field is empty. */
const beginningOf = (day: string) => new Date(`${day}T00:00`).getTime() / 1000

/** `quick` starts with times short enough to watch, for someone coming from the guided story. */
export function OpenCourse({ quick }: { quick: boolean }) {
  useTitle('Open a course')
  const here = useHere()
  const people = usePeople()
  const mine = people.filter((p) => p.role === 'school')
  const [school, setSchool] = useState('')
  const [name, setName] = useState('')
  const [fee, setFee] = useState('20')
  const [classes, setClasses] = useState('12')
  const [seats, setSeats] = useState('10')
  const [first, setFirst] = useState(() => dayOf(new Date()))
  const [times, setTimes] = useState(PRESETS[quick ? 2 : 0]!)
  const [tried, setTried] = useState(false)
  const [doing, setDoing] = useState<string>()
  const [trouble, setTrouble] = useState<ActionError>()

  const today = dayOf(new Date())
  /** A course that begins today can have its first class at once. */
  const later = first > today
  const now = Math.floor(Date.now() / 1000)
  const draft: Draft = {
    name,
    fee: parseDollars(fee),
    classes: Number(classes),
    seats: Number(seats),
    starts: later ? beginningOf(first) : now,
    gap: seconds(times.gap),
    objection: seconds(times.objection),
    silence: seconds(times.silence),
  }
  const badTimes = [draft.gap, draft.objection, draft.silence].some(Number.isNaN)
  const wrong = [
    ...(school.trim() ? [] : ['Say who is teaching.']),
    ...(first < today ? ['Choose today or a later day for the first class.'] : []),
    ...(badTimes ? ['Write each time as a whole number.'] : problems(draft, now)),
  ]
  const warn = wrong.length === 0 ? warnings(draft) : []

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setTried(true)
    if (wrong.length > 0 || doing || draft.fee === undefined) return
    setTrouble(undefined)
    try {
      setDoing('Opening an account for the school')
      const teacher = mine.find((p) => p.name === school.trim()) ?? (await addPerson(school.trim(), 'school'))
      setDoing('Writing the course on the network')
      // The network's own time for a course that begins now, because the clock on this device may be wrong.
      const starts = later ? draft.starts : await readClock()
      const { value } = await openCourse(teacher, { ...draft, starts, name: name.trim(), fee: draft.fee })
      if (here.current) go(courseHref(value))
    } catch (e) {
      setTrouble(explain(e))
      setDoing(undefined)
    }
  }

  const span = (key: 'gap' | 'objection' | 'silence', label: string) => (
    <fieldset>
      <legend>{label}</legend>
      <input aria-label="How many" inputMode="numeric" value={times[key].n} onChange={(e) => setTimes({ ...times, name: '', [key]: { ...times[key], n: e.target.value } })} />
      <select aria-label="Unit" value={times[key].size} onChange={(e) => setTimes({ ...times, name: '', [key]: { ...times[key], size: e.target.value as Size } })}>
        {Object.keys(SIZES).map((size) => <option key={size} value={size}>{size}s</option>)}
      </select>
    </fieldset>
  )

  return (
    <form className="open" onSubmit={(event) => void submit(event)} noValidate>
      <header>
        <h1>Open a course</h1>
        <p className="lead">You make these promises once. Nobody can change them afterwards, not even you.</p>
      </header>
      <div className="fields">
        <label>Who is teaching<input value={school} maxLength={40} list="schools" autoComplete="off" onChange={(e) => setSchool(e.target.value)} /></label>
        <datalist id="schools">{mine.map((p) => <option key={p.address} value={p.name} />)}</datalist>
        <label>Name of the course<input value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
        <div className="three">
          <label>Fee for one class, $<input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></label>
          <label>Classes<input type="number" min="1" max={MOST_CLASSES} value={classes} onChange={(e) => setClasses(e.target.value)} /></label>
          <label>Seats<input type="number" min="1" max={MOST_SEATS} value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
        </div>
        <label>First day of classes<input type="date" min={today} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
        <div className="presets" role="group" aria-label="Fill in usual times">
          {PRESETS.map((preset) => (
            <button key={preset.name} type="button" className="chip" aria-pressed={times.name === preset.name} onClick={() => setTimes(preset)}>{preset.name}</button>
          ))}
        </div>
        <div className="three">
          {span('gap', 'Shortest time between two classes')}
          {span('objection', 'Time to object to a class')}
          {span('silence', 'Silence that ends the course')}
        </div>
      </div>
      <aside className="slip" aria-label="What families will read">
        <h2>What families will read</h2>
        {wrong.length === 0 && draft.fee !== undefined ? (
          <>
            <p><strong>{name.trim()}</strong> by {school.trim()}</p>
            <p>
              {count(draft.classes, 'class', 'classes')} at {dollars(draft.fee)}, so a seat costs{' '}
              <strong>{dollars(draft.fee * BigInt(draft.classes))}</strong>. For each class it holds, the school is paid {dollars(draft.fee)} per family,
              once {duration(draft.objection)} have passed without an objection.
            </p>
            {later && <p>Classes start on <strong>{date(draft.starts)}</strong>. A family that leaves before then gets everything back.</p>}
            <p>If there is {later && 'then '}no class for {duration(draft.silence)}, the course ends and anyone can send the unused money back to the families.</p>
            {warn.length > 0 && (
              <div className="warn">
                <h3>Families should know</h3>
                <ul>{warn.map((line) => <li key={line}>{line}</li>)}</ul>
              </div>
            )}
            <div className="warn">
              <h3>You should know</h3>
              <p>
                A family can leave at any time. If it says the latest classes did not happen, it gets those fees back too: up to{' '}
                {count(mostRefused(draft), 'class', 'classes')}, or {dollars(draft.fee * BigInt(mostRefused(draft)))}.
              </p>
            </div>
          </>
        ) : tried ? (
          <ul className="error" role="alert">{wrong.map((line) => <li key={line}>{line}</li>)}</ul>
        ) : (
          <p>Fill in who is teaching and the name of the course to see it.</p>
        )}
        <span className="press">
          <button className="main" aria-disabled={Boolean(doing)}>Open the course</button>
          <Doing>{doing}</Doing>
        </span>
        <Trouble trouble={trouble} />
        {trouble?.kind === 'unknown' && <p>If it went through, the course is on <a href="#/courses">the Courses page</a>. Look there before you open it a second time.</p>}
      </aside>
    </form>
  )
}
