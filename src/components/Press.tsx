import type { ReactNode } from 'react'
import type { Action } from './useAction'

interface Props {
  action: Action
  name: string
  children: ReactNode
  onPress: () => void
  /** Why it cannot be pressed yet. Shown instead of leaving a dead button unexplained. */
  wait?: string
  quiet?: boolean
  /** What to say while it happens. */
  doing?: string
}

/** A button that sends a transaction and says so while the network confirms it. */
export function Press({ action, name, children, onPress, wait, quiet, doing = 'Writing it on the network, about 5 seconds' }: Props) {
  const mine = action.busy === name
  return (
    <span className="press">
      <button
        type="button"
        className={quiet ? 'quiet' : 'main'}
        aria-disabled={Boolean(wait) || Boolean(action.busy)}
        onClick={() => !wait && !action.busy && onPress()}
      >
        {children}
      </button>
      <span className="press-note" role="status">
        {mine ? <><span className="pen" aria-hidden="true" />{doing}</> : wait}
      </span>
    </span>
  )
}
