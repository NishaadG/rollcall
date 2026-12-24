import { describe, expect, it } from 'vitest'
import type { Happened } from '../src/chain/history'
import type { Course, Seat } from '../src/chain/read'
import { boxes, canRefuse, closesAt, freeSeat, objectedByOthers, openMarks, phase, takenSeats, tooSoon, whereMoneyIs, wouldReturn } from '../src/lib/register'

const FEE = 200_000_000n

const course = (change: Partial<Course> = {}, terms: Partial<Course['terms']> = {}): Course => ({
  terms: {
    school: 'C', name: 'Piano', token: 'T', fee: FEE, classes: 8, seats: 4,
    starts: 100n, gap: 10n, objection: 40n, silence: 90n, ...terms,
  },
  held: 0, last: 100n, seats: 0, pending: [], earned: 0n, collected: 0n, disputed: 0, removed: 0, stopped: false, ...change,
})
const seat = (change: Partial<Seat> = {}): Seat => ({ family: 'F', from: 0, until: undefined, not_held: 0, refund: 0n, ...change })
const line = (...args: Parameters<typeof boxes>) =>
  boxes(...args).map((b) => ({ blank: '_', pencil: 'p', ink: 'x', refused: 'R', returned: '<', before: '.' })[b]).join('')

describe('a class that cannot be marked yet', () => {
  it('waits for the first day, and after that for the time between two classes', () => {
    expect(tooSoon(course(), 99, 97)).toBe('Classes start in 3 seconds')
    expect(tooSoon(course(), 100, 100)).toBeUndefined()
    expect(tooSoon(course({ held: 1, last: 130n }), 139, 139)).toBe('The next class can be marked in 1 second')
    expect(tooSoon(course({ held: 1, last: 130n }), 140, 140)).toBeUndefined()
  })
})

describe('a row of the register', () => {
  const marks = [{ at: 130n, seats: 2 }, { at: 140n, seats: 2 }]

  it('inks a class only once nobody can object to it', () => {
    const c = course({ held: 4, last: 140n, pending: marks })
    expect(line(c, seat(), 169)).toBe('xxpp____')
    expect(line(c, seat(), 170)).toBe('xxxp____')
    expect(line(c, seat(), 180)).toBe('xxxx____')
  })

  it('leaves out classes from before the family joined', () => {
    const c = course({ held: 4, last: 140n, pending: marks })
    expect(line(c, seat({ from: 3 }), 141)).toBe('...p____')
    expect(canRefuse(c, seat({ from: 3 }), 141)).toBe(1)
    expect(canRefuse(c, seat(), 141)).toBe(2)
  })

  it('freezes the row of a family that left, whatever happens afterwards', () => {
    const left = seat({ until: 3, not_held: 1, refund: 6n * FEE })
    expect(line(course({ held: 3, pending: marks }), left, 141)).toBe('xxR<<<<<')
    expect(line(course({ held: 7 }), left, 900)).toBe('xxR<<<<<')
    expect(canRefuse(course({ held: 7, pending: marks }), left, 141)).toBe(0)
  })
})

describe('phase', () => {
  it('goes silent one second after the promised time, like the contract', () => {
    expect(phase(course(), 190)).toBe('running')
    expect(phase(course(), 191)).toBe('silent')
  })
  it('never calls a finished course silent, and a stop comes first', () => {
    expect(phase(course({ held: 8 }), 9_999)).toBe('finished')
    expect(phase(course({ held: 2, stopped: true }), 101)).toBe('stopped')
  })
})

describe('money', () => {
  it('accounts for every fee that was paid', () => {
    // Two families paid for 8 classes each. Four were marked, one is past its objection time but not settled yet.
    const c = course({ held: 4, seats: 2, last: 140n, earned: 1n * 2n * FEE, collected: 2n * FEE, pending: [{ at: 130n, seats: 2 }, { at: 140n, seats: 2 }] })
    const m = whereMoneyIs(c, 175)
    expect(m).toEqual({ unused: 8n * FEE, open: 2n * FEE, earned: 4n * FEE, collected: 2n * FEE })
    expect(m.unused + m.open + m.earned + m.collected).toBe(16n * FEE)
    expect(openMarks(c, 175)).toHaveLength(1)
  })
  it('returns every class that was not held, plus the refused ones', () => {
    expect(wouldReturn(course({ held: 3 }))).toBe(5n * FEE)
    expect(wouldReturn(course({ held: 3 }), 2)).toBe(7n * FEE)
  })
})

describe('seats', () => {
  const left = seat({ until: 2 })
  it('counts a seat as free again once its family has left', () => {
    expect(takenSeats([seat(), left, undefined, seat()]).map(({ n }) => n)).toEqual([0, 3])
    expect(freeSeat(course(), [seat(), left, undefined, seat()])).toBe(1)
    expect(freeSeat(course(), [seat(), seat()])).toBe(2)
    expect(freeSeat(course(), [seat(), seat(), seat(), seat()])).toBeUndefined()
  })
})

describe('classes another family objected to', () => {
  const c = course({ held: 4, last: 140n, pending: [{ at: 130n, seats: 2 }, { at: 140n, seats: 1 }] })
  const said = (until: number, not_held: number) => seat({ until, not_held })

  it('names the ones this family can still object to as well', () => {
    expect(objectedByOthers(c, [seat(), said(4, 1)], [], seat(), 145)).toEqual([4])
    expect(objectedByOthers(c, [seat(), said(4, 2), said(3, 1)], [], seat(), 145)).toEqual([3, 4])
  })
  it('leaves out the ones that are final by now', () => {
    expect(objectedByOthers(c, [seat(), said(4, 2)], [], seat(), 172)).toEqual([4])
    expect(objectedByOthers(c, [seat(), said(4, 2)], [], seat(), 180)).toEqual([])
  })
  it('does not count a family that only left, or one the school removed', () => {
    expect(objectedByOthers(c, [seat(), said(4, 0), said(2, 0)], [], seat(), 145)).toEqual([])
  })
  it('leaves out classes from before this family joined', () => {
    expect(objectedByOthers(c, [seat({ from: 3 }), said(4, 2)], [], seat({ from: 3 }), 145)).toEqual([4])
  })
  it('still knows it when another family has taken the seat', () => {
    const line = (id: string, what: object) => ({ id, hash: id, ...what }) as Happened
    const left = (id: string, notHeld: number) => line(id, { kind: 'left', family: 'B', seat: 1, amount: FEE, notHeld })
    const marked = (id: string, number: number) => line(id, { kind: 'marked', number, seats: 2 })
    const seats = [seat(), seat({ family: 'NEW', from: 4 })]
    // Newest first, as the network's history is kept. The family left after class 3, and class 4 came later.
    expect(objectedByOthers(c, seats, [marked('5', 4), left('4', 1), marked('3', 3), marked('2', 2)], seat(), 145)).toEqual([3])
    expect(objectedByOthers(c, seats, [marked('5', 4), left('4', 0), marked('3', 3)], seat(), 145)).toEqual([])
  })
  it('gives each class its own limit', () => {
    expect([2, 3, 4].map((number) => closesAt(c, number))).toEqual([0, 170, 180])
  })
})
