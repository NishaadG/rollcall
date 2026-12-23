import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ActionError } from '../src/chain/errors'
import { type Happened, readHistory } from '../src/chain/history'
import { type CourseState, readCourse } from '../src/chain/read'
import { type Live, useCourse, watchCourse } from '../src/lib/useCourse'

vi.mock('../src/chain/read', () => ({ readCourse: vi.fn() }))
vi.mock('../src/chain/history', async (original) => ({ ...(await original<object>()), readHistory: vi.fn() }))
const course = vi.mocked(readCourse)
const history = vi.mocked(readHistory)

/** A ledger closes every 5 seconds. */
const at = (now: number, ledger = now / 5) => ({ id: 1, now, ledger }) as CourseState
const line = (id: string) => ({ id, hash: id, kind: 'stopped' }) as Happened
const down = new ActionError('The Stellar test network did not answer.', 'unreachable')

/** Readings that are answered by hand, in any order. */
function byHand<T>() {
  const open: { answer: (value: T) => void; fail: (error: Error) => void }[] = []
  return { open, ask: () => new Promise<T>((answer, fail) => void open.push({ answer, fail })) }
}
const settled = () => vi.advanceTimersByTimeAsync(0)

let told: number
let leave: (() => void) | undefined
/** Opens a page on course 1 and counts how often it is told something. */
function open() {
  const page = watchCourse(1)
  told = 0
  leave = page.watch(() => told++)
  return page
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('document', { hidden: false })
  course.mockReset().mockResolvedValue(at(100))
  history.mockReset().mockResolvedValue([])
})
afterEach(() => {
  leave?.()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a course and its history', () => {
  it('come separately, so a history that fails does not hide the course', async () => {
    history.mockRejectedValue(down)
    const page = open()
    await settled()
    expect(page.now()).toMatchObject({ state: at(100), history: [], historyError: down.message, error: undefined, lost: false })
    history.mockResolvedValue([line('1')])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(page.now()).toMatchObject({ history: [line('1')], historyError: undefined })
  })
  it('come separately, so the course does not wait for a slow history', async () => {
    history.mockReturnValue(new Promise(() => {}))
    const page = open()
    await settled()
    expect(page.now().state).toEqual(at(100))
    await page.refresh()
  })
  it('reads all of the history once and then adds what is new, each line once', async () => {
    history.mockResolvedValueOnce([line('2'), line('1')]).mockResolvedValue([line('3'), line('2')])
    const page = open()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(history.mock.calls).toEqual([[1, 'all'], [1, 'latest'], [1, 'latest']])
    expect(page.now().history.map(({ id }) => id)).toEqual(['3', '2', '1'])
  })
  it('asks for all of it until that has worked, and again after a long sleep', async () => {
    history.mockRejectedValueOnce(down)
    open()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(history.mock.calls.map(([, reach]) => reach)).toEqual(['all', 'all', 'latest'])
    vi.setSystemTime(Date.now() + 13 * 3_600_000)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(history.mock.calls.map(([, reach]) => reach).slice(3)).toEqual(['all', 'latest'])
  })
})

describe('polling', () => {
  it('skips a turn while a reading is still under way', async () => {
    const slow = byHand<CourseState>()
    course.mockImplementation(slow.ask)
    open()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(course).toHaveBeenCalledTimes(1)
    expect(history).toHaveBeenCalledTimes(5)
    slow.open[0]!.answer(at(100))
    await vi.advanceTimersByTimeAsync(5_000)
    expect(course).toHaveBeenCalledTimes(2)
  })
  it('rests while the page is hidden', async () => {
    vi.stubGlobal('document', { hidden: true })
    open()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(course).toHaveBeenCalledTimes(1)
  })
})

describe('reading again after an action', () => {
  it('starts a new reading, even with one under way, and ends with it', async () => {
    const slow = byHand<CourseState>()
    course.mockImplementation(slow.ask)
    const page = open()
    let done = false
    void page.refresh().then(() => (done = true))
    expect(course).toHaveBeenCalledTimes(2)
    slow.open[0]!.answer(at(100))
    await settled()
    expect(done).toBe(false)
    slow.open[1]!.answer(at(105))
    await settled()
    expect(done).toBe(true)
    expect(page.now().state).toEqual(at(105))
  })
  it('does not let an older reply undo a newer one', async () => {
    const slow = byHand<CourseState>()
    course.mockImplementation(slow.ask)
    const page = open()
    void page.refresh()
    // Both can come from the same ledger, and then only the order in which they were asked tells them apart.
    const newer = at(100)
    slow.open[1]!.answer(newer)
    await settled()
    slow.open[0]!.answer(at(100))
    await settled()
    expect(page.now().state).toBe(newer)
  })
  it('does not let a failure of an older reading spoil a newer one', async () => {
    const slow = byHand<CourseState>()
    course.mockImplementation(slow.ask)
    const page = open()
    void page.refresh()
    slow.open[1]!.answer(at(105))
    await settled()
    slow.open[0]!.fail(down)
    await settled()
    expect(page.now()).toMatchObject({ error: undefined, lost: false })
  })
  it('does not go back in time when a computer of the network is behind', async () => {
    const page = open()
    await settled()
    course.mockResolvedValue(at(95))
    await page.refresh()
    expect(page.now().state).toEqual(at(100))
  })
  it('takes a newer ledger even when the clock came from a computer that is behind, and keeps its own time', async () => {
    const page = open()
    await settled()
    course.mockResolvedValue(at(95, 21))
    await page.refresh()
    expect(page.now().state).toEqual(at(100, 21))
  })
})

describe('a course that cannot be read', () => {
  it('is lost only while an older reading is on the page', async () => {
    course.mockRejectedValueOnce(down)
    const page = open()
    await settled()
    expect(page.now()).toMatchObject({ error: down.message, lost: false })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(page.now()).toMatchObject({ state: at(100), error: undefined, lost: false })
    course.mockRejectedValueOnce(down)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(page.now()).toMatchObject({ state: at(100), error: down.message, lost: true })
    await vi.advanceTimersByTimeAsync(5_000)
    expect(page.now()).toMatchObject({ state: at(100), error: undefined, lost: false })
  })
})

it('tells nobody anything after the page is gone', async () => {
  const slow = byHand<CourseState>()
  course.mockImplementation(slow.ask)
  open()
  await settled()
  const before = told
  leave!()
  slow.open[0]!.answer(at(100))
  await vi.advanceTimersByTimeAsync(20_000)
  expect(told).toBe(before)
  expect(course).toHaveBeenCalledTimes(1)
})

it('starts a page with an empty history and a way to read again', () => {
  let live: Live | undefined
  renderToStaticMarkup(createElement(() => ((live = useCourse(1)), null)))
  expect(live).toEqual({ history: [], refresh: expect.any(Function) })
})
