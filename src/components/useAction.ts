import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Stage, Tell } from '../chain/act'
import { type ActionError, explain } from '../chain/errors'

export interface Action {
  /** The name of the action under way. */
  busy?: string
  /** How far it has got. Nothing until it asks the contract, for example while an account is being opened. */
  stage?: Stage
  /** Why the last one did not work. */
  trouble?: ActionError
  /** Gives back what the action did, or nothing if it did not work or another one was under way. */
  run: <T>(name: string, doing: (tell: Tell) => Promise<T>) => Promise<T | undefined>
  /** Forgets the trouble. */
  clear: () => void
}

type Now = Pick<Action, 'busy' | 'stage' | 'trouble'>

/** The part that needs no React. It runs one action at a time, and reads the course again after each. */
export function oneAtATime(refresh: () => Promise<void>) {
  let now: Now = {}
  /** Empty once the page is gone, and then nothing is told and nothing is read. */
  const watchers = new Set<() => void>()
  const show = (change: Now) => {
    now = { ...now, ...change }
    for (const tell of watchers) tell()
  }
  let running = false

  const run: Action['run'] = async (name, doing) => {
    // The page shows that it is busy a moment later, which is too late for a second press in the same instant.
    if (running) return undefined
    running = true
    show({ busy: name, stage: undefined, trouble: undefined })
    try {
      return await doing((stage) => show({ stage }))
    } catch (error) {
      show({ trouble: explain(error) })
      return undefined
    } finally {
      if (watchers.size > 0) await refresh().catch(() => undefined)
      running = false
      show({ busy: undefined, stage: undefined })
    }
  }

  return {
    run,
    clear: () => show({ trouble: undefined }),
    now: () => now,
    watch(tell: () => void) {
      watchers.add(tell)
      return () => void watchers.delete(tell)
    },
  }
}

/** Runs one action at a time for a page, and keeps the reason if it did not work. */
export function useAction(refresh: () => Promise<void>): Action {
  const latest = useRef(refresh)
  useEffect(() => {
    latest.current = refresh
  }, [refresh])
  const [actions] = useState(() => oneAtATime(() => latest.current()))
  const now = useSyncExternalStore(actions.watch, actions.now, actions.now)
  return { ...now, run: actions.run, clear: actions.clear }
}
