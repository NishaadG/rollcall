import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Course, Seat } from '../src/chain/read'
import { chapter, DEMO, HEAD_START, loadStory, mySeat, savedStory, saveStory, stepOf, type Story, updateStory } from '../src/lib/story'
import { problems } from '../src/lib/terms'

const FEE = 200_000_000n
const story: Story = { course: 1, school: 'S', you: 'YOU', ben: 'BEN', stranger: 'X' }
const seat = (family: string, change: Partial<Seat> = {}): Seat => ({ family, from: 0, until: undefined, not_held: 0, refund: 0n, ...change })
const course = (change: Partial<Course> = {}): Course => ({
  terms: { school: 'C', name: 'Piano', token: 'T', fee: FEE, classes: 8, seats: 4, starts: 100n, gap: 10n, objection: 90n, silence: 120n },
  held: 0, last: 100n, seats: 3, pending: [], earned: 0n, collected: 0n, disputed: 0, removed: 0, stopped: false, ...change,
})
const step = (c: Course, seats: (Seat | undefined)[], now: number, clock = now, as = story) => stepOf(as, { course: c, seats, now }, [], clock)
const [you, ben, cleo] = [seat('YOU'), seat('BEN'), seat('CLEO')]
const all = [you, ben, cleo]
const mark = (at: bigint, seats = 3) => ({ at, seats })
const objected = seat('BEN', { until: 2, not_held: 1, refund: 7n * FEE })
/** Two classes marked at 110 and 130, and Ben's family has said the second did not happen. */
const disputed = course({ held: 2, last: 130n, seats: 2, disputed: 1, pending: [mark(110n), mark(130n, 2)] })

describe('the guided story', () => {
  it('goes from paying to the end in order', () => {
    const home = seat('YOU', { until: 2, refund: 6n * FEE })
    const over = { pending: [], seats: 0 }
    const steps = [
      step(course({ seats: 2 }), [undefined, ben, cleo], 105),
      step(course(), all, 110),
      step(course({ held: 1, last: 110n, pending: [mark(110n)] }), all, 121),
      step(course({ held: 2, last: 130n, pending: [mark(110n), mark(130n)] }), all, 135),
      step(disputed, [you, objected, cleo], 145),
      step(disputed, [you, objected, cleo], 146, 146, { ...story, kept: true }),
      step({ ...disputed, pending: [], earned: 5n * FEE }, [you, objected, cleo], 251),
      step({ ...disputed, ...over, earned: 5n * FEE }, [home, objected, home], 255),
      step({ ...disputed, ...over, collected: 5n * FEE }, [home, objected, home], 260),
    ]
    expect(steps).toEqual(['pay', 'mark', 'fake', 'object', 'choose', 'wait', 'home', 'collect', 'end'])
    expect(steps.map(chapter)).toEqual([0, 1, 1, 2, 2, 3, 4, 4, 5])
  })

  it('lets the reader object too, only while there is time and only once', () => {
    const seats = [you, objected, cleo]
    expect(step(disputed, seats, 219)).toBe('choose')
    expect(step(disputed, seats, 219, 220)).toBe('wait')
    expect(step({ ...disputed, seats: 1, disputed: 2 }, [seat('YOU', { until: 2, not_held: 1 }), objected, cleo], 150)).toBe('wait')
  })

  it('asks for another class when the time to object ran out', () => {
    const c = course({ held: 2, last: 120n, pending: [mark(120n)] })
    expect(step(c, all, 209)).toBe('object')
    // The running clock has passed the limit although the newest block has not. Objecting now would arrive too late.
    expect(step(c, all, 209, 211)).toBe('late')
  })

  it('never offers to send money home before the network agrees that the course is over', () => {
    expect(step(disputed, [you, objected, cleo], 250, 255)).toBe('wait')
    expect(step(disputed, [you, objected, cleo], 251, 255)).toBe('home')
  })

  it('says that the course ran out when the reader took a long break', () => {
    expect(step(course({ seats: 2 }), [undefined, ben, cleo], 221)).toBe('ranout')
    expect(step(course(), all, 221)).toBe('ranout')
    expect(step(course({ held: 1, last: 110n }), all, 231)).toBe('ranout')
    expect(step(course({ seats: 0 }), [undefined, seat('BEN', { until: 0 }), seat('CLEO', { until: 0 })], 230)).toBe('ranout')
  })

  it('has no empty refund to offer after a finished course', () => {
    const c = course({ held: 8, last: 300n, seats: 2, disputed: 1, pending: [mark(300n, 2)] })
    expect(step(c, [you, objected, cleo], 310)).toBe('collect')
    expect(step({ ...c, pending: [], collected: 9n * FEE }, [you, objected, cleo], 400)).toBe('end')
  })

  it('finds the families by account, because a stranger may have taken a seat', () => {
    expect(step(course(), [seat('SOMEONE'), ben, cleo], 105)).toBe('pay')
    expect(step(course({ held: 2, last: 130n, seats: 4, disputed: 1 }), [you, seat('SOMEONE', { from: 2 }), cleo], 140, 140, { ...story, kept: true })).toBe('wait')
  })

  it('goes on when a stranger has taken the seat that the reader left', () => {
    const after = { ...story, left: { from: 0, until: 2, not_held: 1, refund: String(7n * FEE) } }
    const seats = [seat('SOMEONE', { from: 2 }), objected, cleo]
    const c = { ...disputed, disputed: 2 }
    expect(step(c, seats, 145, 145, after)).toBe('wait')
    expect(step({ ...c, pending: [], earned: 4n * FEE }, seats, 251, 251, after)).toBe('home')
    expect(mySeat(after, seats)).toEqual({ family: 'YOU', from: 0, until: 2, not_held: 1, refund: 7n * FEE })
  })

  it('does not ask the reader to object when Ben only left', () => {
    const c = course({ held: 1, last: 110n, seats: 2, pending: [mark(110n, 2)] })
    expect(step(c, [you, seat('BEN', { until: 1 }), cleo], 120)).toBe('wait')
  })

  it('uses times the contract accepts', () => {
    expect(problems({ ...DEMO, name: 'Piano', starts: 1_000 + HEAD_START }, 1_000)).toEqual([])
  })
})

