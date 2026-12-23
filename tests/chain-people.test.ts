import { generateKeyPairSync } from 'node:crypto'
import { Keypair, rpc } from '@stellar/stellar-sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accountAddress, openAccount, readOwner } from '../src/chain/account'
import { sendTestMoney, takeTestMoney } from '../src/chain/act'
import { ActionError } from '../src/chain/errors'
import { ROLLCALL_ID } from '../src/chain/network'
import { findPasskeyFamily, newPasskeyFamily, newPerson, type Person, type Role } from '../src/chain/people'
import { readBalance } from '../src/chain/read'

vi.mock('../src/chain/act', () => ({ takeTestMoney: vi.fn(), sendTestMoney: vi.fn() }))
vi.mock('../src/chain/account', async (original) => ({ ...(await original<object>()), openAccount: vi.fn(), readOwner: vi.fn() }))
vi.mock('../src/chain/read', async (original) => ({ ...(await original<object>()), readBalance: vi.fn() }))

const KEY = `rollcall.people.${ROLLCALL_ID}`
const entries = vi.spyOn(rpc.Server.prototype, 'getLedgerEntries')
const known = (yes: boolean) => entries.mockResolvedValue({ entries: yes ? [{}] : [] } as never)
const friendbot = vi.fn()
const down = new ActionError('Down.', 'unreachable')

const key = Keypair.random()
const PUBLIC = `04${'5a'.repeat(64)}`
const somebody = (name: string, role: Role = 'family'): Person => {
  const own = Keypair.random()
  return { name, role, address: own.publicKey(), secret: own.secret() }
}
const withPasskey = (name: string): Person => {
  const passkey = { id: 'ab12', key: PUBLIC }
  return { ...somebody(name), secret: key.secret(), address: accountAddress(key.publicKey(), passkey.id), passkey }
}

/** Storage that several tabs share, and that can be full. */
let stored: Map<string, string>
let full: boolean
/** Opens the site in another tab: its own memory, the same storage. */
async function tab() {
  vi.resetModules()
  const heard: ((event: { key: string | null; newValue: string | null }) => void)[] = []
  vi.stubGlobal('addEventListener', (_: string, listener: (typeof heard)[number]) => heard.push(listener))
  const site = await import('../src/lib/people')
  return { ...site, hears: (event: { key: string | null; newValue: string | null }) => heard.forEach((listener) => listener(event)) }
}
const saved = () => JSON.parse(stored.get(KEY) ?? '[]') as Person[]
const names = (tab: { nameOf: (address: string) => string | undefined }, ...people: Person[]) => people.map((p) => tab.nameOf(p.address))

beforeEach(() => {
  vi.useFakeTimers()
  ;[stored, full] = [new Map(), false]
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => stored.get(name) ?? null,
    setItem: (name: string, value: string) => {
      if (full) throw new DOMException('full', 'QuotaExceededError')
      stored.set(name, value)
    },
  })
  vi.stubGlobal('fetch', friendbot.mockReset().mockImplementation(async () => new Response('{}')))
  known(true)
  for (const doing of [takeTestMoney, sendTestMoney, openAccount, readOwner, readBalance]) vi.mocked<(...args: never[]) => unknown>(doing).mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function settle<T>(doing: Promise<T>): Promise<T | ActionError> {
  const end = doing.catch((error: ActionError) => error)
  await vi.advanceTimersByTimeAsync(60_000)
  return end
}

describe('a new test account', () => {
  const refuses = async () => new Response('{"detail":"account already funded to starting balance"}', { status: 400 })

  it('is fine when friendbot says it has money already, because the first answer got lost', async () => {
    known(false)
    friendbot.mockImplementationOnce(async () => new Response('gateway timeout', { status: 504 })).mockImplementation(refuses)
    expect(await settle(newPerson('Ada', 'family'))).toMatchObject({ name: 'Ada', address: expect.stringMatching(/^G/) })
    expect(friendbot).toHaveBeenCalledTimes(2)
  })
  it('is fine when the network has it, whatever friendbot says', async () => {
    friendbot.mockImplementation(async () => new Response('busy', { status: 503 }))
    expect(await settle(newPerson('Ada', 'family'))).toMatchObject({ name: 'Ada' })
    expect(friendbot).toHaveBeenCalledTimes(1)
  })
  it('is given up in a clear sentence after four tries', async () => {
    known(false)
    friendbot.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await settle(newPerson('Ada', 'family'))).toMatchObject({ kind: 'unreachable', message: expect.stringMatching(/could not open a test account/) })
    expect(friendbot).toHaveBeenCalledTimes(4)
  })
})

