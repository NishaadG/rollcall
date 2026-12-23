import { type ReactNode, useState } from 'react'
import { collect, leave, markClass, sendMoneyHome, takeSeat } from '../chain/act'
import type { CourseState } from '../chain/read'
import type { Person } from '../chain/people'
import { nextClassAt, objectionsEnd, silentAfter, whereMoneyIs, wouldReturn } from '../lib/register'
import { go, courseHref } from '../lib/route'
import { startStory } from '../lib/startStory'
import { BEN, chapter, CLEO, stepOf, type Story, STEPS, YOU } from '../lib/story'
import { countdown, dollars, duration } from '../lib/words'
import { Press } from './Press'
import type { Action } from './useAction'

interface Props {
  story: Story
  state: CourseState
  /** The running clock, for countdowns. */
  clock: number
  people: Person[]
  action: Action
}

/** Walks through one course from paying to getting the money back. The reader plays every part. */
export function StoryCard({ story, state, clock, people, action }: Props) {
  const { id, course, seats, now } = state
  const step = stepOf(state, clock)
  const who = (address: string) => people.find((p) => p.address === address)
  const [school, you, ben, stranger] = [who(story.school), who(story.you), who(story.ben), who(story.stranger)]
  if (!school || !you || !ben || !stranger) return null

  const { fee, classes, objection, silence } = course.terms
  const next = course.held + 1
  const opens = nextClassAt(course)
  const waitForClass = now < opens ? `The next class can be marked ${countdown(opens - clock)}` : undefined
  const mark = () => action.run('mark', () => markClass(school, id))
  const mine = seats[YOU]
  const left = chapter(step)

  return (
    <section className="story" aria-labelledby="story-title">
      <ol className="steps" aria-label="The story so far">
        {STEPS.map((name, i) => (
          <li key={name} className={i < left ? 'done' : undefined} aria-current={i === left ? 'step' : undefined}>
            {name}
          </li>
        ))}
      </ol>
      <div className="story-body" aria-live="polite">
        {step === 'pay' && (
          <Part as="a parent" title={`${classes} piano classes cost ${dollars(wouldReturn(course))}, and the school wants it all today`}>
            <p>Pay it. The money goes into the contract, and the school cannot touch it until it has taught a class.</p>
            <Press action={action} name="pay" onPress={() => action.run('pay', () => takeSeat(you, id, YOU))}>
              Pay {dollars(wouldReturn(course))}
            </Press>
          </Part>
        )}
        {step === 'mark' && (
          <Part as="the school" title="The first class has just finished">
            <p>Take the roll. That puts one {dollars(fee)} fee per child on its way to you, and no more than that.</p>
            <Press action={action} name="mark" onPress={mark} wait={waitForClass}>
              Mark class 1 as held
            </Press>
          </Part>
        )}
        {step === 'fake' && (
          <Part as="a dishonest school" title="Now mark a class that never happened">
            <p>Nobody taught anything today. Mark it anyway and see how far you get.</p>
            <Press action={action} name="mark" onPress={mark} wait={waitForClass}>
              Mark class {next} anyway
            </Press>
          </Part>
        )}
        {step === 'object' && (
          <Part as="Ben’s parent" title="Ben waited outside a locked door">
            <p>
              A pencil tick is not final. For {duration(objectionsEnd(course) - clock)} more, you can say the class did not happen. You get
              that fee back with every unused one, and Ben’s seat ends.
            </p>
            <Press action={action} name="object" onPress={() => action.run('object', () => leave(ben, id, BEN, course.held - 1))}>
              It did not happen. Take {dollars(wouldReturn(course, 1))} back
            </Press>
          </Part>
        )}
        {step === 'late' && (
          <Part as="a dishonest school" title="The time to object ran out">
            <p>
              This course gives families {duration(Number(objection))}. A real one would give days. Mark another class that did not
              happen, then object to it in time.
            </p>
            <Press action={action} name="mark" onPress={mark} wait={waitForClass}>
              Mark class {next}
            </Press>
          </Part>
        )}
        {step === 'wait' && (
          <Part as="out of luck, or so it seems" title="The school shuts, and nobody answers the phone">
            <p>
              Its terms promise a class at least every {duration(Number(silence))}. Once that passes in silence, the course is over. There
              is no form to fill in and nobody to convince.
            </p>
            <p className="clock" role="timer">
              The course ends by itself <strong>{countdown(silentAfter(course) + 1 - clock)}</strong>
            </p>
            <p>While you wait, try to cheat. Neither of these should work.</p>
            <div className="row">
              <Press action={action} name="early" quiet onPress={() => action.run('early', () => sendMoneyHome(stranger, id, taken(state)))}>
                Send the money home early
              </Press>
              <Press action={action} name="return" quiet onPress={() => action.run('return', () => takeSeat(ben, id, FREE))}>
                Bring Ben back for more free classes
              </Press>
            </div>
          </Part>
        )}
        {step === 'home' && (
          <Part as="a complete stranger" title="The school is gone. The money is not">
            <p>Anyone at all may press this. The contract can only send each family’s money to the family that paid it.</p>
            <Press
              action={action}
              name="home"
              onPress={() => action.run('home', () => sendMoneyHome(stranger, id, taken(state)))}
            >
              Send {dollars(whereMoneyIs(course, now).unused)} home
            </Press>
          </Part>
        )}
        {step === 'collect' && (
          <Part as="the school" title="A fair school still gets what it earned">
            <p>Nobody objected to these classes in time, so their fees are yours. What you lose by shutting is the classes you never held.</p>
            <Press action={action} name="collect" onPress={() => action.run('collect', () => collect(school, id))}>
              Collect {dollars(whereMoneyIs(course, now).earned)}
            </Press>
          </Part>
        )}
        {step === 'end' && (
          <End
            paid={mine ? fee * BigInt(classes - mine.from) : 0n}
            back={mine?.refund ?? 0n}
            school={course.collected}
            missed={mine !== undefined && mine.not_held === 0 && course.disputed > 0 ? fee : 0n}
          />
        )}
      </div>
      {action.error && <p className="refusal" role="alert"><strong>Refused.</strong> {action.error}</p>}
    </section>
  )
}

