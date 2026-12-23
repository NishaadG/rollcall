import { type ReactNode, useId } from 'react'
import type { Action } from './useAction'

interface Props {
  action: Action
  name: string
  children: ReactNode
  onPress: () => void
  /** Why it cannot be pressed yet. Shown instead of leaving a dead button unexplained. */
  wait?: string
  quiet?: boolean
  /** What to say while it happens, when it is more than asking and writing. */
  doing?: string
}

/** What is going on between a press and its result. */
export function doingText({ stage }: Action): string {
  if (stage === 'approving') return 'Approve it with your passkey'
  return stage === 'writing' ? 'The contract agreed. Writing it on Stellar, about 5 seconds' : 'Asking the contract'
}

/** A button that asks the contract for something and says how far it has got. */
export function Press({ action, name, children, onPress, wait, quiet, doing }: Props) {
  const mine = action.busy === name
  const why = useId()
  return (
    <span className="press">
      <button
        type="button"
        className={quiet ? 'quiet' : 'main'}
        aria-disabled={Boolean(wait) || Boolean(action.busy)}
        aria-describedby={wait ? why : undefined}
        onClick={() => !wait && !action.busy && onPress()}
      >
        {children}
      </button>
      {/* The reason often holds a countdown, which would be read out every second if it were a status. */}
      {wait && !mine && <span className="press-note" id={why}>{wait}</span>}
      <Doing>{mine && (doing ?? doingText(action))}</Doing>
    </span>
  )
}

/** Says what is happening, on screen and to a screen reader. */
export function Doing({ children }: { children?: ReactNode }) {
  return <span className="press-note" role="status">{children && <><span className="pen" aria-hidden="true" />{children}</>}</span>
}
