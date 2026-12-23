import { ROLLCALL_ID } from '../chain/network'
import type { CourseState, Seat } from '../chain/read'
import { canRefuse, phase, type Seats, whereMoneyIs } from './register'
import { parseDollars } from './words'

/** Real courses would use days. These are seconds, so the whole story fits in a few minutes. */
export const DEMO = { fee: parseDollars('20')!, classes: 8, seats: 4, gap: 10, objection: 90, silence: 120 }

/** The accounts that play the parts in one course, by address. */
export interface Story {
  course: number
  school: string
  you: string
  ben: string
  stranger: string
  /** The reader heard that a class did not happen and chose to keep the seat. */
  kept?: boolean
}

export type Step =
  | 'pay'
  /** Mark a class that happened. */
  | 'mark'
  /** Mark a class that did not happen. */
  | 'fake'
  /** Ben's family says it did not happen. */
  | 'object'
  /** The time to object ran out, so another class has to be marked first. */
  | 'late'
  /** The reader's own family can say so too, while there is time. */
  | 'choose'
  /** The school has shut. Nothing to do until its promised time runs out. */
  | 'wait'
  | 'home'
  | 'collect'
  | 'end'
  /** The course ended before the story got to the point, for example because the reader took a long break. */
  | 'ranout'

export const STEPS = ['Pay', 'Take the roll', 'Object', 'The school shuts', 'Money comes home'] as const

/** The latest seat an account took. */
export const seatOf = (seats: Seats, address: string): Seat | undefined => seats.find((seat) => seat?.family === address)

/** The story follows what is on the network, so it is right after a reload, a slow reader or a button pressed twice. */
export function stepOf(story: Story, { course, seats, now }: Omit<CourseState, 'id'>, clock: number): Step {
  const mine = seatOf(seats, story.you)
  const ben = seatOf(seats, story.ben)
  // Once Ben has left, anyone can have taken his seat, so not finding him means the same.
  const objected = course.disputed > 0 || !ben || ben.until !== undefined

  if (phase(course, now) !== 'running') {
    if (!mine || !objected) return 'ranout'
    const money = whereMoneyIs(course, now)
    if (money.unused > 0n) return 'home'
    return money.open + money.earned > 0n ? 'collect' : 'end'
  }
  if (!mine) return 'pay'
  if (objected) {
    const undecided = mine.until === undefined && !story.kept && canRefuse(course, mine, clock) > 0
    return undecided ? 'choose' : 'wait'
  }
  if (course.held === 0) return 'mark'
  if (course.held === 1) return 'fake'
  return canRefuse(course, ben, clock) > 0 ? 'object' : 'late'
}

/** Which of the five headings a step belongs to. */
export const chapter = (step: Step): number =>
  ({ pay: 0, mark: 1, fake: 1, object: 2, late: 2, choose: 2, wait: 3, ranout: 3, home: 4, collect: 4, end: 5 })[step]

/** The contract is part of the name, because course 5 of another copy of it is another course. */
const KEY = `rollcall.story.${ROLLCALL_ID}`

/** Kept here as well, so that the story goes on in a browser that will not store anything. */
let latest: Story | undefined

export function saveStory(story: Story): void {
  latest = story
  try {
    localStorage.setItem(KEY, JSON.stringify(story))
  } catch {
    // Without storage the story lasts until the page is closed.
  }
}

/** The last story started in this browser. */
export function savedStory(): Story | undefined {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (isStory(saved)) return saved
  } catch {
    // Storage is blocked or what is in it is damaged.
  }
  return latest
}

export function loadStory(course: number): Story | undefined {
  const story = savedStory()
  return story?.course === course ? story : undefined
}

function isStory(saved: unknown): saved is Story {
  const story = saved as Story | null
  return (
    typeof story === 'object' && story !== null && Number.isInteger(story.course) &&
    [story.school, story.you, story.ben, story.stranger].every((address) => typeof address === 'string')
  )
}
