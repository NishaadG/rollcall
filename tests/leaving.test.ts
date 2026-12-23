import { describe, expect, it } from 'vitest'
import { answerNow } from '../src/lib/leaving'
import { listed } from '../src/lib/words'

describe('an answer about the latest classes', () => {
  it('means what the family chose while nothing has changed', () => {
    expect(answerNow({ held: 3, accepts: 3 }, 3, 2)).toEqual({ notHeld: 0 })
    expect(answerNow({ held: 3, accepts: 1 }, 3, 2)).toEqual({ notHeld: 2 })
  })
  it('has to be given again when another class is marked', () => {
    // Class 3 was refused. Class 4 is marked before the family presses the button.
    expect(answerNow({ held: 3, accepts: 2 }, 4, 2)).toMatchObject({ notHeld: 0, stale: expect.stringContaining('Class 4 was marked') })
    expect(answerNow({ held: 3, accepts: 3 }, 4, 1).stale).toBeDefined()
  })
  it('never drops an objection silently when its time runs out', () => {
    expect(answerNow({ held: 3, accepts: 1 }, 3, 1)).toMatchObject({ notHeld: 0, stale: expect.stringContaining('class 2 has passed') })
    expect(answerNow({ held: 3, accepts: 2 }, 3, 0).stale).toContain('class 3 has passed')
  })
})

it('lists classes the way people say them', () => {
  expect([[4], [3, 4], [2, 3, 4]].map(listed)).toEqual(['4', '3 and 4', '2, 3 and 4'])
})
