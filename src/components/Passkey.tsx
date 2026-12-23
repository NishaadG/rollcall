import { useState } from 'react'
import { passkeysWork } from '../chain/passkey'
import type { CourseState } from '../chain/read'
import { findFamily } from '../lib/people'
import { dollars } from '../lib/words'
import { Press } from './Press'
import type { Action } from './useAction'

/** Shown while a passkey's payment or refund is under way. */
export const APPROVE = 'Approve it with your passkey. Then it takes about 10 seconds'

export type Way = 'quick' | 'passkey'

const WAYS: { way: Way; name: string; means: string }[] = [
  { way: 'quick', name: 'Quick test account', means: 'Nothing to set up. It lives in this browser, so clearing the browser loses the seat and its money.' },
  { way: 'passkey', name: 'Use this device’s passkey', means: 'You approve with your fingerprint, face or device PIN. You can find your seat again even after clearing the browser.' },
]

/** How the family will hold its seat. */
export function Ways({ way, onPick }: { way: Way; onPick: (way: Way) => void }) {
  return (
    <fieldset className="ways">
      <legend>How to hold the seat</legend>
      {WAYS.map((option) => (
        <label key={option.way}>
          <input type="radio" name="way" checked={way === option.way} onChange={() => onPick(option.way)} />
          <span>{option.name}<span className="small">{option.means}</span></span>
        </label>
      ))}
    </fieldset>
  )
}

/** For a family this browser has forgotten. The passkey and the network are enough to find its account again. */
export function FindSeat({ seats, action }: { seats: CourseState['seats']; action: Action }) {
  const [asked, setAsked] = useState(false)
  const [name, setName] = useState('')
  const [found, setFound] = useState<string>()
  if (!passkeysWork() || !seats.some(Boolean)) return null
  if (!asked) return <p><button type="button" className="text" onClick={() => setAsked(true)}>I already have a seat here</button></p>

  const seatOf = (address?: string) => seats.find((seat) => seat && seat.family === address)
  const find = async () => {
    const { address } = await findFamily(name.trim())
    const seat = seatOf(address)
    // The seat's own buttons appear above, so there is nothing more to say here.
    if (seat && seat.until === undefined) setAsked(false)
    setFound(address)
  }
  const ended = seatOf(found)
  return (
    <section className="panel">
      <p className="role">Find your seat again</p>
      <p>This works for a seat you took with a passkey. A quick test account cannot be found again.</p>
      <label>
        Child’s name, kept only in this browser
        <input value={name} maxLength={24} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </label>
      <Press action={action} name="find" doing="Looking for your account" onPress={() => action.run('find', find)}>Find it with my passkey</Press>
      {found && !action.busy && !action.error && (
        <p role="status">
          {ended
            ? `Your passkey works. Your seat here has ended, and ${dollars(ended.refund)} went back to your account.`
            : 'Your passkey works, but it holds no seat in this course.'}
        </p>
      )}
      <button type="button" className="quiet" onClick={() => setAsked(false)}>Close</button>
    </section>
  )
}
