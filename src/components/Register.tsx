import { useState } from 'react'
import type { Course, Seat } from '../chain/read'
import { boxes, type Box as BoxKind, phase } from '../lib/register'
import { count, dollars, short } from '../lib/words'
import { Box, MEANING } from './Box'

/** Classes on one page of the register. */
const PAGE = 24

interface Props {
  course: Course
  seats: (Seat | undefined)[]
  now: number
  nameOf: (address: string) => string | undefined
  caption: string
  /** Leaves out the key and the free seats, for places too small for them. */
  small?: boolean
}

/** The attendance register: a row for each family and a box for each class it paid for. */
export function Register({ course, seats, now, nameOf, caption, small }: Props) {
  const { classes } = course.terms
  const pages = Math.ceil(classes / PAGE)
  const [turned, setPage] = useState<number>()
  const page = Math.min(turned ?? Math.floor(Math.max(0, course.held - 1) / PAGE), pages - 1)
  const from = page * PAGE
  const numbers = Array.from({ length: Math.min(PAGE, classes - from) }, (_, i) => from + i)

  const rows = seats.flatMap((seat, n) => (seat ? [{ seat, n, row: boxes(course, seat, now) }] : []))
  const free = phase(course, now) === 'running' ? course.terms.seats - course.seats : 0
  const shown = new Set<BoxKind>(rows.flatMap(({ row }) => row))

  return (
    <div className="register">
      <div className="sheet" role="region" aria-label={caption} tabIndex={0}>
        {small && <p className="sheet-title"><strong>{course.terms.name}</strong> {dollars(course.terms.fee)} a class</p>}
        <table>
          <caption className="sr">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="who">Family</th>
              {numbers.map((n) => (
                <th key={n} scope="col" className={n < course.held ? 'col held' : 'col'}>
                  <span className="sr">Class </span>
                  {n + 1}
                </th>
              ))}
              <th scope="col" className="sum">Money</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ seat, n, row }) => {
              const left = seat.until !== undefined
              const money = left ? (
                <><strong>{dollars(seat.refund)}</strong> came back</>
              ) : (
                <><strong>{dollars(course.terms.fee * BigInt(classes - course.held))}</strong> unused</>
              )
              return (
                <tr key={`${n}-${seat.family}`} className={left ? 'gone' : undefined}>
                  <th scope="row" className="who">
                    <span className="name">{nameOf(seat.family) ?? short(seat.family)}</span>
                    {/* On a phone the last column is off the screen, so the money moves here. Only one of the two is ever shown. */}
                    <span className="who-money">{money}</span>
                  </th>
                  {numbers.map((k) => (
                    <td key={k}>
                      <Box kind={row[k]!} />
                    </td>
                  ))}
                  <td className="sum">{money}</td>
                </tr>
              )
            })}
            {free > 0 && !small && (
              <tr className="free">
                <th scope="row" className="who">{count(free, 'free seat')}</th>
                {numbers.map((k) => <td key={k} />)}
                <td className="sum" />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="turn">
          <button type="button" className="quiet" disabled={page === 0} onClick={() => setPage(page - 1)}>Earlier classes</button>
          <span>Classes {from + 1} to {from + numbers.length} of {classes}</span>
          <button type="button" className="quiet" disabled={page === pages - 1} onClick={() => setPage(page + 1)}>Later classes</button>
        </div>
      )}
      {!small && shown.size > 0 && (
        <ul className="key" aria-label="What the marks mean">
          {(Object.keys(MEANING) as BoxKind[]).filter((kind) => shown.has(kind)).map((kind) => (
            <li key={kind}><Box kind={kind} /><span>{MEANING[kind]}</span></li>
          ))}
        </ul>
      )}
    </div>
  )
}
