import { describe, expect, it } from 'vitest'
import { Errors } from '../src/chain/contract.gen'
import { explain } from '../src/chain/errors'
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
  })
  it.each(['', 'abc', '-5', '1.234', '1e9', '12.'])('refuses %j', (text) => expect(parseDollars(text)).toBeUndefined())
})

describe('durations', () => {
  it.each([
    [0, '0 seconds'], [1, '1 second'], [75, '1 minute 15 seconds'], [3_600, '1 hour'], [90_061, '1 day 1 hour'], [-4, '0 seconds'],
  ])('%i seconds is %s', (n, text) => expect(duration(n)).toBe(text))
})

describe('refusals', () => {
  it('knows the contract errors by number and by name', () => {
    expect(explain(new Error('HostError: Error(Contract, #104)\nEvent log')).reason).toBe('SeatTaken')
    expect(explain(new Error('TooSoon')).reason).toBe('TooSoon')
  })
  it('has words for every refusal in the contract', () => {
    for (const { message: name } of Object.values(Errors)) {
      const shown = explain(new Error(name))
      expect(shown.reason).toBe(name)
      expect(shown.message).not.toBe(name)
    }
  })
  it('recognises a refusal by its comment, which is how the SDK reports it', () => {
    expect(explain('No class has got past its objection time since the last collection.').reason).toBe('NothingToCollect')
  })
  it('does not blame the contract for a lost connection', () => {
    expect(explain(new TypeError('Failed to fetch'))).toMatchObject({ reason: undefined, message: expect.stringContaining('did not answer') })
  })
})
