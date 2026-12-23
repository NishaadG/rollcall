import { useEffect, useState } from 'react'
import { MONEY_ID } from '../chain/network'
import { type Course, readCourses } from '../chain/read'
import { nameOf } from '../lib/people'
import { phase } from '../lib/register'
import { courseHref } from '../lib/route'
import { count, dollars, short } from '../lib/words'

const SAYS = { running: 'Running', silent: 'Went silent', stopped: 'Ended early', finished: 'Finished' }

/** The public record: what every school promised, what it held, and how often families said a class did not happen. */
export function Courses() {
  const [courses, setCourses] = useState<{ id: number; course: Course }[]>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    readCourses().then(setCourses, (e: Error) => setError(e.message))
  }, [])

  const now = Date.now() / 1000
  const known = courses?.filter(({ course }) => course.terms.token === MONEY_ID)
  const schools = Map.groupBy(known ?? [], ({ course }) => course.terms.centre)

  return (
    <section className="courses">
      <h1>Look a school up before you pay</h1>
      <p className="lead">
        Every course leaves a record that the school cannot edit: what it promised, what it held, and how often a family said a class did
        not happen.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {!known && !error && <p role="status">Reading the record from the network</p>}
      {known?.length === 0 && <p>No course has been opened yet. <a href="#/open">Open the first one</a>.</p>}
      {[...schools].map(([address, list]) => {
        const held = list.reduce((sum, { course }) => sum + course.held, 0)
        const disputed = list.reduce((sum, { course }) => sum + course.disputed, 0)
        const quiet = list.filter(({ course }) => phase(course, now) === 'silent').length
        return (
          <section key={address} className="school" aria-labelledby={`s-${address}`}>
            <header>
              <h2 id={`s-${address}`}>{nameOf(address) ?? `School ${short(address)}`}</h2>
              <p>
                {count(held, 'class', 'classes')} marked, {disputed === 0 ? 'none disputed' : `disputed ${count(disputed, 'time')}`}
                {quiet > 0 && `, went silent on ${count(quiet, 'course')}`}
              </p>
            </header>
            <ul>
              {list.map(({ id, course }) => (
                <li key={id}>
                  <a href={courseHref(id)}>{course.terms.name}</a>
                  <span>{course.held} of {course.terms.classes} classes at {dollars(course.terms.fee)}</span>
                  <span className={`status ${phase(course, now)}`}>{SAYS[phase(course, now)]}</span>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </section>
  )
}
