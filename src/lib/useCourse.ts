import { useCallback, useEffect, useRef, useState } from 'react'
import { type Happened, readHistory } from '../chain/history'
import { type CourseState, readCourse } from '../chain/read'

const EVERY = 5_000

export interface Live {
  state?: CourseState
  history: Happened[]
  error?: string
  /** Reads the course again now. */
  refresh: () => Promise<void>
}

/** Keeps a course up to date while its page is open and visible. */
export function useCourse(id: number): Live {
  const [state, setState] = useState<CourseState>()
  const [history, setHistory] = useState<Happened[]>([])
  const [error, setError] = useState<string>()
  const newest = useRef(0)

  const refresh = useCallback(async () => {
    try {
      const [next, lines] = await Promise.all([readCourse(id), readHistory(id)])
      // Replies can arrive out of order. An older one must not undo a newer one.
      if (next.now < newest.current) return
      newest.current = next.now
      setState(next)
      setHistory(lines)
      setError(undefined)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [id])

  useEffect(() => {
    newest.current = 0
    void refresh()
    const timer = setInterval(() => {
      if (!document.hidden) void refresh()
    }, EVERY)
    return () => clearInterval(timer)
  }, [refresh])

  return { state: state?.id === id ? state : undefined, history, error, refresh }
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
