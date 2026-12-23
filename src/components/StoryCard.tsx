import { type ReactNode, useEffect, useRef, useState } from 'react'
import { collect, leave, markClass, sendMoneyHome, takeSeat } from '../chain/act'
import type { Person } from '../chain/people'
import type { CourseState } from '../chain/read'
import { freeSeat, nextClassAt, objectionsEnd, phase, silentAfter, takenSeats, whereMoneyIs, wouldReturn } from '../lib/register'
import { chapter, saveStory, seatOf, stepOf, type Story, STEPS } from '../lib/story'
import { countdown, dollars, duration } from '../lib/words'
import { Press } from './Press'
import { StartButton } from './StartButton'
import { Trouble } from './Trouble'
import type { Action } from './useAction'

/** The people who play the parts, once all of them have been found in this browser. */
export type Cast = Record<'school' | 'you' | 'ben' | 'stranger', Person>

export function castOf(story: Story, people: Person[]): Cast | undefined {
  const who = (address: string) => people.find((p) => p.address === address)
  const [school, you, ben, stranger] = [who(story.school), who(story.you), who(story.ben), who(story.stranger)]
  return school && you && ben && stranger && { school, you, ben, stranger }
}

interface Props {
  story: Story
  cast: Cast
  state: CourseState
  /** The running clock, for countdowns. */
  clock: number
  action: Action
}

/** Walks through one course from paying to getting the money back. The reader plays every part. */
export function StoryCard({ story: saved, cast, state, clock, action }: Props) {
  const [story, setStory] = useState(saved)
  const { id, course, seats, now } = state
  const { school, you, ben, stranger } = cast
  const step = stepOf(story, state, clock)
  const { card, said } = useNewStep(step, action.clear)

  const { fee, classes, objection, silence } = course.terms
  const latest = course.held
  const opens = nextClassAt(course)
  const waitForClass = now < opens ? `The next class can be marked ${countdown(opens - clock)}` : undefined
  const mark = () => action.run('mark', (tell) => markClass(school, id, tell))
  /** Says that the latest class did not happen, and accepts the ones before it. */
  const object = (family: Person) => {
    const n = seats.findIndex((seat) => seat?.family === family.address)
    return action.run('object', (tell) => leave(family, id, n, latest - 1, tell))
  }
  const sendHome = (name: string) =>
    action.run(name, (tell) => sendMoneyHome(stranger, id, takenSeats(seats).map(({ n }) => n), tell))
  const keepSeat = () => {
    const next = { ...story, kept: true }
    saveStory(next)
    setStory(next)
  }
  const mine = seatOf(seats, you.address)
  const money = whereMoneyIs(course, now)
  const timeLeft = duration(objectionsEnd(course) - clock)
  const at = chapter(step)

  return (
    <section className="story" aria-labelledby="story-title" ref={card}>
      <ol className="steps" aria-label="The story so far">
        {STEPS.map((name, i) => (
          <li key={name} className={i < at ? 'done' : undefined} aria-current={i === at ? 'step' : undefined}>
            {name}
          </li>
        ))}
      </ol>
      <p className="sr" role="status">{said}</p>
      <div className="story-body">
        {step === 'pay' && (
          <Part as="a parent" title={`${classes} piano classes cost ${dollars(wouldReturn(course))}, and the school wants it all today`}>
            <p>
              Pay it. The money goes into the contract. The school cannot touch it until it marks a class and your time to object to that
              class runs out.
            </p>
            <Press action={action} name="pay" onPress={() => action.run('pay', (tell) => takeSeat(you, id, freeSeat(course, seats) ?? 0, tell))}>
              Pay {dollars(wouldReturn(course))}
            </Press>
          </Part>
        )}
        {step === 'mark' && (
          <Part as="the school" title="The first class has just finished">
            <p>
              Take the roll. One {dollars(fee)} fee per child is set aside for you, in pencil. If no family objects within{' '}
              {duration(Number(objection))}, it turns to ink and it is yours.
            </p>
            <Press action={action} name="mark" onPress={mark} wait={waitForClass}>
              Mark class 1 as held
            </Press>
          </Part>
        )}
        {step === 'fake' && (
          <Part as="a dishonest school" title="Now mark a class that never happened">
            <p>Nobody taught anything today. Mark it anyway and see how far you get.</p>
            <Press action={action} name="mark" onPress={mark} wait={waitForClass}>
              Mark class {latest + 1} anyway
            </Press>
          </Part>
        )}
        {step === 'object' && (
          <Part as="Ben’s parent" title="Ben waited outside a locked door">
            <p>
              A pencil tick is not final. For {timeLeft} more, you can say the class did not happen. You get that fee back with every unused
              one, and Ben’s seat ends.
            </p>
            <Press action={action} name="object" onPress={() => object(ben)}>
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
              Mark class {latest + 1}
            </Press>
          </Part>
        )}
        {step === 'choose' && (
          <Part as="a parent again" title={`Ben’s family says class ${latest} did not happen`}>
            <p>
              You have {timeLeft} to say so too. If you do, you get that fee back with every unused one, and your child’s seat ends. If you
              say nothing, the school earns your {dollars(fee)} for it.
            </p>
            <div className="row">
              <Press action={action} name="object" onPress={() => object(you)}>
                Say so too. Take {dollars(wouldReturn(course, 1))} back
              </Press>
              <button type="button" className="quiet" aria-disabled={Boolean(action.busy)} onClick={() => !action.busy && keepSeat()}>
                Say nothing and keep the seat
              </button>
            </div>
          </Part>
        )}
        {step === 'wait' && (
          <Part as={mine?.until === undefined ? 'a parent again' : 'another parent, still waiting'} title="The school shuts, and nobody answers the phone">
            <p>
              Its terms promise a class at least every {duration(Number(silence))}. Once that passes in silence, the course is over. There
              is no form to fill in and nobody to convince.
            </p>
            <p className="clock" role="timer">
              The course ends by itself <strong>{countdown(silentAfter(course) + 1 - clock)}</strong>
            </p>
            <p>While you wait, try to cheat. Neither of these should work.</p>
            <div className="row">
              <Press action={action} name="early" quiet onPress={() => sendHome('early')}>
                Send the money home early
              </Press>
              <Press action={action} name="return" quiet onPress={() => action.run('return', (tell) => takeSeat(ben, id, freeSeat(course, seats) ?? 0, tell))}>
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
              wait={now < objectionsEnd(course) ? `Families can still object. This opens ${countdown(objectionsEnd(course) - clock)}` : undefined}
              onPress={() => sendHome('home')}
            >
              Send {dollars(money.unused)} home
            </Press>
          </Part>
        )}
        {step === 'collect' && (
          <Part as="the school" title="The school collects what nobody took back">
            <p>
              These families did not object in time, so their fees are yours, even for the class that never happened. What you lose by
              shutting is every class you did not mark.
            </p>
            <Press
              action={action}
              name="collect"
              wait={money.earned === 0n ? `Families can still object. This opens ${countdown(objectionsEnd(course) - clock)}` : undefined}
              onPress={() => action.run('collect', (tell) => collect(school, id, tell))}
            >
              Collect {dollars(money.earned)}
            </Press>
          </Part>
        )}
        {step === 'end' && mine && (
          <End
            paid={fee * BigInt(classes - mine.from)}
            back={mine.refund}
            school={course.collected}
            missed={mine.not_held === 0 ? fee : 0n}
            latest={latest}
          />
        )}
        {step === 'ranout' && <RanOut state={state} />}
      </div>
      <Trouble trouble={action.trouble} />
    </section>
  )
}

