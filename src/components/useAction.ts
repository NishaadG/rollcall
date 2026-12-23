import { useCallback, useState } from 'react'

export interface Action {
  /** The name of the action under way. */
  busy?: string
  error?: string
  run: (name: string, doing: () => Promise<unknown>) => Promise<void>
}

/** Runs one action at a time, reads the course again, and keeps the reason if it was refused. */
export function useAction(refresh: () => Promise<void>): Action {
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()

  const run = useCallback(
    async (name: string, doing: () => Promise<unknown>) => {
      setBusy(name)
      setError(undefined)
      try {
        await doing()
      } catch (e) {
        setError((e as Error).message)
      }
      await refresh()
      setBusy(undefined)
    },
    [refresh],
  )
  return { busy, error, run }
}