describe('the saved story', () => {
  afterEach(() => vi.unstubAllGlobals())
  const storage = (saved: string | null) => vi.stubGlobal('localStorage', { getItem: () => saved, setItem: () => {} })

  it('comes back only for its own course', () => {
    storage(JSON.stringify(story))
    expect(loadStory(1)).toEqual(story)
    expect(loadStory(2)).toBeUndefined()
  })
  it('survives a browser that will not store anything', () => {
    const blocked = () => { throw new Error('blocked') }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    saveStory({ ...story, course: 7 })
    expect(loadStory(7)?.you).toBe('YOU')
  })
  it('remembers how the seat ended', () => {
    const left = { from: 0, until: 2, not_held: 1, refund: '70' }
    storage(JSON.stringify({ ...story, left }))
    expect(loadStory(1)?.left).toEqual(left)
  })
  it('does not put an old story in the place of a newer one', () => {
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ ...story, course: 8 }), setItem })
    updateStory({ ...story, course: 7, kept: true })
    expect(setItem).not.toHaveBeenCalled()
    updateStory({ ...story, course: 8, kept: true })
    expect(setItem).toHaveBeenCalledOnce()
  })
  const whole = '"school":"S","you":"Y","ben":"B","stranger":"X"'
  it.each([
    '{', '3', '[]', '{"course":1}', `{"course":"1",${whole}}`,
    `{"course":1,${whole},"left":{"from":0,"until":2,"not_held":1,"refund":"x"}}`, `{"course":1,${whole},"left":null}`,
  ])('ignores damaged storage: %s', (saved) => {
    storage(saved)
    expect(savedStory()?.course).not.toBe(1)
  })
})
