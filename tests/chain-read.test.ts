import { Keypair, nativeToScVal, rpc, StrKey, type xdr } from '@stellar/stellar-sdk'
import { AssembledTransaction } from '@stellar/stellar-sdk/contract'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountExists, readClock, readCourse, readCourses } from '../src/chain/read'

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
  it('comes with a place for every seat and the network’s time', async () => {
    const course = { terms: { seats: 3 }, held: 0 }
    build.mockResolvedValue({ result: { isErr: () => false, unwrap: () => course } } as never)
    const family = nativeToScVal({ family: 'G', until: null })
    entries.mockImplementation((async (...keys: xdr.LedgerKey[]) => {
      const seat = entryFor(keys[1]!)
      return { entries: [{ val: { ...seat.val, value: { ...seat.val.value, val: family } } }] }
    }) as never)
    expect(await readCourse(4)).toEqual({ id: 4, course, seats: [undefined, { family: 'G', until: undefined }, undefined], now: 1798058768 })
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
