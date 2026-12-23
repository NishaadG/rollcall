import { Keypair, nativeToScVal, rpc, StrKey, type xdr } from '@stellar/stellar-sdk'
import { AssembledTransaction } from '@stellar/stellar-sdk/contract'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accountExists, readClock, readCourse, readCourses, whoJoined, wroteIn } from '../src/chain/read'

const net = rpc.Server.prototype
const entries = vi.spyOn(net, 'getLedgerEntries')
const simulate = vi.spyOn(net, 'simulateTransaction')
/** The dry run behind every reading of the contract. */
const build = vi.spyOn(AssembledTransaction, 'build')

/** A saved entry whose only content is its own name, which is enough to see who got what. */
const entryFor = (key: xdr.LedgerKey) => {
  const name = (key.value as xdr.LedgerKeyContractData).key
  return { val: { type: 'contractData', value: { key: name, val: name } } }
}

let atOnce = 0
let mostAtOnce = 0
let sizes: number[] = []
beforeEach(() => {
  for (const method of [entries, simulate, build]) method.mockReset()
  ;[atOnce, mostAtOnce, sizes] = [0, 0, []]
  vi.spyOn(net, 'getLatestLedger').mockResolvedValue({ sequence: 9, closeTime: '1798058768' } as never)
  entries.mockImplementation((async (...keys: xdr.LedgerKey[]) => {
    sizes.push(keys.length)
    mostAtOnce = Math.max(mostAtOnce, ++atOnce)
    await new Promise((done) => setTimeout(done, 2))
    atOnce--
    return { entries: keys.map(entryFor), latestLedger: 9 }
  }) as never)
})

describe('every course', () => {
  it('is read, newest first, even when there are more than fit in one request', async () => {
    build.mockResolvedValue({ result: 1_050 } as never)
    const { now, courses } = await readCourses()
    expect(now).toBe(1798058768)
    expect(courses.map(({ id }) => id)).toEqual(Array.from({ length: 1_050 }, (_, n) => 1_049 - n))
    // Each course must come with its own entry, and not with that of another batch.
    expect(courses.every(({ id, course }) => String(course) === `Course,${id}`)).toBe(true)
    expect(sizes).toEqual([200, 200, 200, 200, 200, 50])
    expect(mostAtOnce).toBe(4)
  })
  it('is an empty list when there is none', async () => {
    build.mockResolvedValue({ result: 0 } as never)
    expect(await readCourses()).toEqual({ now: 1798058768, courses: [] })
    expect(entries).not.toHaveBeenCalled()
  })
})

describe('one course', () => {
  const course = { terms: { seats: 3 }, held: 0 }
  const saved = (key: xdr.LedgerKey, val: unknown) => {
    const entry = entryFor(key)
    return { val: { ...entry.val, value: { ...entry.val.value, val: nativeToScVal(val) } } }
  }
  /** A network whose readings come from these ledgers, one after the other. */
  const from = (...ledgers: number[]) =>
    entries.mockImplementation((async (...keys: xdr.LedgerKey[]) => ({
      entries: [saved(keys[0]!, course), saved(keys[2]!, { family: 'G', until: null })],
      latestLedger: ledgers.length > 1 ? ledgers.shift() : ledgers[0],
    })) as never)
  /** Each test asks for a course of its own, because the number of seats is only asked once. */
  let id = 10
  beforeEach(() => {
    id++
    vi.useFakeTimers()
    build.mockResolvedValue({ result: { isErr: () => false, unwrap: () => course } } as never)
  })
  afterEach(() => void vi.useRealTimers())
  const read = async () => {
    const end = readCourse(id).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(60_000)
    return end
  }

  it('comes with a place for every seat, the network’s time and its ledger, all in one request', async () => {
    from(9)
    const seats = [undefined, { family: 'G', until: undefined }, undefined]
    const expected = { id, course: { terms: { seats: 3n }, held: 0n }, seats, now: 1798058768, ledger: 9 }
    expect(await read()).toEqual(expected)
    expect(await read()).toEqual(expected)
    expect(entries).toHaveBeenCalledTimes(2)
    expect(build).toHaveBeenCalledTimes(1)
  })
  it('is read again while the network is behind its own clock', async () => {
    from(7, 8, 9)
    expect(await read()).toMatchObject({ ledger: 9 })
    expect(entries).toHaveBeenCalledTimes(3)
  })
  it('is not lost when a computer of the network stays behind', async () => {
    from(7)
    expect(await read()).toMatchObject({ ledger: 7 })
    expect(entries).toHaveBeenCalledTimes(8)
  })
  it('is explained by the contract when it is not there', async () => {
    build.mockResolvedValue({ result: { isErr: () => true, unwrapErr: () => ({ message: 'There is no course or seat with that number.' }) } } as never)
    expect(await read()).toMatchObject({ kind: 'refused', reason: 'NotFound' })
    expect(entries).not.toHaveBeenCalled()
  })
  it('asks the contract again when a course it knew is gone', async () => {
    from(9)
    await read()
    entries.mockResolvedValue({ entries: [], latestLedger: 9 } as never)
    expect(await read()).toMatchObject({ kind: 'unreachable' })
    expect(build).toHaveBeenCalledTimes(2)
  })
  it('is never from before our own last transaction, if the network can help it', async () => {
    wroteIn(12)
    wroteIn(11)
    from(10, 11, 12)
    expect(await read()).toMatchObject({ ledger: 12 })
    expect(entries).toHaveBeenCalledTimes(3)
  })
})

describe('who has had a seat', () => {
  it('goes by what the contract remembers, whatever the saved value is', async () => {
    const [ada, ben] = [Keypair.random().publicKey(), Keypair.random().publicKey()]
    entries.mockImplementation((async (...keys: xdr.LedgerKey[]) => {
      const entry = entryFor(keys[1]!)
      // The contract saves nothing under the name. That it is there is what counts.
      return { entries: [{ val: { ...entry.val, value: { ...entry.val.value, val: nativeToScVal(null) } } }], latestLedger: 9 }
    }) as never)
    expect(await whoJoined(4, [ada, ben])).toEqual([ben])
  })
})

it('reads the network’s own time', async () => expect(await readClock()).toBe(1798058768))

describe('a test network that was cleared', () => {
  it('is explained, and not shown as an error of the code', async () => {
    build.mockRestore()
    simulate.mockResolvedValue({ error: 'HostError: Error(Storage, MissingValue)', events: [], id: '1', latestLedger: 1, _parsed: true } as never)
    for (const reading of [readCourses(), readCourse(0)]) {
      await expect(reading).rejects.toMatchObject({ kind: 'other', reason: 'Reset', message: expect.stringMatching(/a few times a year.*put back/) })
    }
  })
})

describe('an account', () => {
  const plain = Keypair.random().publicKey()
  const contract = StrKey.encodeContract(Keypair.random().rawPublicKey())

  it.each([['account', plain], ['contractData', contract]])('is looked up as %s', async (type, address) => {
    entries.mockResolvedValue({ entries: [{}] } as never)
    expect(await accountExists(address)).toBe(true)
    expect(entries.mock.calls[0]![0]!.type).toBe(type)
    entries.mockResolvedValue({ entries: [] } as never)
    expect(await accountExists(address)).toBe(false)
  })
  it('is not called missing when nobody answered', async () => {
    entries.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(accountExists(plain)).rejects.toMatchObject({ kind: 'unreachable' })
  })
})
