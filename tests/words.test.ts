import { describe, expect, it } from 'vitest'
import { dollars, duration, parseDollars } from '../src/lib/words'

describe('money on screen', () => {
  it('shows cents only when there are some', () => {
    expect(dollars(200_000_000n)).toBe('$20')
    expect(dollars(12_345_050_000_0n)).toBe('$12,345.05')
    expect(dollars(0n)).toBe('$0')
  })
  it('reads back what it writes', () => {
    for (const text of ['$20', '$12,345.05', '$0.50']) expect(dollars(parseDollars(text)!)).toBe(text)
    expect(parseDollars('12.5')).toBe(125_000_000n)
    expect(parseDollars('1,250')).toBe(12_500_000_000n)
  })
  it.each(['', 'abc', '-5', '1.234', '1e9', '12.', '12,50', '1,25', ',500', '1,2345'])('refuses %j', (text) => expect(parseDollars(text)).toBeUndefined())
})

describe('durations', () => {
  it.each([
    [0, '0 seconds'], [1, '1 second'], [75, '1 minute 15 seconds'], [3_600, '1 hour'], [90_061, '1 day 1 hour'], [-4, '0 seconds'],
  ])('%i seconds is %s', (n, text) => expect(duration(n)).toBe(text))
})
