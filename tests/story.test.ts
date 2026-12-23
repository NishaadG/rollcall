import { describe, expect, it } from 'vitest'
import type { Course, Seat } from '../src/chain/read'
import { chapter, stepOf } from '../src/lib/story'

const FEE = 200_000_000n
const seat = (change: Partial<Seat> = {}): Seat => ({ family: 'F', from: 0, until: undefined, not_held: 0, refund: 0n, ...change })
const course = (change: Partial<Course> = {}): Course => ({
  terms: { centre: 'C', name: 'Piano', token: 'T', fee: FEE, classes: 8, seats: 4, starts: 100n, gap: 5n, objection: 45n, silence: 120n },
  held: 0, last: 100n, seats: 3, pending: [], earned: 0n, collected: 0n, disputed: 0, stopped: false, ...change,
})
const step = (c: Course, seats: (Seat | undefined)[], now: number, clock = now) => stepOf({ course: c, seats, now }, clock)
const all = [seat(), seat(), seat()]
const mark = (at: bigint) => ({ at, seats: 3 })

describe('the guided story', () => {
  it('goes from paying to the end in order', () => {
    const left = seat({ until: 2, not_held: 1, refund: 7n * FEE })
    const home = seat({ until: 2, refund: 6n * FEE })
    const steps = [
      step(course({ seats: 2 }), [undefined, seat(), seat()], 105),
      step(course(), all, 110),
      step(course({ held: 1, last: 110n, pending: [mark(110n)] }), all, 116),
      step(course({ held: 2, last: 120n, pending: [mark(110n), mark(120n)] }), all, 125),
      step(course({ held: 2, last: 120n, seats: 2, disputed: 1 }), [seat(), left, seat()], 135),
      step(course({ held: 2, last: 120n, seats: 2, disputed: 1, earned: 5n * FEE }), [seat(), left, seat()], 241),
      step(course({ held: 2, last: 120n, seats: 0, disputed: 1, earned: 5n * FEE }), [home, left, home], 245),
      step(course({ held: 2, last: 120n, seats: 0, disputed: 1, collected: 5n * FEE }), [home, left, home], 250),
    ]
    expect(steps).toEqual(['pay', 'mark', 'fake', 'object', 'wait', 'home', 'collect', 'end'])
    expect(steps.map(chapter)).toEqual([0, 1, 1, 2, 3, 4, 4, 5])
  })

  it('asks for another class when the time to object ran out', () => {
    const c = course({ held: 2, last: 120n, pending: [mark(120n)] })
    expect(step(c, all, 164)).toBe('object')
    // The running clock has passed the limit although the newest block has not. Objecting now would arrive too late.
    expect(step(c, all, 164, 166)).toBe('late')
  })

  it('never offers to send money home before the network agrees that the course is over', () => {
    const c = course({ held: 2, last: 120n, seats: 2, disputed: 1 })
    expect(step(c, [seat(), seat({ until: 2, not_held: 1 }), seat()], 240, 245)).toBe('wait')
    expect(step(c, [seat(), seat({ until: 2, not_held: 1 }), seat()], 241, 245)).toBe('home')
  })

  it('still ends well when the reader is so slow that the school goes silent first', () => {
    expect(step(course({ seats: 2 }), [undefined, seat(), seat()], 221)).toBe('home')
    expect(step(course({ seats: 0 }), [undefined, seat({ until: 0 }), seat({ until: 0 })], 230)).toBe('end')
  })
})
