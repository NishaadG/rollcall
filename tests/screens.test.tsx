import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ActionError } from '../src/chain/errors'
import type { Happened } from '../src/chain/history'
import type { Person } from '../src/chain/people'
import type { Course, CourseState, Seat } from '../src/chain/read'

// There is no browser here. The account list only needs somewhere to listen for changes, and a passkey something to exist.
vi.hoisted(() => vi.stubGlobal('addEventListener', () => {}))
vi.mock('../src/chain/passkey', async (original) => ({ ...(await original<object>()), passkeysWork: () => true }))
const { Actions } = await import('../src/components/Actions')
const { History } = await import('../src/components/History')
const { Register } = await import('../src/components/Register')
const { StoryCard } = await import('../src/components/StoryCard')
const { Trouble } = await import('../src/components/Trouble')

const FEE = 200_000_000n
const person = (name: string, role: Person['role'] = 'family') => ({ name, role, address: name, secret: '' }) as Person
const people = { school: person('SCHOOL', 'school'), you: person('YOU'), ben: person('BEN'), stranger: person('X', 'visitor') }
const story = { course: 1, school: 'SCHOOL', you: 'YOU', ben: 'BEN', stranger: 'X' }
const idle = { run: async () => undefined, clear: () => {} }

const seat = (family: string, change: Partial<Seat> = {}): Seat => ({ family, from: 0, until: undefined, not_held: 0, refund: 0n, ...change })
const state = (change: Partial<Course>, seats: (Seat | undefined)[], now: number): CourseState => ({
  id: 1, now, ledger: 1, seats,
  course: {
    terms: { school: 'SCHOOL', name: 'Piano', token: 'T', fee: FEE, classes: 8, seats: 4, starts: 100n, gap: 10n, objection: 90n, silence: 120n },
    held: 0, last: 100n, seats: seats.filter((s) => s && s.until === undefined).length, pending: [], earned: 0n, collected: 0n, disputed: 0, removed: 0, stopped: false, ...change,
  },
})
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const buttons = (html: string) =>
  [...html.matchAll(/<button[^>]*?(aria-disabled="true")?[^>]*>(.*?)<\/button>/g)].map(([whole, , says]) => `${text(says!).trim()}${whole.includes('aria-disabled="true"') ? ' (not yet)' : ''}`)

const all = [seat('YOU'), seat('BEN'), seat('CLEO')]
const left = seat('BEN', { until: 2, not_held: 1, refund: 7n * FEE })
const mark = (at: bigint, seats = 3) => ({ at, seats })
const twoMarked = { held: 2, last: 130n, pending: [mark(110n), mark(130n)] }
const disputed = { ...twoMarked, pending: [mark(110n), mark(130n, 2)], disputed: 1 }

