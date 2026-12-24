import { Fragment, useEffect, useState } from 'react'
import { MONEY_ID } from '../chain/network'
import { type Course, readCourses } from '../chain/read'
import { nameOf } from '../lib/people'
import { phase } from '../lib/register'
import { courseHref, useTitle } from '../lib/route'
import { type Listed, type School, schoolsOf } from '../lib/schools'
import { useKeepFocus } from '../lib/useKeepFocus'
import { count, dollars, short } from '../lib/words'

const AT_FIRST = 8

const SAYS = { running: 'Running', silent: 'Went silent', stopped: 'Ended early', finished: 'Finished' }

/** The public record: what every school account promised, what it marked, and how many fees families took back because, they said, a class did not happen. */
export function Courses() {
  const [read, setRead] = useState<{ now: number; courses: Listed[] }>()
  const [error, setError] = useState<string>()
  useTitle('Courses')
  useEffect(() => {
    let here = true
    readCourses().then((found) => here && setRead(found), (e: Error) => here && setError(e.message))
    return () => { here = false }
  }, [])

  const { real, quick } = schoolsOf(read?.courses.filter(({ course }) => course.terms.token === MONEY_ID) ?? [], (a) => nameOf(a) !== undefined)
  const now = read?.now ?? 0
  return (
    <section className="courses">
      <h1>Look a school up before you pay</h1>
      <p className="lead">
        This lists what each school account promised, how many classes it marked, and how many fees families took back. A school can open a new
        account with a clean record, and anyone can open one and object, so treat it as a reason to ask, not as proof.
      </p>
      <p className="small">Every school here is a test. Nobody real is teaching these courses.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!read && !error && <p role="status">Reading the record from the network</p>}
      {read && real.length + quick.length === 0 && <p>No course has been opened yet. <a href="#/open">Open the first one</a>.</p>}
      {real.length > 0 && <h2 className="sr">Courses with real terms</h2>}
      <Schools list={real} now={now} />
      {read && real.length === 0 && quick.length > 0 && <p>No course with times of days or weeks is open yet. <a href="#/open">Open one</a>.</p>}
      {quick.length > 0 && (
        <section className="courses">
          <h2>Quick tests</h2>
          <p className="lead">Their promises last seconds or minutes, so most of them ended when someone closed the page.</p>
          <Schools list={quick} now={now} />
        </section>
      )}
    </section>
  )
}

function Schools({ list, now }: { list: School[]; now: number }) {
  const [all, setAll] = useState(false)
  const more = useKeepFocus(all)
  return (
    <>
      {list.slice(0, all ? undefined : AT_FIRST).map(({ address, courses }, i) => (
        <Fragment key={address}>
          {all && i === AT_FIRST && <p className="sr" ref={more} tabIndex={-1}>{count(list.length - AT_FIRST, 'more school')}</p>}
          <Record {...{ address, courses, now }} />
        </Fragment>
      ))}
      {!all && list.length > AT_FIRST && (
        <p><button type="button" className="quiet" onClick={() => setAll(true)}>Show {count(list.length - AT_FIRST, 'more school')}</button></p>
      )}
    </>
  )
}

function Record({ address, courses, now }: School & { now: number }) {
  const sum = (of: (course: Course) => number) => courses.reduce((total, { course }) => total + of(course), 0)
  const disputed = sum((course) => course.disputed)
  const removed = sum((course) => course.removed)
  const quiet = sum((course) => (phase(course, now) === 'silent' ? 1 : 0))
  return (
    <section className="school" aria-labelledby={`s-${address}`}>
      <header>
        <h3 id={`s-${address}`}>{nameOf(address) ?? `School ${short(address)}`}</h3>
        <p>
          {count(sum((course) => course.held), 'class', 'classes')} marked, {disputed === 0 ? 'none disputed' : `${count(disputed, 'fee')} taken back by families`}
          {removed > 0 && `, ended ${count(removed, 'seat')}`}
          {quiet > 0 && `, went silent on ${count(quiet, 'course')}`}
        </p>
      </header>
      <ul>
        {courses.map(({ id, course }) => (
          <li key={id}>
            <a href={courseHref(id)}>{course.terms.name}</a>
            <span>{course.held} of {course.terms.classes} classes at {dollars(course.terms.fee)}</span>
            <span className={`status ${phase(course, now)}`}>{now < Number(course.terms.starts) ? 'Not begun yet' : SAYS[phase(course, now)]}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
