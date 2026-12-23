import { useState } from 'react'
import { passkeysWork } from '../chain/passkey'
import { type CourseState, whoJoined } from '../chain/read'
import { findFamily } from '../lib/people'
import { phase } from '../lib/register'
import { useKeepFocus } from '../lib/useKeepFocus'
import { dollars } from '../lib/words'
import { Press } from './Press'
import type { Action } from './useAction'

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
export function FindSeat({ state: { id, course, seats, now }, action }: { state: CourseState; action: Action }) {
  const [asked, setAsked] = useState(false)
  const [name, setName] = useState('')
  /** An account that has no seat here now, and whether it had one. */
  const [found, setFound] = useState<{ address: string; joined: boolean }>()
  const place = useKeepFocus(asked)
  if (!passkeysWork()) return null
  if (!asked) return <p><button type="button" className="text" ref={place} onClick={() => setAsked(true)}>I have used a passkey here before</button></p>

  const seatOf = (address?: string) => seats.find((seat) => seat && seat.family === address)
  const find = async () => {
    const family = await findFamily(name.trim())
    const { address } = family
    // The seat's own buttons appear above, so there is nothing more to say here.
    const taken = seatOf(address)
    const sitting = taken !== undefined && taken.until === undefined
    setFound(sitting ? undefined : { address, joined: (await whoJoined(id, [address])).length > 0 })
    if (sitting) setAsked(false)
    return family
  }
  const seat = seatOf(found?.address)
  const says =
    seat?.until !== undefined ? `Your seat here has ended, and ${dollars(seat.refund)} went back to your account.`
    : found?.joined ? 'Your seat here has ended, and another family has it now.'
    : `It holds no seat in this course.${phase(course, now) === 'running' && course.seats < course.terms.seats ? ' To take one, choose the passkey above.' : ''}`
  return (
    <section className="panel" ref={place} tabIndex={-1} aria-label="Find your account again">
      <p className="role">Find your account again</p>
      <p>This finds the account you made with a passkey, and its seat here if it has one. A quick test account cannot be found again.</p>
      <label>
        Child’s name, kept only in this browser
        <input value={name} maxLength={24} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </label>
      <Press action={action} name="find" doing="Looking for your account" onPress={() => action.run('find', find)}>Find it with my passkey</Press>
      {found && !action.busy && !action.trouble && <p role="status">Your passkey works. {says}</p>}
      <button type="button" className="quiet" onClick={() => setAsked(false)}>Close</button>
    </section>
  )
}