describe('what the story shows', () => {
  const show = (at: CourseState, change = {}, history: Happened[] = []) =>
    renderToStaticMarkup(<StoryCard story={{ ...story, ...change }} cast={people} state={at} history={history} clock={at.now} action={idle} />)

  it.each<[string, CourseState, string[]]>([
    ['paying', state({}, [undefined, seat('BEN'), seat('CLEO')], 105), ['Pay $160']],
    ['a second class too soon', state({ held: 1, last: 110n, pending: [mark(110n)] }, all, 115), ['Mark class 2 anyway (not yet)']],
    ['Ben objecting', state(twoMarked, all, 135), ['It did not happen. Take $140 back']],
    ['objecting too', state(disputed, [seat('YOU'), left, seat('CLEO')], 140), ['Say so too. Take $140 back', 'Say nothing and keep the seat']],
    ['the school gone', state({ ...disputed, pending: [], earned: 5n * FEE }, [seat('YOU'), left, seat('CLEO')], 251), ['Send $240 home']],
    ['the school collecting', state({ ...disputed, pending: [], earned: 5n * FEE }, [seat('YOU', { until: 2, refund: 6n * FEE }), left], 260), ['Collect $100']],
  ])('%s', (_, at, expected) => expect(buttons(show(at))).toEqual(expected))

  it('does not say that a class is finished before it can start', () => {
    const before = show(state({}, all, 95))
    expect(text(before)).toContain('The first class is about to start')
    expect(buttons(before)).toEqual(['Mark class 1 as held (not yet)'])
    expect(text(show(state({}, all, 100)))).toContain('The first class has just finished')
  })
  it('tells a family that said nothing what it paid for', () => {
    const at = state({ held: 2, last: 130n, disputed: 1, collected: 5n * FEE }, [seat('YOU', { until: 2, refund: 6n * FEE }), left], 300)
    expect(text(show(at))).toContain('You paid $160 and got $120 back')
    expect(text(show(at))).toContain('Look at class 2, though. It never happened, and you did not object to it in time, so your own $20 went to the school.')
  })
  it('does not say that to a family that objected', () => {
    const at = state({ held: 2, last: 130n, disputed: 2, collected: 4n * FEE }, [seat('YOU', { until: 2, not_held: 1, refund: 7n * FEE }), left], 300)
    expect(text(show(at))).toContain('You paid $160 and got $140 back')
    expect(text(show(at))).toContain('You paid only for the class that happened.')
    expect(text(show(at))).not.toContain('went to the school')
  })
  it('names every false class it paid for, even after objecting to a later one', () => {
    const mine = (until: number, not_held: number) => seat('YOU', { until, not_held, refund: BigInt(8 - until + not_held) * FEE })
    const end = (you: Seat, held: number) => text(show(state({ held, last: 230n, disputed: 2, collected: 7n * FEE }, [you, left], 500)))
    // The time to object to class 2 ran out, so the school marked class 3, and that one was refused in time.
    expect(end(mine(3, 1), 3)).toContain('You paid $160 and got $120 back')
    expect(end(mine(3, 1), 3)).toContain('Look at class 2, though.')
    expect(end(mine(3, 0), 3)).toContain('Look at classes 2 and 3, though. They never happened, and you did not object to them in time, so your own $40 went')
    expect(end(mine(1, 1), 1)).toContain('None of your money went to the school.')
  })
  it('names the class that was refused, not the latest one', () => {
    const three = { held: 3, last: 145n, disputed: 1, pending: [mark(110n), mark(130n, 2), mark(145n, 2)] }
    const at = state(three, [seat('YOU'), left, seat('CLEO')], 150)
    expect(text(show(at))).toContain('Ben’s family says class 2 did not happen')
    // Class 2 was marked at 130 and closes at 220. Class 3 closes later, and would have been the wrong limit.
    expect(text(show(at))).toContain('You have 1 minute 10 seconds to say so too.')
    expect(buttons(show(at))[0]).toBe('Say so too. Take $140 back')
    const line = (id: string, what: object) => ({ id, hash: id, ...what }) as Happened
    const history = [line('3', { kind: 'marked', number: 3, seats: 2 }), line('2', { kind: 'left', family: 'CLEO', seat: 2, amount: FEE, notHeld: 1 }), line('1', { kind: 'marked', number: 2, seats: 3 })]
    expect(text(show(state(three, [seat('YOU'), seat('BEN'), seat('NEW', { from: 3 })], 150), {}, history))).toContain('Another family says class 2 did not happen')
  })
  it('shows the reader’s own result after a stranger took the seat', () => {
    const at = state({ held: 2, last: 130n, disputed: 2, collected: 4n * FEE }, [seat('NEW', { from: 2, until: 2, refund: 6n * FEE }), left], 300)
    const kept = { left: { from: 0, until: 2, not_held: 1, refund: String(7n * FEE) } }
    expect(text(show(at, kept))).toContain('You paid $160 and got $140 back')
  })
  it('explains a course that ran out, and never offers an empty refund', () => {
    const at = state({}, [undefined, seat('BEN'), seat('CLEO')], 230)
    expect(text(show(at))).toContain('This course ran out while you were reading')
    expect(buttons(show(at))).toEqual(['Run it again'])
  })
})

