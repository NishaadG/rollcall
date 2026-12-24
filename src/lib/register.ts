import type { Happened } from '../chain/history'
import type { Course, Seat } from '../chain/read'
import { countdown } from './words'

export type Seats = (Seat | undefined)[]

/**
 * What one box in the register says about one class for one family.
 *
 * - `blank`: not held yet. The family's money, still in the contract.
 * - `pencil`: marked as held, but the family can still say it did not happen.
 * - `ink`: held. The school has earned this fee.
 * - `refused`: marked, but the family said it did not happen. The fee went back.
 * - `returned`: not paid for. The fee went back when the seat ended, whether or not others had the class.
 * - `before`: held before this family joined, so it never paid for it.
 */
export type Box = 'blank' | 'pencil' | 'ink' | 'refused' | 'returned' | 'before'

export type Phase =
  /** Classes can still be held. */
  | 'running'
  /** The school has been silent for longer than it promised. */
  | 'silent'
  /** The school ended the course early. */
  | 'stopped'
  /** Every class was held. */
  | 'finished'

export function phase(course: Course, now: number): Phase {
  if (course.stopped) return 'stopped'
  if (course.held >= course.terms.classes) return 'finished'
  return now > Number(course.last + course.terms.silence) ? 'silent' : 'running'
}

/** Marks that can still be objected to at `now`. The contract drops the older ones only when something next happens. */
export function openMarks(course: Course, now: number): Course['pending'] {
  return course.pending.filter((mark) => now < Number(mark.at + course.terms.objection))
}

export function boxes(course: Course, seat: Seat, now: number): Box[] {
  const held = seat.until ?? course.held
  const firstOpen = course.held - openMarks(course, now).length
  return Array.from({ length: course.terms.classes }, (_, n): Box => {
    if (n < seat.from) return 'before'
    if (seat.until !== undefined) {
      if (n >= held) return 'returned'
      return n >= held - seat.not_held ? 'refused' : 'ink'
    }
    if (n >= held) return 'blank'
    return n >= firstOpen ? 'pencil' : 'ink'
  })
}

/** The seats that have a family in them now, with their numbers. */
export const takenSeats = (seats: Seats): { seat: Seat; n: number }[] =>
  seats.flatMap((seat, n) => (seat && seat.until === undefined ? [{ seat, n }] : []))

/** The first seat a new family could take, or undefined when the course is full. */
export function freeSeat(course: Course, seats: Seats): number | undefined {
  const taken = new Set(takenSeats(seats).map(({ n }) => n))
  return Array.from({ length: course.terms.seats }, (_, n) => n).find((n) => !taken.has(n))
}

/**
 * The classes this family can still object to that another family has already said did not happen, numbered from 1.
 * It is the best reason a family has to look now.
 */
export function objectedByOthers(course: Course, seats: Seats, history: Happened[], mine: Seat, now: number): number[] {
  const firstOpen = course.held - canRefuse(course, mine, now)
  const said = refusedClasses(seats, history)
  return range(firstOpen, course.held).filter((n) => said.has(n)).map((n) => n + 1)
}

/**
 * The classes that some family said did not happen, counted from 0. A seat only remembers its last family, so a school
 * could hide an objection by filling the seat again. The history still has it, for the week that the network keeps it.
 */
function refusedClasses(seats: Seats, history: Happened[]): Set<number> {
  const refused = new Set(seats.flatMap((seat) => (seat?.until === undefined ? [] : range(seat.until - seat.not_held, seat.until))))
  let held = 0
  for (const line of history.toReversed()) {
    if (line.kind === 'marked') held = line.number
    if (line.kind === 'left') for (const n of range(held - line.notHeld, held)) refused.add(n)
  }
  return refused
}

/** When a class, numbered from 1, can no longer be objected to. Every class has its own limit, so an earlier one closes earlier. */
export function closesAt(course: Course, number: number): number {
  const mark = course.pending.at(number - course.held - 1)
  return mark ? Number(mark.at + course.terms.objection) : 0
}

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

/** How many of the latest classes this family can still say did not happen. */
export function canRefuse(course: Course, seat: Seat, now: number): number {
  return boxes(course, seat, now).filter((box) => box === 'pencil').length
}

/** What a family gets back if its seat ends now. */
export function wouldReturn(course: Course, notHeld = 0): bigint {
  return course.terms.fee * BigInt(course.terms.classes - course.held + notHeld)
}

export interface Money {
  /** Paid for classes that have not been held. It belongs to the families. */
  unused: bigint
  /** For classes that can still be objected to. */
  open: bigint
  /** Earned by the school and waiting for it to collect. */
  earned: bigint
  /** Already paid to the school. */
  collected: bigint
}

/** Where every fee paid into a course is now. The first three add up to what the contract is holding. */
export function whereMoneyIs(course: Course, now: number): Money {
  const { fee, classes } = course.terms
  const open = openMarks(course, now)
  const openFees = open.reduce((sum, mark) => sum + fee * BigInt(mark.seats), 0n)
  const allPending = course.pending.reduce((sum, mark) => sum + fee * BigInt(mark.seats), 0n)
  return {
    unused: fee * BigInt(course.seats) * BigInt(classes - course.held),
    open: openFees,
    earned: course.earned + allPending - openFees,
    collected: course.collected,
  }
}

/** When the next thing can happen, in the network's seconds. */
export const nextClassAt = (course: Course): number =>
  Number(course.held === 0 ? course.last : course.last + course.terms.gap)
/** Why the next class cannot be marked yet, if it cannot. `now` is the network's time and `clock` is the running one. */
export function tooSoon(course: Course, now: number, clock: number): string | undefined {
  const opens = nextClassAt(course)
  if (now >= opens) return undefined
  return `${course.held === 0 ? 'Classes start' : 'The next class can be marked'} ${countdown(opens - clock)}`
}
export const silentAfter = (course: Course): number => Number(course.last + course.terms.silence)
/** When the newest class can no longer be objected to, or 0 if none can. */
export const objectionsEnd = (course: Course): number =>
  Number(course.pending.reduce((end, mark) => (mark.at > end ? mark.at : end), 0n) + (course.pending.length ? course.terms.objection : 0n))
