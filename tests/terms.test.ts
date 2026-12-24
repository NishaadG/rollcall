import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { type Draft, LIMITS, mostRefused, problems, warnings } from '../src/lib/terms'

const NOW = 1_800_000_000
const DAY = 86_400
const YEAR = 366 * DAY
const weekly: Draft = {
  name: 'Piano', fee: 200_000_000n, classes: 12, seats: 10, starts: NOW, gap: 5 * DAY, objection: 6 * DAY, silence: 21 * DAY,
}
const fine = (change: Partial<Draft>) => problems({ ...weekly, ...change }, NOW).length === 0

it('goes by the same limits as the contract', () => {
  const code = readFileSync('contracts/rollcall/src/lib.rs', 'utf8')
  const inContract = Object.fromEntries(
    [...code.matchAll(/^pub const (\w+): \w+ = ([\d_ *]+);/gm)].map(([, name, sum]) => [
      name, sum!.replaceAll('_', '').split('*').reduce((product, n) => product * BigInt(n.trim()), 1n),
    ]),
  )
  expect(Object.fromEntries(Object.entries(LIMITS).map(([name, n]) => [name, BigInt(n)]))).toEqual(inContract)
})

describe('terms a school can set', () => {
  it('accepts usual weekly lessons without a warning', () => {
    expect(problems(weekly, NOW)).toEqual([])
    expect(warnings(weekly)).toEqual([])
  })

  it.each<[string, Partial<Draft>, Partial<Draft>]>([
    ['name length in bytes', { name: 'é'.repeat(40) }, { name: 'é'.repeat(41) }],
    ['blank name', { name: 'P' }, { name: '   ' }],
    ['fee', { fee: 1n }, { fee: 0n }],
    ['missing fee', { fee: 1n }, { fee: undefined }],
    ['cost of the course', { fee: 100_000_000_000n, classes: 1 }, { fee: 100_000_000_001n, classes: 1 }],
    ['classes', { classes: 400 }, { classes: 401 }],
    ['whole classes', { classes: 2 }, { classes: 2.5 }],
    ['seats', { seats: 200 }, { seats: 201 }],
    ['start', { starts: NOW + YEAR }, { starts: NOW + YEAR + 1 }],
    ['a start long gone', { starts: NOW - 21 * DAY + 1 }, { starts: NOW - 21 * DAY }],
    ['gap', { gap: 5, objection: 30 }, { gap: 4, objection: 30 }],
    ['time to object', { gap: 5, objection: 30 }, { gap: 5, objection: 29 }],
    ['silence', { silence: YEAR }, { silence: YEAR + 1 }],
    ['silence after the time to object', { silence: 6 * DAY + 1 }, { silence: 6 * DAY }],
    ['silence after the gap', { gap: 7 * DAY, silence: 7 * DAY + 1 }, { gap: 7 * DAY, silence: 7 * DAY }],
    ['classes waiting at once', { gap: 10, objection: 99 }, { gap: 10, objection: 100 }],
  ])('draws the line for %s', (_, good, bad) => {
    expect(fine(good)).toBe(true)
    expect(fine(bad)).toBe(false)
  })

  it('says nothing about the start date when only the silence is missing', () => {
    expect(problems({ ...weekly, silence: 0 }, NOW).join()).toMatch(/silence/)
    expect(problems({ ...weekly, silence: 0 }, NOW).join()).not.toMatch(/start date/)
  })

  it('tells families about terms that favour the school', () => {
    expect(warnings({ ...weekly, gap: 5, objection: 45, silence: 300 })).toHaveLength(2)
    expect(warnings({ ...weekly, silence: 90 * DAY })).toEqual([expect.stringContaining('90 days')])
  })

  it('tells the school how many classes a family could refuse at once', () => {
    // Marked on days 0, 5 and 10. On day 10 the first is final and the second has a day left.
    expect(mostRefused(weekly)).toBe(2)
    // A class exactly as old as the time to object is final.
    expect(mostRefused({ classes: 12, gap: 5, objection: 45 })).toBe(9)
    expect(mostRefused({ classes: 3, gap: 5, objection: 45 })).toBe(3)
  })
})
