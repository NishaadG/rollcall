import type { CourseState } from '../chain/read'
import { canRefuse, openMarks, phase, whereMoneyIs } from './register'

/** The accounts that play the parts, by address. Seats are 0 for the reader's child, 1 for Ben and 2 for Cleo. */
export interface Story {
  course: number
  school: string
  you: string
  ben: string
  stranger: string
}

export const YOU = 0
export const BEN = 1
export const CLEO = 2

export type Step =
  | 'pay'
  /** Mark a class that happened. */
  | 'mark'
  /** Mark a class that did not happen. */
  | 'fake'
  | 'object'
  /** The time to object ran out, so another class has to be marked first. */
  | 'late'
  /** The school has shut. Nothing to do until its promised time runs out. */
  | 'wait'
  | 'home'
  | 'collect'
  | 'end'

export const STEPS = ['Pay', 'Take the roll', 'Object', 'The school shuts', 'Money comes home'] as const

/** The story follows what is on the network, so it is right after a reload, a slow reader or a button pressed twice. */
export function stepOf({ course, seats }: Pick<CourseState, 'course' | 'seats'>, now: number): Step {
  const running = phase(course, now) === 'running'
  if (!running) {
    if (course.seats > 0) return 'home'
    return whereMoneyIs(course, now).earned > 0n ? 'collect' : 'end'
  }
  if (!seats[YOU]) return 'pay'
  if (course.held === 0) return 'mark'
  const ben = seats[BEN]
  if (course.disputed > 0 || !ben || ben.until !== undefined) return 'wait'
  if (course.held === 1) return 'fake'
  return openMarks(course, now).length > 0 && canRefuse(course, ben, now) > 0 ? 'object' : 'late'
}

/** Which of the five headings a step belongs to. */
export const chapter = (step: Step): number =>
  ({ pay: 0, mark: 1, fake: 1, object: 2, late: 2, wait: 3, home: 4, collect: 4, end: 5 })[step]

const KEY = 'rollcall.story'

export function saveStory(story: Story): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(story))
  } catch {
    // Without storage the course still works, only without its guide after a reload.
  }
}

export function loadStory(course: number): Story | undefined {
  try {
    const story = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Story | null
    return story?.course === course ? story : undefined
  } catch {
    return undefined
  }
}
