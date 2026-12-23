import type { Box as BoxKind } from '../lib/register'

export const MEANING: Record<BoxKind, string> = {
  ink: 'Held. The school has earned this fee.',
  pencil: 'Marked as held. The family can still say it did not happen.',
  blank: 'Not held yet. The money still belongs to the family.',
  refused: 'The family said it did not happen. The fee went back.',
  returned: 'Not paid for. The fee went back.',
  before: 'Held before this family joined. Never paid for.',
}

const SHORT: Record<BoxKind, string> = {
  ink: 'held',
  pencil: 'held, can still be objected to',
  blank: 'not held yet',
  refused: 'did not happen, fee returned',
  returned: 'not paid for, fee returned',
  before: 'before joining',
}

const TICK = 'M4.5 13.2 C6.4 14.6 7.9 16.6 9 19 C11.4 13.4 14.8 8.6 19.8 5'

/** One box of the register. The drawing is for the eye, and the words are for a screen reader. */
export function Box({ kind }: { kind: BoxKind }) {
  return (
    <span className={`box box-${kind}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {(kind === 'ink' || kind === 'pencil' || kind === 'refused') && <path className="tick" d={TICK} pathLength="1" />}
        {kind === 'refused' && <path className="cross" d="M4 5.5 C9.5 10 14.5 14.5 20 19.5 M19.5 5 C15 9.8 9.6 14.6 4.5 19" pathLength="1" />}
        {kind === 'returned' && <path className="back" d="M8.6 6.2 L4.8 10 L8.6 13.8 M5.2 10 H14.6 C17.6 10 19.4 11.8 19.4 14.2 C19.4 16.6 17.6 18.2 14.8 18.2 H10.4" pathLength="1" />}
        {kind === 'before' && <path className="none" d="M7 12 H17" />}
      </svg>
      <span className="sr">{SHORT[kind]}</span>
    </span>
  )
}
