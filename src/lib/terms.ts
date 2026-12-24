import { FLOORS, HANDOUT } from '../chain/network'
import { count, dollars, duration } from './words'

/** What a school fills in. Times are in seconds. */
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

/** The contract's own limits, by the names they have there. */
export const LIMITS = {
  MOST_CLASSES: 400,
  MOST_SEATS: 200,
  /** How many classes can wait for objections at once. */
  MOST_PENDING: 10,
  /** The longest time any promise can be, in seconds. */
  LONGEST: 366 * 86_400,
  LARGEST_FEE: 10n ** 15n,
  /** In bytes. */
  LONGEST_NAME: 80,
}
export const { MOST_CLASSES, MOST_SEATS } = LIMITS
const { MOST_PENDING, LONGEST, LARGEST_FEE, LONGEST_NAME } = LIMITS

/** The same rules as `check` in the contract, with a reason for each, so nobody pays to be refused. */
export function problems(t: Draft, now: number): string[] {
  const nameLength = new TextEncoder().encode(t.name.trim()).length
  const whole = (n: number, most: number) => Number.isInteger(n) && n >= 1 && n <= most
  return [
    nameLength === 0 && 'Give the course a name.',
    nameLength > LONGEST_NAME &&
      `Use a shorter name. There is room for ${LONGEST_NAME} plain letters, and for fewer in scripts such as Hindi or Chinese.`,
    (t.fee === undefined || t.fee <= 0n || t.fee > LARGEST_FEE) && 'Set the fee for one class, such as 20 or 12.50.',
    !whole(t.classes, MOST_CLASSES) && `A course has 1 to ${MOST_CLASSES} classes.`,
    t.fee !== undefined &&
      whole(t.classes, MOST_CLASSES) &&
      t.fee * BigInt(t.classes) > HANDOUT &&
      `A test account holds ${dollars(HANDOUT)}, so a whole course can cost no more than that here.`,
    !whole(t.seats, MOST_SEATS) && `A course has 1 to ${MOST_SEATS} seats.`,
    t.starts > now + LONGEST && 'The course has to start within a year.',
    t.silence > 0 && t.starts + t.silence <= now && 'The start date is too far in the past.',
    t.gap < FLOORS.gap && `Leave at least ${duration(FLOORS.gap)} between two classes.`,
    t.objection < FLOORS.objection && `Give families at least ${duration(FLOORS.objection)} to object.`,
    t.silence > LONGEST && 'The longest silence allowed is a year.',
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
      `Families have only ${duration(t.objection)} to say that a class did not happen. After that the fee belongs to the school.`,
    t.silence > 60 * day && `If the school shuts without a word, families wait ${duration(t.silence)} for their money.`,
    t.gap * t.classes < 7 * day &&
      t.classes > 1 &&
      `The school could mark all ${count(t.classes, 'class', 'classes')} within ${duration(t.gap * (t.classes - 1))}.`,
  ].filter((line) => typeof line === 'string')
}

/** The most classes a family can say did not happen at once, going by how quickly they can be marked. */
export const mostRefused = (t: Pick<Draft, 'classes' | 'gap' | 'objection'>): number =>
  Math.min(t.classes, Math.ceil(t.objection / t.gap))