/** A seat nobody has in the story. */
const FREE = 3

/** Every seat that still has a family in it. */
const taken = ({ seats }: CourseState): number[] =>
  [YOU, BEN, CLEO].filter((n) => seats[n] && seats[n].until === undefined)

function Part({ as, title, children }: { as: string; title: string; children: ReactNode }) {
  return (
    <>
      <p className="role">You are {as}</p>
      <h2 id="story-title">{title}</h2>
      {children}
    </>
  )
}

function End({ paid, back, school, missed }: { paid: bigint; back: bigint; school: bigint; missed: bigint }) {
  return (
    <>
      <p className="role">You are done</p>
      <h2 id="story-title">
        {paid > 0n ? `You paid ${dollars(paid)} and got ${dollars(back)} back` : 'Everyone got their unused money back'}
      </h2>
      <p>
        The school kept {dollars(school)}, for the classes nobody objected to in time. Nobody had to find it, sue it or trust it. Every
        step is under “On the record” with its proof.
      </p>
      {missed > 0n && (
        <p>
          Look at class 2, though. It never happened, but only Ben’s family said so. Your own {dollars(missed)} for it went to the school.
          Rollcall gives you the time to object. It cannot do it for you.
        </p>
      )}
      <p className="row">
        <StartButton again />
        <a className="button quiet" href="#/open">Open a course with your own terms</a>
      </p>
    </>
  )
}

/** Starts a new story and goes to it. */
export function StartButton({ again }: { again?: boolean }) {
  const [doing, setDoing] = useState<string>()
  const [error, setError] = useState<string>()
  const start = async () => {
    setError(undefined)
    try {
      go(courseHref(await startStory(setDoing)))
    } catch (e) {
      setError((e as Error).message)
    }
    setDoing(undefined)
  }
  return (
    <span className="press">
      <button type="button" className="main" aria-disabled={Boolean(doing)} onClick={() => !doing && void start()}>
        {again ? 'Run it again' : 'Try it with play money'}
      </button>
      <span className="press-note" role="status">
        {doing && <><span className="pen" aria-hidden="true" />{doing}</>}
      </span>
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  )
}
