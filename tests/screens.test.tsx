import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ActionError } from '../src/chain/errors'
import type { Happened } from '../src/chain/history'
import type { Person } from '../src/chain/people'
import type { Course, CourseState, Seat } from '../src/chain/read'

// There is no browser here. The account list only needs somewhere to listen for changes.
vi.hoisted(() => vi.stubGlobal('addEventListener', () => {}))
const { Actions } = await import('../src/components/Actions')
const { History } = await import('../src/components/History')
const { StoryCard } = await import('../src/components/StoryCard')
const { Trouble } = await import('../src/components/Trouble')

const FEE = 200_000_000n
const person = (name: string, role: Person['role'] = 'family') => ({ name, role, address: name, secret: '' }) as Person
const people = { school: person('SCHOOL', 'school'), you: person('YOU'), ben: person('BEN'), stranger: person('X', 'visitor') }
const story = { course: 1, school: 'SCHOOL', you: 'YOU', ben: 'BEN', stranger: 'X' }
const idle = { run: async () => undefined, clear: () => {} }

const seat = (family: string, change: Partial<Seat> = {}): Seat => ({ family, from: 0, until: undefined, not_held: 0, refund: 0n, ...change })
const state = (change: Partial<Course>, seats: (Seat | undefined)[], now: number): CourseState => ({
  id: 1, now, seats,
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
  const show = (at: CourseState, change = {}) =>
    renderToStaticMarkup(<StoryCard story={{ ...story, ...change }} cast={people} state={at} clock={at.now} action={idle} />)

  it.each<[string, CourseState, string[]]>([
    ['paying', state({}, [undefined, seat('BEN'), seat('CLEO')], 105), ['Pay $160']],
    ['a second class too soon', state({ held: 1, last: 110n, pending: [mark(110n)] }, all, 115), ['Mark class 2 anyway (not yet)']],
    ['Ben objecting', state(twoMarked, all, 135), ['It did not happen. Take $140 back']],
    ['objecting too', state(disputed, [seat('YOU'), left, seat('CLEO')], 140), ['Say so too. Take $140 back', 'Say nothing and keep the seat']],
    ['the school gone', state({ ...disputed, pending: [], earned: 5n * FEE }, [seat('YOU'), left, seat('CLEO')], 251), ['Send $240 home']],
    ['the school collecting', state({ ...disputed, pending: [], earned: 5n * FEE }, [seat('YOU', { until: 2, refund: 6n * FEE }), left], 260), ['Collect $100']],
  ])('%s', (_, at, expected) => expect(buttons(show(at))).toEqual(expected))

  it('tells a family that said nothing what it paid for', () => {
    const at = state({ held: 2, last: 130n, disputed: 1, collected: 5n * FEE }, [seat('YOU', { until: 2, refund: 6n * FEE }), left], 300)
    expect(text(show(at))).toContain('You paid $160 and got $120 back')
    expect(text(show(at))).toContain('your own $20 for it went to the school')
  })
  it('does not say that to a family that objected', () => {
    const at = state({ held: 2, last: 130n, disputed: 2, collected: 4n * FEE }, [seat('YOU', { until: 2, not_held: 1, refund: 7n * FEE }), left], 300)
    expect(text(show(at))).toContain('You paid $160 and got $140 back')
    expect(text(show(at))).not.toContain('went to the school')
  })
  it('explains a course that ran out, and never offers an empty refund', () => {
    const at = state({}, [undefined, seat('BEN'), seat('CLEO')], 230)
    expect(text(show(at))).toContain('This course ran out while you were reading')
    expect(buttons(show(at))).toEqual(['Run it again'])
  })
})

describe('every button', () => {
  const show = (at: CourseState, who: Person[], clock = at.now) =>
    renderToStaticMarkup(<Actions state={at} clock={clock} people={who} action={idle} />)

  it('tells a family that another one has objected, and how long it has', () => {
    const at = state(disputed, [seat('YOU'), left], 140)
    expect(text(show(at, [people.you]))).toContain('Another family says class 2 did not happen. You have 1 minute 20 seconds to say so too.')
    expect(text(show(at, [people.you], 221))).not.toContain('Another family says')
  })
  it('lets the school act only when the contract would', () => {
    const early = show(state({ held: 1, last: 110n, pending: [mark(110n)] }, all, 115), [people.school])
    expect(buttons(early)).toContain('Mark class 2 as held (not yet)')
    expect(buttons(early)).toContain('Collect $0 (not yet)')
  })
  it('says that the latest classes of a finished course can still be objected to', () => {
    const at = state({ held: 8, last: 300n, pending: [mark(300n)] }, all, 310)
    expect(text(show(at, []))).toContain('Families can object to the latest classes for 1 minute 20 seconds more')
    expect(text(show(at, []))).not.toContain('nobody is owed anything')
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
})

describe('the record', () => {
  const at = { id: '1', hash: 'abc', at: 0 }
  const show = (line: Happened) =>
    text(renderToStaticMarkup(<History lines={[line]} saved={[]} nameOf={(who) => (who === 'BEN' ? 'Ben' : undefined)} />))
  it.each<[string, Happened]>([
    ['The school ended the seat in row 2', { ...at, kind: 'removed', seat: 1 }],
    ['Ben: said 1 class did not happen, and got $140 back', { ...at, kind: 'left', family: 'BEN', seat: 1, amount: 7n * FEE, notHeld: 1 }],
    ['Ben: $140 could not be paid out, so it waits in the contract for them', { ...at, kind: 'owed', family: 'BEN', amount: 7n * FEE }],
    ['Ben: got the $140 that was waiting', { ...at, kind: 'claimed', family: 'BEN', amount: 7n * FEE }],
  ])('says “%s”', (says, line) => expect(show(line)).toContain(says))
})