describe('every button', () => {
  const show = (at: CourseState, who: Person[], clock = at.now, history: Happened[] = []) =>
    renderToStaticMarkup(<Actions state={at} history={history} clock={clock} people={who} action={idle} />)

  it('tells a family that another one has objected, and how long it has', () => {
    const at = state(disputed, [seat('YOU'), left], 140)
    expect(text(show(at, [people.you]))).toContain('Another family says class 2 did not happen. You have 1 minute 20 seconds to say so too.')
    expect(text(show(at, [people.you], 221))).not.toContain('Another family says')
  })
  it('goes by the limit of the class that was refused, not of the latest one', () => {
    const later = { held: 3, last: 200n, disputed: 1, pending: [mark(130n, 2), mark(200n, 2)] }
    expect(text(show(state(later, [seat('YOU'), left], 210), [people.you]))).toContain('says class 2 did not happen. You have 10 seconds to say so too.')
    const both = state({ ...later, disputed: 2 }, [seat('YOU'), seat('BEN', { until: 3, not_held: 2 })], 210)
    expect(text(show(both, [people.you]))).toContain('says classes 2 and 3 did not happen. You have 10 seconds to say so too about class 2.')
  })
  it('keeps the warning when somebody else has taken the seat of the family that objected', () => {
    const line = (id: string, what: object) => ({ id, hash: id, ...what }) as Happened
    const history = [line('2', { kind: 'left', family: 'BEN', seat: 1, amount: FEE, notHeld: 1 }), line('1', { kind: 'marked', number: 2, seats: 2 })]
    expect(text(show(state(disputed, [seat('YOU'), seat('NEW', { from: 2 })], 140), [people.you], 140, history))).toContain('Another family says class 2')
  })
  it('does not offer to leave for nothing', () => {
    const at = state({ held: 8, last: 300n, pending: [mark(300n)] }, [seat('YOU')], 380)
    expect(buttons(show(at, [people.you]))).toContain('Leave, or say a class did not happen')
    expect(text(show(at, [people.you], 390))).toContain('Every class was marked, and the time to object to them has passed.')
    expect(buttons(show(at, [people.you], 390))).not.toContain('Leave, or say a class did not happen')
  })
  it('does not offer a second seat to a passkey that has one here', () => {
    const ada = { ...person('ADA'), passkey: { id: 'ab', key: '04' } }
    expect(buttons(show(state({}, [seat('ADA')], 105), [ada]))).not.toContain('Not for ADA? Make another passkey')
  })
  it('lets someone look for a passkey account, even before anyone has a seat', () => {
    expect(buttons(show(state({}, [], 105), []))).toContain('I have used a passkey here before')
  })
  it('lets the school act only when the contract would', () => {
    const early = show(state({ held: 1, last: 110n, pending: [mark(110n)] }, all, 115), [people.school])
    expect(buttons(early)).toContain('Mark class 2 as held (not yet)')
    expect(buttons(early)).toContain('Collect $0 (not yet)')
    const ready = show(state({ held: 1, last: 110n, pending: [mark(110n)] }, all, 120), [people.school])
    expect(buttons(ready)).toContain('Mark class 2 as held')
    const earned = show(state({ held: 1, last: 110n, pending: [mark(110n)] }, all, 200), [people.school])
    expect(buttons(earned)).toContain('Collect $60')
    expect(buttons(show(state({}, [], 105), [people.school]))).toContain('Mark class 1 as held (not yet)')
    expect(buttons(show(state({ held: 1, last: 110n, earned: 3n * FEE }, all, 231), [people.school])).filter((b) => b.startsWith('Mark'))).toEqual([])
  })
  it('does not say that all is paid while the school has not collected', () => {
    const at = state({ held: 2, last: 130n, earned: 5n * FEE }, [seat('BEN', { until: 2, refund: 6n * FEE })], 300)
    expect(text(show(at, []))).toContain('no family has money left in it. The school has not collected $100 yet.')
    expect(text(show(state({ held: 2, last: 130n, collected: 5n * FEE }, [], 300), []))).not.toContain('not collected')
  })
  it('says that the latest classes of a finished course can still be objected to', () => {
    const at = state({ held: 8, last: 300n, pending: [mark(300n)] }, all, 310)
    expect(text(show(at, []))).toContain('Families can object to the latest classes for 1 minute 20 seconds more')
    expect(text(show(at, []))).not.toContain('no family has money left')
  })
  it('offers to send money home only once the course is over', () => {
    const quiet = { held: 1, last: 110n, earned: 3n * FEE }
    expect(buttons(show(state(quiet, all, 230), []))).not.toContain('Send $420 home to 3 families')
    expect(buttons(show(state(quiet, all, 231), []))).toContain('Send $420 home to 3 families')
  })
})

