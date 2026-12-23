import { generateKeyPairSync, sign } from 'node:crypto'
import { Address, Keypair, nativeToScVal, rpc, SorobanDataBuilder, xdr } from '@stellar/stellar-sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accountAddress } from '../src/chain/account'
import { leave, markClass, openCourse, sendMoneyHome, takeSeat, takeTestMoney } from '../src/chain/act'
import { ActionError } from '../src/chain/errors'
import { ROLLCALL_ID } from '../src/chain/network'
import type { Person } from '../src/chain/people'

const { scvError, scvLedgerKeyContractInstance, scvSymbol, scvU32, scvVoid } = xdr.ScVal

const key = Keypair.random()
const quick: Person = { name: 'Ada', role: 'family', address: key.publicKey(), secret: key.secret() }
const p256 = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const passkey = { id: 'ab'.repeat(16), key: p256.publicKey.export({ type: 'spki', format: 'der' }).subarray(-65).toString('hex') }
const withPasskey: Person = { ...quick, address: accountAddress(key.publicKey(), passkey.id), passkey }

const money = (n: number) => nativeToScVal(BigInt(n), { type: 'i128' })
const lost = () => Promise.reject(new TypeError('Failed to fetch'))
const refusal = (code: number) => ({ error: `HostError: Error(Contract, #${code})\n\nEvent log (newest first):`, events: [], id: '1', latestLedger: 100, _parsed: true })

/** What a dry run says when the contract agrees. */
function agreed(retval: xdr.ScVal, auth: xdr.SorobanAuthorizationEntry[] = []) {
  const contract = new Address(ROLLCALL_ID).toScAddress()
  const changes = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({ contract, key: scvLedgerKeyContractInstance(), durability: xdr.ContractDataDurability.persistent }),
  )
  const transactionData = new SorobanDataBuilder().setReadWrite([changes])
  return { id: '1', latestLedger: 100, events: [], _parsed: true, minResourceFee: '100', transactionData, result: { auth, retval } }
}

const net = rpc.Server.prototype
/** The network, as far as the SDK can tell. Each test changes the part it is about. */
const stub = {
  getAccountEntry: vi.spyOn(net, 'getAccountEntry'),
  getLedgerEntries: vi.spyOn(net, 'getLedgerEntries'),
  getLatestLedger: vi.spyOn(net, 'getLatestLedger'),
  simulateTransaction: vi.spyOn(net, 'simulateTransaction'),
  sendTransaction: vi.spyOn(net, 'sendTransaction'),
  getTransaction: vi.spyOn(net, 'getTransaction'),
}
const answer = <K extends keyof typeof stub>(method: K, doing: (...args: never[]) => unknown) => stub[method].mockImplementation(doing as never)

let stages: string[]
const tell = (stage: string) => void stages.push(stage)
const written = (returnValue: xdr.ScVal) => async () => ({ status: 'SUCCESS', returnValue })
const nowhere = async () => ({ status: 'NOT_FOUND' })

/** Runs an action to its end without waiting for real, and gives back its result or its trouble. */
async function settle<T>(doing: Promise<T>): Promise<T | ActionError> {
  const end = doing.catch((error: ActionError) => error)
  await vi.advanceTimersByTimeAsync(120_000)
  return end
}