describe('a new passkey account', () => {
  beforeEach(() => {
    const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    class Credential {
      rawId = Buffer.from('ab12', 'hex')
      constructor(readonly response: unknown) {}
    }
    vi.stubGlobal('PublicKeyCredential', Credential)
    const wrapped = publicKey.export({ type: 'spki', format: 'der' })
    vi.stubGlobal('navigator', { credentials: { create: async () => new Credential({ getPublicKey: () => wrapped }), get: async () => new Credential({ userHandle: key.rawSecretKey() }) } })
  })

  it.each([
    ['its opening could not be seen', () => vi.mocked(openAccount).mockRejectedValue(new ActionError('Sent.', 'unknown', undefined, undefined, 'abc'))],
    ['its money did not come', () => (vi.mocked(openAccount).mockResolvedValue('C'), vi.mocked(sendTestMoney).mockRejectedValue(down))],
  ])('is to be found again, not made twice, when %s', async (_, happens) => {
    happens()
    // The browser makes the real keys, and that does not run on the pretend clock.
    vi.useRealTimers()
    await expect(newPasskeyFamily('Ada')).rejects.toMatchObject({ kind: 'unknown', message: expect.stringMatching(/press “I have used a passkey here before”/) })
  })
  it('gets its money when it is found without any', async () => {
    vi.mocked(readOwner).mockResolvedValue(PUBLIC)
    vi.mocked(readBalance).mockResolvedValue(0n)
    const { name: _, ...ada } = withPasskey('Ada')
    expect(await findPasskeyFamily()).toEqual(ada)
    expect(sendTestMoney).toHaveBeenCalledWith(ada)
  })
})

describe('the people saved in this browser', () => {
  it('are kept for one copy of the contract', async () => {
    const [old, ada] = [somebody('Old'), somebody('Ada')]
    stored.set('rollcall.people', JSON.stringify([old]))
    stored.set(KEY, JSON.stringify([ada]))
    expect(names(await tab(), old, ada)).toEqual([undefined, 'Ada'])
  })
  it('are dropped one by one when an entry makes no sense', async () => {
    const [ada, ben, eve] = [somebody('Ada'), withPasskey('Ben'), somebody('Eve')]
    const bad = [
      null, 7, 'x', [],
      { ...somebody('1'), role: 'admin' },
      { ...somebody('2'), name: { first: 'x' } },
      { ...somebody('3'), secret: 'S' },
      { ...somebody('4'), secret: undefined },
      { ...somebody('5'), secret: eve.secret },
      { ...withPasskey('6'), secret: eve.secret },
      { ...withPasskey('7'), passkey: { id: 'cd34', key: PUBLIC } },
      { ...withPasskey('8'), passkey: { id: 'ab12', key: '04zz' } },
      { ...withPasskey('9'), passkey: null },
    ]
    stored.set(KEY, JSON.stringify([ada, ...bad, ben]))
    const { addPerson } = await tab()
    await addPerson('Cleo', 'family')
    expect(saved()).toEqual([ada, ben, expect.objectContaining({ name: 'Cleo' })])
  })
  it('are nobody when what is stored is damaged', async () => {
    stored.set(KEY, '[{"name":')
    const { addPerson } = await tab()
    await addPerson('Ada', 'family')
    expect(saved()).toHaveLength(1)
  })
  it('stay in memory when they cannot be saved, also when another tab saves', async () => {
    const page = await tab()
    full = true
    const ada = await page.addPerson('Ada', 'family')
    const ben = await page.addPerson('Ben', 'family')
    expect(names(page, ada, ben)).toEqual(['Ada', 'Ben'])
    const cleo = somebody('Cleo')
    stored.set(KEY, JSON.stringify([cleo]))
    page.hears({ key: KEY, newValue: stored.get(KEY)! })
    expect(names(page, ada, ben, cleo)).toEqual(['Ada', 'Ben', 'Cleo'])
  })
  it('do not overwrite those of another tab', async () => {
    const [one, two] = [await tab(), await tab()]
    const ada = await one.addPerson('Ada', 'family')
    const ben = await two.addPerson('Ben', 'family')
    expect(saved()).toEqual([ada, ben])
  })
  it('are forgotten when the storage is cleared elsewhere', async () => {
    const page = await tab()
    const ada = await page.addPerson('Ada', 'family')
    page.hears({ key: 'something else', newValue: null })
    expect(names(page, ada)).toEqual(['Ada'])
    page.hears({ key: null, newValue: null })
    expect(names(page, ada)).toEqual([undefined])
  })
  it('hold a passkey family once, under its latest name', async () => {
    const ada = withPasskey('Ada')
    stored.set(KEY, JSON.stringify([ada, somebody('Ben')]))
    vi.doMock('../src/chain/people', () => ({ findPasskeyFamily: async () => ({ ...ada, name: undefined }) }))
    const { findFamily } = await tab()
    vi.doUnmock('../src/chain/people')
    expect((await findFamily('')).name).toBe('Ada')
    expect((await findFamily('Adah')).name).toBe('Adah')
    expect(saved().map((p) => p.name)).toEqual(['Ben', 'Adah'])
  })
})

describe('the stranger', () => {
  const stranger = somebody('A stranger', 'visitor')
  beforeEach(() => void stored.set(KEY, JSON.stringify([stranger])))

  it('is the same one as long as the account exists', async () => {
    expect(await (await tab()).aStranger()).toEqual(stranger)
    expect(friendbot).not.toHaveBeenCalled()
  })
  it('is someone new when the network does not know the account any more', async () => {
    known(false)
    const next = await (await tab()).aStranger()
    expect(next).toMatchObject({ role: 'visitor', address: expect.not.stringMatching(stranger.address) })
    expect(saved()).toEqual([next])
  })
  it('is not replaced when nobody answers', async () => {
    entries.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect((await tab()).aStranger()).rejects.toMatchObject({ kind: 'unreachable' })
    expect(saved()).toEqual([stranger])
  })
})