describe('trouble', () => {
  const show = (trouble: ActionError) => renderToStaticMarkup(<Trouble trouble={trouble} />)
  it('shows the contract’s own rule for a refusal', () => {
    const html = show(new ActionError('Still running.', 'refused', 'StillRunning', 110))
    expect(text(html)).toContain('The contract said no. Still running. Its answer was StillRunning, error 110.')
    expect(html).toMatch(/href="[^"]+lib\.rs#L\d+"/)
  })
  it('links the transaction when there is one, and only then', () => {
    const early = show(new ActionError('No.', 'refused', 'StillRunning', 110))
    const late = show(new ActionError('No.', 'refused', 'StillRunning', 110, 'abc'))
    expect(text(early)).toContain('before anything was sent')
    expect(early).not.toContain('/tx/')
    expect(text(late)).not.toContain('before anything was sent')
    expect(late).toContain('/tx/abc')
    expect(show(new ActionError('We could not see it.', 'unknown', undefined, undefined, 'def'))).toContain('/tx/def')
  })
  it('does not blame the contract for anything else', () => {
    const html = show(new ActionError('No answer.', 'unreachable'))
    expect(text(html)).toContain('It was not sent. No answer.')
    expect(text(html)).not.toContain('contract')
  })
  it('links the transaction that collided with another one, and does not blame the contract', () => {
    const html = show(new ActionError('Someone else acted a moment before you.', 'other', undefined, undefined, 'abc'))
    expect(text(html)).toContain('That did not work. Someone else acted')
    expect(html).toContain('/tx/abc')
  })
})

describe('the record', () => {
  const at = { id: '1', hash: 'abc' }
  const record = (lines: Happened[], saved: { what: string; hash: string }[] = []) =>
    text(renderToStaticMarkup(<History lines={lines} saved={saved} nameOf={(who) => (who === 'BEN' ? 'Ben' : undefined)} />))
  const show = (line: Happened) => record([line])
  it.each<[string, Happened]>([
    ['The school ended a seat', { ...at, kind: 'removed', seat: 1 }],
    ['Ben: said 1 class did not happen, and got $140 back', { ...at, kind: 'left', family: 'BEN', seat: 1, amount: 7n * FEE, notHeld: 1 }],
    ['Ben: $140 could not be paid out, so it waits in the contract for them', { ...at, kind: 'owed', family: 'BEN', amount: 7n * FEE }],
    ['Ben: got the $140 that was waiting', { ...at, kind: 'claimed', family: 'BEN', amount: 7n * FEE }],
  ])('says “%s”', (says, line) => expect(show(line)).toContain(says))
  const opened: Happened = { ...at, id: '0', hash: 'first', kind: 'opened' }
  const removed: Happened = { ...at, id: '2', kind: 'removed', seat: 1 }
  const paid: Happened = { ...at, id: '3', kind: 'left', family: 'BEN', seat: 1, amount: 7n * FEE, notHeld: 0 }
  it('names the family whose seat the school ended', () => {
    expect(record([paid, removed, opened])).toContain('The school ended the seat of Ben')
    expect(record([{ ...paid, kind: 'owed' } as Happened, removed])).toContain('The school ended the seat of Ben')
  })
  it('says so when the network has dropped the oldest steps', () => {
    expect(record([paid])).toContain('The oldest steps are not here.')
    expect(record([paid, opened])).not.toContain('The oldest steps are not here.')
  })
  it('fills what was dropped with what was saved, each step once', () => {
    const says = record([paid], [{ what: 'The school opens a course', hash: 'first' }, { what: 'Ben leaves', hash: 'abc' }])
    expect(says).toMatch(/Ben: got \$140 back.*The school opens a course/)
    expect(says).not.toContain('Ben leaves')
    expect(says).not.toContain('The oldest steps are not here.')
  })
})

it('does not say that a class was never held only because one family did not pay for it', () => {
  const at = state({ held: 3, last: 130n }, [seat('YOU', { until: 2, refund: 6n * FEE }), seat('CLEO')], 300)
  const html = renderToStaticMarkup(<Register course={at.course} seats={at.seats} now={140} nameOf={(who) => who} caption="R" />)
  expect(text(html)).toContain('Not paid for. The fee went back.')
  expect(text(html)).not.toMatch(/never held/i)
})
