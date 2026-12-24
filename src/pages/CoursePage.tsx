import { useState } from 'react'
import { MONEY_ID } from '../chain/network'
import type { CourseState } from '../chain/read'
import { Actions } from '../components/Actions'
import { History } from '../components/History'
import { MoneyBar } from '../components/MoneyBar'
import { Register } from '../components/Register'
import { castOf, StoryCard } from '../components/StoryCard'
import { useAction } from '../components/useAction'
import { nameOf, usePeople } from '../lib/people'
import { phase, silentAfter } from '../lib/register'
import { useTitle } from '../lib/route'
import { savedSteps } from '../lib/saved'
import { loadStory } from '../lib/story'
import { useCourse, useNow } from '../lib/useCourse'
import { count, countdown, date, dollars, duration, short } from '../lib/words'

export function CoursePage({ id }: { id: number }) {
  const { state, history, historyError, error, lost, refresh } = useCourse(id)
  const clock = useNow(state?.now)
  const people = usePeople()
  const action = useAction(refresh)
  const [story] = useState(() => loadStory(id))
  useTitle(state ? `${state.course.terms.name}, course ${id}` : `Course ${id}`)

  if (!state) {
    return (
      <section className="plain">
        <h1>Course {id}</h1>
        {error ? <p className="error" role="alert">{error}</p> : <p role="status">Reading the register from the network</p>}
        {error && <p><a href="#/courses">See every course</a></p>}
      </section>
    )
  }

  const { course, seats, now } = state
  const { terms } = course

  if (terms.token !== MONEY_ID) {
    return (
      <section className="plain">
        <h1>{terms.name}</h1>
        <p>This course is paid in a token this site does not know, so its amounts cannot be shown safely. Do not pay into it from here.</p>
      </section>
    )
  }

  const cast = story && castOf(story, people)
  const actions = <Actions {...{ state, history, clock, people, action }} />
  return (
    <article className="course">
      <header className="title">
        <h1>{terms.name}</h1>
        <p>
          {nameOf(terms.school) ?? `School ${short(terms.school)}`}. {count(terms.classes, 'class', 'classes')} at {dollars(terms.fee)} each.{' '}
          <Standing state={state} clock={clock} />
        </p>
      </header>
      {lost && <p className="warn" role="status">Stellar’s test network is not answering, so this page may be a little behind. It keeps trying.</p>}
      {story && cast && (
        <div className="top">
          <StoryCard {...{ story, cast, state, history, clock, action }} />
          <MoneyBar course={course} now={now} />
        </div>
      )}
      <Register course={course} seats={seats} now={clock} nameOf={nameOf} caption={`Register for ${terms.name}`} />
      <div className="under">
        <div>
          {!cast && <MoneyBar course={course} now={now} />}
          <Promises terms={terms} />
        </div>
        <div>
          {cast ? (
            <details>
              <summary>Every button, without the story</summary>
              {actions}
            </details>
          ) : (
            actions
          )}
          <History lines={history} error={historyError} saved={savedSteps(id)} nameOf={nameOf} />
        </div>
      </div>
    </article>
  )
}

/** Whether classes can still be held, and if not, why. */
function Standing({ state: { course, now }, clock }: { state: CourseState; clock: number }) {
  const standing = phase(course, now)
  const starts = Number(course.terms.starts)
  const ends = countdown(silentAfter(course) + 1 - clock)
  const says = {
    running: now < starts ? `Classes start ${countdown(starts - clock)}. Without one, it ends ${ends}` : `Running. Without another class, it ends ${ends}`,
    silent: 'Over. The school went silent',
    stopped: 'Over. The school ended it early',
    finished: 'Finished. Every class was marked as held',
  }[standing]
  return <span className={`status ${standing}`}>{says}</span>
}

function Promises({ terms }: { terms: { starts: bigint; gap: bigint; objection: bigint; silence: bigint } }) {
  return (
    <section className="promises" aria-labelledby="promises-title">
      <h2 id="promises-title">What the school promised</h2>
      <ul>
        <li>The first day of classes is {date(Number(terms.starts))}.</li>
        <li>Classes are at least {duration(Number(terms.gap))} apart.</li>
        <li>Families have {duration(Number(terms.objection))} to say that a class did not happen.</li>
        <li>After {duration(Number(terms.silence))} without a class, the course is over and anyone can send the unused money back.</li>
      </ul>
      <p className="small">Fixed when the course opened.</p>
    </section>
  )
}
