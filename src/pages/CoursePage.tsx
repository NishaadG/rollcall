import { useState } from 'react'
import { MONEY_ID } from '../chain/network'
import { Actions } from '../components/Actions'
import { History } from '../components/History'
import { MoneyBar } from '../components/MoneyBar'
import { Register } from '../components/Register'
import { StoryCard } from '../components/StoryCard'
import { useAction } from '../components/useAction'
import { nameOf, usePeople } from '../lib/people'
import { phase, silentAfter } from '../lib/register'
import { loadStory } from '../lib/story'
import { useCourse, useNow } from '../lib/useCourse'
import { count, countdown, dollars, duration, short } from '../lib/words'

export function CoursePage({ id }: { id: number }) {
  const { state, history, error, refresh } = useCourse(id)
  const clock = useNow(state?.now)
  const people = usePeople()
  const action = useAction(refresh)
  const [story] = useState(() => loadStory(id))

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
  const guide = story && people.some((p) => p.address === story.you) ? story : undefined
  const now_ = phase(course, now)
  const status = {
    running: `Running. Without another class, it ends ${countdown(silentAfter(course) + 1 - clock)}`,
    silent: 'Over. The school went silent',
    stopped: 'Over. The school ended it early',
    finished: 'Finished. Every class was marked as held',
  }[now_]

  if (terms.token !== MONEY_ID) {
    return (
      <section className="plain">
        <h1>{terms.name}</h1>
        <p>This course is paid in a token this site does not know, so its amounts cannot be shown safely. Do not pay into it from here.</p>
      </section>
    )
  }

  return (
    <article className="course">
      <header className="title">
        <h1>{terms.name}</h1>
        <p>
          {nameOf(terms.centre) ?? `School ${short(terms.centre)}`}. {count(terms.classes, 'class', 'classes')} at {dollars(terms.fee)} each.{' '}
          <span className={`status ${now_}`}>{status}</span>
        </p>
      </header>
      {guide && (
        <div className="top">
          <StoryCard {...{ story: guide, state, clock, people, action }} />
          <MoneyBar course={course} now={now} />
        </div>
      )}
      <Register course={course} seats={seats} now={clock} nameOf={nameOf} caption={`Register for ${terms.name}`} />
      <div className="under">
        <div>
          {!guide && <MoneyBar course={course} now={now} />}
          <Promises terms={terms} />
        </div>
        <div>
          {guide ? (
            <details>
              <summary>Every button, without the story</summary>
              <Actions {...{ state, clock, people, action }} />
            </details>
          ) : (
            <Actions {...{ state, clock, people, action }} />
          )}
          <History lines={history} nameOf={nameOf} />
        </div>
      </div>
      {error && <p className="error" role="alert">{error} The register above may be a little behind.</p>}
    </article>
  )
}

function Promises({ terms }: { terms: { gap: bigint; objection: bigint; silence: bigint } }) {
  return (
    <section className="promises" aria-labelledby="promises-title">
      <h2 id="promises-title">What the school promised</h2>
      <ul>
        <li>Classes are at least {duration(Number(terms.gap))} apart.</li>
        <li>Families have {duration(Number(terms.objection))} to say that a class did not happen.</li>
        <li>After {duration(Number(terms.silence))} without a class, the course is over and unused money goes back.</li>
      </ul>
      <p className="small">These were fixed when the course opened. Nobody can change them, not even the school or us.</p>
    </section>
  )
}
