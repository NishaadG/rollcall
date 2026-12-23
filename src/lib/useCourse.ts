import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { explain } from '../chain/errors'
import { type Happened, newestFirst, readHistory } from '../chain/history'
import { type CourseState, readCourse } from '../chain/read'

const EVERY = 5_000
/** The newest page of history covers about 12 hours. After a longer break, such as a laptop that slept, read all of it again. */
const LONG_BREAK = 6 * 3_600_000

export interface Live {
  state?: CourseState
  history: Happened[]
  /** Why the history could not be read. The course itself may be fine. */
  historyError?: string
  /** Why the last reading of the course failed. */
  error?: string
  /** The last reading failed, so `state` is from an earlier one and may be behind. */
  lost?: boolean
  /** Reads the course again now. It is done when the course is, and the history follows. */
  refresh: () => Promise<void>
}

type Seen = Omit<Live, 'refresh'>

/** The part that needs no React. It reads a course and its history again and again, for as long as somebody watches. */
export function watchCourse(id: number) {
  let seen: Seen = { history: [] }
  /** Empty once the page is gone, so a reply that comes later is told to nobody. */
  const watchers = new Set<() => void>()
  const show = (change: Partial<Seen>) => {
    seen = { ...seen, ...change }
    for (const tell of watchers) tell()
  }

  let started = 0
  let newest = 0
  let reading = 0
  const readState = async () => {
    const turn = ++started
    reading++
    try {
      const state = await readCourse(id)
      const { ledger = 0, now = 0 } = seen.state ?? {}
      // Replies can arrive out of order, and the network's computers are not all equally far. An older one must not undo a newer one.
      if (turn < newest || state.ledger < ledger) return
      newest = turn
      // The clock is a question of its own, so it can come from a computer that is a little behind.
      show({ state: state.now < now ? { ...state, now } : state, error: undefined, lost: false })
    } catch (error) {
      if (turn > newest) show({ error: explain(error).message, lost: seen.state !== undefined })
    } finally {
      reading--
    }
  }

  /** When the history was last complete, by this computer's clock. */
  let complete = 0
  let readingHistory = 0
  const readLines = async () => {
    const at = Date.now()
    readingHistory++
    try {
      const lines = await readHistory(id, at - complete > LONG_BREAK ? 'all' : 'latest')
      complete = at
      // Readings only ever add lines, so it does not matter which one arrives first.
      show({ history: newestFirst([...seen.history, ...lines]), historyError: undefined })
    } catch (error) {
      show({ historyError: explain(error).message })
    } finally {
      readingHistory--
    }
  }

  /** For the timer. A slow network must not get a second question while it still works on the first. */
  const poll = () => {
    if (reading === 0) void readState()
    if (readingHistory === 0) void readLines()
  }
  /** For after an action. A reading already under way may have missed what the action did, so this always starts another. */
  const refresh = () => {
    void readLines()
    return readState()
  }

  let timer: ReturnType<typeof setInterval> | undefined
  const watch = (tell: () => void) => {
    watchers.add(tell)
    if (watchers.size === 1) {
      poll()
      timer = setInterval(() => !document.hidden && poll(), EVERY)
    }
    return () => {
      watchers.delete(tell)
      if (watchers.size === 0) clearInterval(timer)
    }
  }

  return { watch, refresh, now: () => seen }
}

/** Keeps a course up to date while its page is open and visible. */
export function useCourse(id: number): Live {
  const course = useMemo(() => watchCourse(id), [id])
  const seen = useSyncExternalStore(course.watch, course.now, course.now)
  return { ...seen, refresh: course.refresh }
}

/**
 * The network's clock, moved on every second between readings. It is for countdowns, and for anything that is about to
 * be too late. It can run a few seconds ahead of the newest block, so whether something is allowed yet has to be judged
 * by the time in the reading itself.
 */
export function useNow(read: number | undefined): number {
  const [now, setNow] = useState(read ?? 0)
  useEffect(() => {
    if (read === undefined) return
    const from = performance.now()
    const update = () => setNow(read + Math.floor((performance.now() - from) / 1000))
    update()
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)
  }, [read])
  return Math.max(now, read ?? 0)
}
