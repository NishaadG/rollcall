import { createElement, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ActionError } from '../src/chain/errors'
import { type Action, oneAtATime, useAction } from '../src/components/useAction'

/** A page with an action, and everything it was shown, in order. */
function open(refresh: () => Promise<void> = async () => {}) {
  const read = vi.fn(refresh)
  const action = oneAtATime(read)
  const seen: ReturnType<typeof action.now>[] = []
  const leave = action.watch(() => seen.push(action.now()))
  return { action, read, seen, leave }
}
const refusal = new ActionError('This seat was already given up.', 'refused', 'SeatEnded', 108)
const later = () => {
  let finish = (_: string) => {}
  return { ends: new Promise<string>((done) => (finish = done)), finish: (value: string) => finish(value) }
}

describe('an action', () => {
  it('shows its name and stage, reads the course again and gives back the result', async () => {
    const { action, read, seen } = open()
    const result = await action.run('pay', async (tell) => {
      tell('asking')
      tell('writing')
      expect(read).not.toHaveBeenCalled()
      return { value: 5n, hash: 'h' }
    })
    expect(result).toEqual({ value: 5n, hash: 'h' })
    expect(seen.map(({ busy, stage }) => [busy, stage])).toEqual([['pay', undefined], ['pay', 'asking'], ['pay', 'writing'], [undefined, undefined]])
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('keeps the whole reason when it is refused, until it is cleared or the next one starts', async () => {
    const { action, read } = open()
    expect(await action.run('leave', async () => { throw refusal })).toBeUndefined()
    expect(action.now()).toEqual({ busy: undefined, stage: undefined, trouble: refusal })
    expect(read).toHaveBeenCalledTimes(1)
    action.clear()
    expect(action.now().trouble).toBeUndefined()
    await action.run('leave', async () => { throw refusal })
    await action.run('again', async () => expect(action.now().trouble).toBeUndefined())
    expect(action.now().trouble).toBeUndefined()
  })
  it('turns any other error into trouble as well', async () => {
    const { action } = open()
    await action.run('pay', async () => { throw new TypeError('Failed to fetch') })
    expect(action.now().trouble).toMatchObject({ name: 'ActionError', kind: 'unreachable' })
  })
  it('is over even when the course cannot be read again', async () => {
    const { action } = open(() => Promise.reject(new Error('down')))
    expect(await action.run('pay', async () => 'paid')).toBe('paid')
    expect(action.now().busy).toBeUndefined()
  })
})

describe('two presses', () => {
  it('in the same instant do one thing', async () => {
    const { action } = open()
    const doing = vi.fn(async () => 'paid')
    expect(await Promise.all([action.run('pay', doing), action.run('pay', doing)])).toEqual(['paid', undefined])
    expect(doing).toHaveBeenCalledTimes(1)
  })
  it('do one thing while the course is being read again, and work after that', async () => {
    const reading = later()
    const { action } = open(() => reading.ends.then(() => {}))
    const first = action.run('pay', async () => 'paid')
    await Promise.resolve()
    expect(await action.run('mark', async () => 'marked')).toBeUndefined()
    reading.finish('')
    expect(await first).toBe('paid')
    expect(await action.run('mark', async () => 'marked')).toBe('marked')
  })
})

it('tells nobody and reads nothing once the page is gone', async () => {
  const { action, read, seen, leave } = open()
  const paying = later()
  const done = action.run('pay', () => paying.ends)
  const before = seen.length
  leave()
  paying.finish('paid')
  expect(await done).toBe('paid')
  expect(seen).toHaveLength(before)
  expect(read).not.toHaveBeenCalled()
})

it('starts a page with nothing under way', () => {
  let action: Action | undefined
  renderToStaticMarkup(createElement(() => ((action = useAction(async () => {})), null)))
  expect(action).toEqual({ run: expect.any(Function), clear: expect.any(Function) })
})

it('keeps the same functions from one render to the next, so that an effect can depend on them', () => {
  const renders: Action[] = []
  renderToStaticMarkup(
    createElement(() => {
      const [again, setAgain] = useState(true)
      renders.push(useAction(async () => {}))
      if (again) setAgain(false)
      return null
    }),
  )
  expect(renders).toHaveLength(2)
  expect(renders[1]!.run).toBe(renders[0]!.run)
  expect(renders[1]!.clear).toBe(renders[0]!.clear)
})
