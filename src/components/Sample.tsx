import { useEffect, useState } from 'react'
import type { Course, Seat } from '../chain/read'
import { dollars, parseDollars } from '../lib/words'
import { Register } from './Register'

const FEE = parseDollars('20')!
const NAMES: Record<string, string> = { a: 'Your child', b: 'Ben', c: 'Cleo' }

const course = (held: number, change: Partial<Course> = {}): Course => ({
  terms: { school: '', name: 'Piano for beginners', token: '', fee: FEE, classes: 8, seats: 3, starts: 0n, gap: 1n, objection: 10n, silence: 99n },
  held, last: 0n, seats: 3, pending: [], earned: 0n, collected: 0n, disputed: 0, removed: 0, stopped: false, ...change,
})
const family = (key: string, change: Partial<Seat> = {}): Seat => ({ family: key, from: 0, until: undefined, not_held: 0, refund: 0n, ...change })
const all = ['a', 'b', 'c']
const pencil = (seats: number) => ({ pending: [{ at: 0n, seats }] })

/** A drawn example, not a live course. Each frame is what the register would show at that moment. */
const FRAMES: { says: string; course: Course; seats: Seat[] }[] = [
  { says: `Three families pay ${dollars(FEE * 8n)} each. The school has nothing yet.`, course: course(0), seats: all.map((k) => family(k)) },
  { says: 'A class is held. The school marks it in pencil.', course: course(1, pencil(3)), seats: all.map((k) => family(k)) },
  { says: 'Nobody objects, so the pencil turns to ink and the school earns that fee.', course: course(2), seats: all.map((k) => family(k)) },
  { says: 'The school marks a class that never happened. Ben’s family says so, and leaves with the rest of its money.', course: course(3, { ...pencil(2), seats: 2 }), seats: [family('a'), family('b', { until: 3, not_held: 1, refund: FEE * 6n }), family('c')] },
  { says: 'The school shuts. Every class nobody had goes back to the families.', course: course(3, { seats: 0 }), seats: [family('a', { until: 3, refund: FEE * 5n }), family('b', { until: 3, not_held: 1, refund: FEE * 6n }), family('c', { until: 3, refund: FEE * 5n })] },
]

export function Sample() {
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setFrame((n) => (n + 1) % FRAMES.length), frame === FRAMES.length - 1 ? 6_000 : 3_600)
    return () => clearTimeout(timer)
  }, [frame, playing])
  const { says, course: shown, seats } = FRAMES[frame]!
  const turn = (by: number) => {
    setPlaying(false)
    setFrame((n) => (n + by + FRAMES.length) % FRAMES.length)
  }
  return (
    <figure className="sample">
      <Register course={shown} seats={seats} now={0} nameOf={(key) => NAMES[key]} caption="Example register" small />
      <figcaption>
        <p aria-live={playing ? 'off' : 'polite'}>{says}</p>
        <span className="turns">
          <button type="button" className="text" onClick={() => turn(-1)}>Back</button>
          <button type="button" className="text" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
          <button type="button" className="text" onClick={() => turn(1)}>Next</button>
        </span>
      </figcaption>
    </figure>
  )
}