/**
 * Starts each step fresh. A refusal from the step before no longer applies, and the button that was just pressed is
 * gone, so a keyboard or screen reader user would be left at the top of the page. This moves them to the new heading.
 * Someone who is reading elsewhere is told, but not moved.
 */
function useNewStep(step: string, clear: () => void) {
  const card = useRef<HTMLElement>(null)
  const last = useRef(step)
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (last.current === step) return
    last.current = step
    clear()
    const heading = card.current?.querySelector('h2')
    if (document.activeElement === document.body) heading?.focus({ preventScroll: true })
    else setSaid(heading?.textContent ?? '')
  }, [step, clear])
  return { card, said }
}

function Part({ as, title, children }: { as: string; title: string; children: ReactNode }) {
  return (
    <>
      <p className="role">You are {as}</p>
      <h2 id="story-title" tabIndex={-1}>{title}</h2>
      {children}
    </>
  )
}

function End({ paid, back, school, missed, latest }: { paid: bigint; back: bigint; school: bigint; missed: bigint; latest: number }) {
  return (
    <>
      <p className="role">You are done</p>
      <h2 id="story-title" tabIndex={-1}>You paid {dollars(paid)} and got {dollars(back)} back</h2>
      <p>
        The school kept {dollars(school)}, for marks that nobody objected to in time. Nobody had to find it or sue it. Every payment is
        under “On the record” with its proof.
      </p>
      {missed > 0n ? (
        <p>
          Look at class {latest}, though. It never happened, and you said nothing, so your own {dollars(missed)} for it went to the school.
          Rollcall gives you the time to object. It cannot do it for you.
        </p>
      ) : (
        <p>You paid only for the class that happened. A family that said nothing also paid for the one that did not.</p>
      )}
      <Next />
    </>
  )
}

function RanOut({ state: { course, now } }: { state: CourseState }) {
  const silent = phase(course, now) === 'silent'
  return (
    <>
      <p className="role">Start again to play it through</p>
      <h2 id="story-title" tabIndex={-1}>{silent ? 'This course ran out while you were reading' : 'This course is already over'}</h2>
      <p>
        {silent
          ? `Its school promised a class at least every ${duration(Number(course.terms.silence))} and marked none in that time, so the contract ended it. A real course would allow weeks.`
          : 'The rest of the story needs a course that is still running.'}
        {course.seats > 0 && ' The families in it can still get their unused money, under “Every button” below.'}
      </p>
      <Next />
    </>
  )
}

const Next = () => (
  <div className="row">
    <StartButton again />
    <a className="button quiet" href="#/open/quick">Open a course with your own terms</a>
  </div>
)