beforeEach(() => {
  vi.useFakeTimers()
  stages = []
  for (const method of Object.values(stub)) method.mockReset()
  answer('getAccountEntry', async () => ({ seqNum: 7n }))
  answer('getLatestLedger', async () => ({ sequence: 100, closeTime: '1000' }))
  answer('simulateTransaction', async () => agreed(money(160)))
  answer('sendTransaction', async (tx: { hash(): Uint8Array }) => ({ status: 'PENDING', hash: Buffer.from(tx.hash()).toString('hex') }))
  answer('getTransaction', written(money(160)))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('an action', () => {
  it('says when it asks the contract, and when it writes', async () => {
    answer('simulateTransaction', async () => (stages.push('dry run'), agreed(money(160))))
    answer('sendTransaction', async () => (stages.push('sent'), { status: 'PENDING', hash: 'x' }))
    const done = await settle(takeSeat(quick, 1, 0, tell))
    expect(done).toMatchObject({ value: 160n, hash: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(stages).toEqual(['asking', 'dry run', 'writing', 'sent'])
  })
  it('sends nothing when the contract says no', async () => {
    answer('simulateTransaction', async () => refusal(110))
    expect(await settle(markClass(quick, 1, tell))).toMatchObject({ kind: 'refused', reason: 'StillRunning', code: 110, hash: undefined })
    expect(stages).toEqual(['asking'])
    expect(stub.sendTransaction).not.toHaveBeenCalled()
  })
  const full = 'preflight queue full; retry later'
  it.each([
    ['throws', () => Promise.reject({ code: -32603, message: full })],
    ['replies', async () => ({ error: full, events: [], id: '1', latestLedger: 100, _parsed: true })],
  ])('asks for the dry run again when a busy network %s, and sends once', async (_, busy) => {
    answer('simulateTransaction', async () => agreed(money(160)))
    stub.simulateTransaction.mockImplementationOnce(busy as never).mockImplementationOnce(busy as never)
    expect(await settle(takeSeat(quick, 1, 0))).toMatchObject({ value: 160n })
    expect(stub.simulateTransaction).toHaveBeenCalledTimes(3)
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
    stub.simulateTransaction.mockClear()
    answer('simulateTransaction', busy)
    expect(await settle(takeSeat(quick, 1, 0))).toMatchObject({ kind: 'unreachable', message: expect.stringContaining('is busy') })
    expect(stub.simulateTransaction).toHaveBeenCalledTimes(5)
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it('is unreachable when there is no dry run at all', async () => {
    answer('simulateTransaction', lost)
    expect(await settle(markClass(quick, 1))).toMatchObject({ kind: 'unreachable' })
    expect(stub.sendTransaction).not.toHaveBeenCalled()
  })
})

describe('after the network accepted a transaction', () => {
  it('keeps asking about it while the connection fails', async () => {
    stub.getTransaction.mockImplementationOnce(lost).mockImplementationOnce(lost).mockImplementationOnce(nowhere as never)
    expect(await settle(takeSeat(quick, 1, 0))).toMatchObject({ value: 160n })
    expect(stub.getTransaction).toHaveBeenCalledTimes(4)
    expect(new Set(stub.getTransaction.mock.calls.flat()).size).toBe(1)
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it.each([
    ['the connection is gone', lost],
    ['the network has not seen it', nowhere],
  ])('says so after a minute when %s, and does not send it twice', async (_, reply) => {
    answer('getTransaction', reply)
    const began = Date.now()
    const trouble = await takeSeatUntilItEnds(began)
    expect(trouble.error).toMatchObject({ kind: 'unknown', hash: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(trouble.error.message).toMatch(/^It was sent, but .* Look at the transaction before you try again\.$/)
    expect(trouble.after).toBeGreaterThanOrEqual(60_000)
    expect(trouble.after).toBeLessThan(65_000)
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  async function takeSeatUntilItEnds(began: number) {
    let after = 0
    const end = takeSeat(quick, 1, 0).then(() => { throw new Error('it worked') }, (error: ActionError) => (after = Date.now() - began, error))
    await vi.advanceTimersByTimeAsync(120_000)
    return { error: await end, after }
  }
  it('looks it up by its hash when the answer to sending it got lost', async () => {
    let hash = ''
    answer('sendTransaction', (tx: { hash(): Uint8Array }) => (hash = Buffer.from(tx.hash()).toString('hex'), lost()))
    expect(await settle(takeSeat(quick, 1, 0))).toEqual({ value: 160n, hash })
    expect(stub.getTransaction).toHaveBeenCalledWith(hash)
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it('names the refusal when someone else was a moment earlier', async () => {
    const say = (code: number) => ({ event: { body: { value: { topics: [scvSymbol('error'), scvError(xdr.ScError.sceContract(code))], data: scvVoid() } } } })
    answer('getTransaction', async () => ({ status: 'FAILED', returnValue: undefined, diagnosticEventsXdr: [say(9), say(104)] }))
    expect(await settle(takeSeat(quick, 1, 0))).toMatchObject({ kind: 'refused', reason: 'SeatTaken', code: 104, hash: expect.any(String) })
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
})

describe('two calls that collide on the network', () => {
  const failed = async () => ({ status: 'FAILED', returnValue: undefined })
  const terms = { name: 'Piano', fee: 1n, classes: 8, seats: 4, starts: 0, gap: 5, objection: 45, silence: 120 }
  /** What the network was sent, by hash. */
  const sent = () => new Set(stub.sendTransaction.mock.calls.map(([tx]) => Buffer.from(tx.hash()).toString('hex')))

  beforeEach(() => {
    let sequence = 7n
    answer('getAccountEntry', async () => ({ seqNum: sequence++ }))
  })

  it('both work, because the one that failed is prepared afresh', async () => {
    answer('simulateTransaction', async () => agreed(scvU32(5)))
    stub.simulateTransaction.mockImplementationOnce((async () => agreed(scvU32(4))) as never)
    stub.getTransaction.mockImplementationOnce(failed as never).mockImplementation(written(scvU32(5)) as never)
    expect(await settle(openCourse(quick, terms, tell))).toMatchObject({ value: 5, hash: [...sent()][1] })
    expect(sent().size).toBe(2)
    expect(stub.simulateTransaction).toHaveBeenCalledTimes(2)
    expect(stages).toEqual(['asking', 'writing', 'asking', 'writing'])
  })
  it('shows the refusal when the contract says no the second time', async () => {
    stub.simulateTransaction.mockImplementationOnce((async () => agreed(money(160))) as never).mockImplementation((async () => refusal(104)) as never)
    answer('getTransaction', failed)
    expect(await settle(takeSeat(quick, 1, 0))).toMatchObject({ kind: 'refused', reason: 'SeatTaken', code: 104 })
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it('never sends again when the result is unknown, also after a collision', async () => {
    stub.getTransaction.mockImplementationOnce(failed as never).mockImplementation(nowhere as never)
    expect(await settle(takeSeat(quick, 1, 0))).toMatchObject({ kind: 'unknown' })
    expect(stub.sendTransaction).toHaveBeenCalledTimes(2)
    expect(sent().size).toBe(2)
  })
  it('gives up after the last try', async () => {
    answer('getTransaction', failed)
    // The contract did not say no, so it must not be blamed. The transaction is on record, so it can be looked at.
    expect(await settle(takeSeat(quick, 1, 0))).toMatchObject({ kind: 'other', reason: undefined, hash: expect.any(String), message: expect.stringContaining('Someone else acted') })
    expect(sent().size).toBe(5)
  })
})

describe('a transaction the network does not take', () => {
  it.each([
    ['it is busy', async () => ({ status: 'TRY_AGAIN_LATER', hash: 'x' }), { kind: 'unreachable' }],
    ['there were too many requests', () => Promise.reject(Object.assign(new Error('429'), { name: 'AxiosError', response: { status: 429 } })), { kind: 'unreachable' }],
    ['the clock here is wrong', async () => ({ status: 'ERROR', hash: 'x', errorResult: { result: { type: 'txTooLate' } } }), { kind: 'other', message: expect.stringMatching(/clock on this device/) }],
    ['of anything else', async () => ({ status: 'ERROR', hash: 'x', errorResult: { result: { type: 'txBadSeq' } } }), { kind: 'other', message: expect.stringMatching(/nothing was changed/) }],
  ])('is not looked for when %s', async (_, reply, trouble) => {
    answer('sendTransaction', reply)
    expect(await settle(markClass(quick, 1))).toMatchObject(trouble)
    expect(stub.getTransaction).not.toHaveBeenCalled()
  })
})

// The SDK says "Account not found" for every failure while it looks an account up.
describe.each([['a quick account', quick], ['a passkey account', withPasskey]])('%s that cannot be looked up', (_, person) => {
  beforeEach(() => void answer('getAccountEntry', async () => { throw new Error(`Account not found: ${key.publicKey()}`) }))

  it('is not called gone when only the connection is', async () => {
    answer('getLedgerEntries', lost)
    expect(await settle(leave(person, 1, 0, 0))).toMatchObject({ kind: 'unreachable' })
  })
  it('is called gone when the network does not know it', async () => {
    answer('getLedgerEntries', async () => ({ entries: [], latestLedger: 1 }))
    expect(await settle(leave(person, 1, 0, 0))).toMatchObject({ kind: 'other', reason: 'NoAccount' })
  })
})

describe('a family with a passkey', () => {
  /** The contract needs the family's own approval, which the key that pays the fees cannot give. */
  const wanted = () =>
    new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
        new xdr.SorobanAddressCredentials({
          address: new Address(withPasskey.address).toScAddress(), nonce: 5n, signatureExpirationLedger: 0, signature: scvVoid(),
        }),
      ),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
          new xdr.InvokeContractArgs({ contractAddress: new Address(ROLLCALL_ID).toScAddress(), functionName: 'join', args: [scvU32(1)] }),
        ),
        subInvocations: [],
      }),
    })
  beforeEach(() => {
    class Credential {
      rawId = Buffer.from(passkey.id, 'hex')
      response = { authenticatorData: new Uint8Array(37), clientDataJSON: new Uint8Array(9), signature: sign('sha256', Buffer.from('x'), p256.privateKey) }
    }
    vi.stubGlobal('PublicKeyCredential', Credential)
    vi.stubGlobal('navigator', { credentials: { get: async () => (stages.push('prompt'), new Credential()) } })
    answer('simulateTransaction', async () => (stages.push('dry run'), agreed(money(160), [wanted()])))
  })

  it('is asked to approve between the dry run and the writing', async () => {
    expect(await settle(takeSeat(withPasskey, 1, 0, tell))).toMatchObject({ value: 160n })
    expect(stages).toEqual(['asking', 'dry run', 'approving', 'prompt', 'dry run', 'writing'])
    const [sent] = stub.sendTransaction.mock.calls[0] as unknown as [{ operations: { auth: xdr.SorobanAuthorizationEntry[] }[] }]
    expect(JSON.stringify(sent.operations[0]!.auth[0])).not.toContain('void')
  })
  it('hears the same when the result cannot be seen', async () => {
    answer('getTransaction', lost)
    expect(await settle(takeSeat(withPasskey, 1, 0))).toMatchObject({ kind: 'unknown' })
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it('is not asked a second time when the call collides with another', async () => {
    answer('getTransaction', async () => ({ status: 'FAILED', returnValue: undefined }))
    expect(await settle(takeSeat(withPasskey, 1, 0, tell))).toMatchObject({ kind: 'other', message: expect.stringContaining('Someone else acted') })
    expect(stages.filter((stage) => stage === 'prompt')).toHaveLength(1)
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it('sends nothing when the prompt is closed', async () => {
    vi.stubGlobal('navigator', { credentials: { get: async () => { throw new DOMException('no', 'NotAllowedError') } } })
    expect(await settle(leave(withPasskey, 1, 0, 0, tell))).toMatchObject({ kind: 'other', message: expect.stringMatching(/passkey was not used/) })
    expect(stages).toEqual(['asking', 'dry run', 'approving'])
    expect(stub.sendTransaction).not.toHaveBeenCalled()
  })
})

describe('sending the money home', () => {
  const seats = Array.from({ length: 70 }, (_, n) => n)
  /** Answers each batch by itself, however often it is asked about. */
  const batches = (replies: unknown[]) => {
    const order: string[] = []
    answer('simulateTransaction', async (tx: { operations: { func: unknown }[] }) => {
      const batch = JSON.stringify(tx.operations[0]!.func, (_, v) => (typeof v === 'bigint' ? String(v) : v))
      if (!order.includes(batch)) order.push(batch)
      return replies[order.indexOf(batch)]
    })
  }

  it('says how far it is for every batch', async () => {
    expect(await settle(sendMoneyHome(quick, 1, seats, tell))).toMatchObject({ value: 480n })
    expect(stages).toEqual(['asking', 'writing', 'asking', 'writing', 'asking', 'writing'])
  })
  it('goes on when nobody in one batch can be paid', async () => {
    batches([refusal(113), agreed(money(160)), refusal(113)])
    expect(await settle(sendMoneyHome(quick, 1, seats))).toMatchObject({ value: 160n, hash: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it('says so when that is true of every batch', async () => {
    answer('simulateTransaction', async () => refusal(113))
    expect(await settle(sendMoneyHome(quick, 1, seats))).toMatchObject({ kind: 'refused', reason: 'NothingToReturn' })
    expect(stub.simulateTransaction).toHaveBeenCalledTimes(3)
  })
  it('does not say that nothing was sent after some families were paid', async () => {
    batches([agreed(money(160)), undefined])
    const trouble = (await settle(sendMoneyHome(quick, 1, seats))) as ActionError
    expect(trouble).toMatchObject({ kind: 'other', message: expect.stringMatching(/^Some families have their money by now, and the others do not\. /) })
    expect(stub.sendTransaction).toHaveBeenCalledTimes(1)
  })
  it('stops at any other refusal', async () => {
    answer('simulateTransaction', async () => refusal(110))
    expect(await settle(sendMoneyHome(quick, 1, seats))).toMatchObject({ reason: 'StillRunning' })
    expect(stub.simulateTransaction).toHaveBeenCalledTimes(1)
  })
})

it('lets people try again when play money does not show up, since taking it twice does no harm', async () => {
  answer('getTransaction', nowhere)
  expect(await settle(takeTestMoney(quick))).toMatchObject({ kind: 'unreachable', message: expect.stringMatching(/play money has not arrived/) })
})
