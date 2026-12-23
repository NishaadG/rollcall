import { HANDOUT } from '../chain/network'
import { count, dollars, duration } from './words'

/** What a centre fills in. Times are in seconds. */
export interface Draft {
  name: string
  fee: bigint | undefined
  classes: number
  seats: number
  starts: number
  gap: number
  objection: number
  silence: number
}

export const MOST_CLASSES = 400
export const MOST_SEATS = 200
const MOST_PENDING = 10
const YEAR = 366 * 86_400
const LARGEST_FEE = 10n ** 15n

/** The same rules as `check` in the contract, with a reason for each, so nobody pays to be refused. */
export function problems(t: Draft, now: number): string[] {
  const nameLength = new TextEncoder().encode(t.name.trim()).length
  const whole = (n: number, most: number) => Number.isInteger(n) && n >= 1 && n <= most
  return [
    nameLength === 0 && 'Give the course a name.',
    nameLength > 80 && 'Use a shorter name, up to 80 characters.',
    (t.fee === undefined || t.fee <= 0n || t.fee > LARGEST_FEE) && 'Set the fee for one class, such as 20 or 12.50.',
    !whole(t.classes, MOST_CLASSES) && `A course has 1 to ${MOST_CLASSES} classes.`,
    t.fee !== undefined &&
      whole(t.classes, MOST_CLASSES) &&
      t.fee * BigInt(t.classes) > HANDOUT &&
      `A test account holds ${dollars(HANDOUT)}, so a whole course can cost no more than that here.`,
    !whole(t.seats, MOST_SEATS) && `A course has 1 to ${MOST_SEATS} seats.`,
    t.starts > now + YEAR && 'The course has to start within a year.',
    t.starts + t.silence <= now && 'The start date is too far in the past.',
    t.gap < 1 && 'Leave some time between two classes.',
    t.silence > YEAR && 'The longest silence allowed is a year.',
    t.objection >= t.silence && 'The time to object must be shorter than the silence that ends the course.',
    t.gap >= t.silence && 'The silence that ends the course must be longer than the time between two classes.',
    Math.floor(t.objection / Math.max(1, t.gap)) >= MOST_PENDING &&
      'Too many classes could be waiting for objections at once. Shorten the time to object, or space the classes out.',
  ].filter((line) => typeof line === 'string')
}

/** Terms the contract accepts but a family should think twice about. */
export function warnings(t: Pick<Draft, 'classes' | 'gap' | 'objection' | 'silence'>): string[] {
  const day = 86_400
  return [
    t.objection < day &&
      `Families have only ${duration(t.objection)} to say that a class did not happen. After that the fee is the centre's.`,
    t.silence > 60 * day && `If the centre shuts without a word, families wait ${duration(t.silence)} for their money.`,
    t.gap * t.classes < 7 * day &&
      t.classes > 1 &&
      `The centre could mark all ${count(t.classes, 'class', 'classes')} within ${duration(t.gap * (t.classes - 1))}.`,
  ].filter((line) => typeof line === 'string')
}
