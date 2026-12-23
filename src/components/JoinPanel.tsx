import { type FormEvent, useEffect, useState } from 'react'
import { takeSeat } from '../chain/act'
import { passkeysWork } from '../chain/passkey'
import type { Person } from '../chain/people'
import { type CourseState, whoJoined } from '../chain/read'
import { addPasskeyFamily, addPerson } from '../lib/people'
import { freeSeat, wouldReturn } from '../lib/register'
import { useKeepFocus } from '../lib/useKeepFocus'
import { count, dollars } from '../lib/words'
import type { PanelProps } from './Actions'
import { type Way, Ways } from './Passkey'
import { Doing, doingText } from './Press'

/** Takes a free seat in a course for a new family. */
export function JoinPanel({ state: { id, course, seats }, people, action }: Omit<PanelProps, 'clock' | 'history'> & { people: Person[] }) {
  const [name, setName] = useState('')
  const [way, setWay] = useState<Way>('quick')
  const [another, setAnother] = useState(false)
  const place = useKeepFocus(another)
  const passkeys = people.filter((p) => p.passkey)
  const joined = useJoined(id, passkeys, seats)
  // Paying with a passkey is a press of its own, because some browsers only show a passkey right after one.
  const ready = way === 'passkey' && !another ? passkeys.findLast((p) => !joined.includes(p.address)) : undefined
  const opening = way === 'passkey' && !ready
  const doing =
    action.busy === 'open' ? 'Opening your account, about 25 seconds'
    : action.busy !== 'join' ? undefined
    : action.stage || ready ? doingText(action)
    : 'Opening a test account, about 10 seconds'

  const join = async (event: FormEvent) => {
    event.preventDefault()
    if (action.busy || (!ready && !name.trim())) return
    if (opening) {
      if (await action.run('open', async () => addPasskeyFamily(name.trim()))) setAnother(false)
      return
    }
    // Someone else may be joining too. If this seat goes first, the contract says so and nothing is paid.
    const free = freeSeat(course, seats)
    if (free === undefined) return
    const done = await action.run('join', async (tell) => takeSeat(ready ?? (await addPerson(name.trim(), 'family')), id, free, tell))
    if (done) setName('')
  }

  return (
    <form className="panel" onSubmit={(event) => void join(event)}>
      <p className="role" ref={place} tabIndex={-1}>Take a seat</p>
      {passkeysWork() && <Ways way={way} onPick={setWay} />}
      {!ready && (
        <label>
          Child’s name, kept only in this browser
          <input value={name} maxLength={24} autoComplete="off" required onChange={(e) => setName(e.target.value)} />
        </label>
      )}
      <p>
        {course.held > 0 && `${count(course.held, 'class has', 'classes have')} been held already, so you pay only for the rest. `}
        {ready
          ? `${ready.name}’s account is open, with play money in it. Only your passkey can spend it.`
          : opening
            ? 'Your passkey opens an account with play money in it. You pay in the next step.'
            : 'A test account with play money is made for you.'}
      </p>
      <span className="press">
        <button className="main" aria-disabled={Boolean(action.busy)}>
          {opening ? 'Make a passkey' : `Pay ${dollars(wouldReturn(course))} for ${count(course.terms.classes - course.held, 'class', 'classes')}`}
        </button>
        <Doing>{doing}</Doing>
      </span>
      {ready && <button type="button" className="text" onClick={() => setAnother(true)}>Not for {ready.name}? Make another passkey</button>}
    </form>
  )
}

/** The accounts that have had their one seat in this course. Another family can have that seat by now, so this asks the contract. */
function useJoined(course: number, people: Person[], seats: CourseState['seats']): string[] {
  const [joined, setJoined] = useState<string[]>([])
  const accounts = people.map((p) => p.address).join()
  const families = seats.map((seat) => seat?.family).join()
  useEffect(() => {
    if (!accounts) return
    let here = true
    // Without an answer, the contract still says no to a second seat before anything is paid.
    whoJoined(course, accounts.split(',')).then((found) => here && setJoined(found), () => undefined)
    return () => { here = false }
  }, [course, accounts, families])
  return [...joined, ...families.split(',')]
}
