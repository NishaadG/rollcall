import { rpc } from '@stellar/stellar-sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Client, Errors } from '../src/chain/contract.gen'
import { ActionError, explain, refusedByResult } from '../src/chain/errors'
import { PASSPHRASE, ROLLCALL_ID, RPC_URL } from '../src/chain/network'

const network = { networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL }
const cases = new Client({ ...network, contractId: ROLLCALL_ID }).spec.errorCases()
const failed = (what: string) => new Error(`Transaction simulation failed: "HostError: Error(${what})\n\nEvent log (newest first):\n   0: Error(Contract, #104)"`)

afterEach(() => void vi.unstubAllGlobals())

describe('a refusal by the contract', () => {
  it.each(Object.entries(Errors).map(([code, { message }]) => [Number(code), message]))('%i is %s, in words of its own', (code, name) => {
    const shown = explain(failed(`Contract, #${code}`))
    expect(shown).toMatchObject({ kind: 'refused', reason: name, code })
    expect(shown.message).not.toBe(name)
    expect(shown.message).not.toMatch(/centre/i)
  })
  it('is recognised by the comment in the contract too, which is all the SDK gives with a result', () => {
    expect(cases).toHaveLength(Object.keys(Errors).length)
    for (const { doc, name, value } of cases) {
      expect(refusedByResult({ message: String(doc) })).toEqual(explain(failed(`Contract, #${value}`)))
      expect(refusedByResult({ message: String(doc) }).reason).toBe(String(name))
    }
  })
  it('has words for the test money running out', () => {
    expect(explain(failed('Contract, #202'))).toMatchObject({ kind: 'refused', reason: 'NotEnough', code: 202 })
  })
  it('is not read out of the log of another failure', () => {
    expect(explain(failed('Auth, InvalidAction'))).toMatchObject({ kind: 'other', reason: undefined })
    expect(explain(failed('Budget, ExceededLimit'))).toMatchObject({ kind: 'other', reason: undefined })
  })
})

describe('a lost connection', () => {
  const ask = () => new rpc.Server(RPC_URL).getLatestLedger().then(() => { throw new Error('it answered') }, explain)
  const lost = { kind: 'unreachable', reason: undefined, code: undefined, message: expect.stringContaining('did not answer') }

  it('is never blamed on the contract', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    expect(await ask()).toMatchObject(lost)
    for (const status of [429, 502, 503, 504]) {
      vi.stubGlobal('fetch', async () => new Response('busy', { status }))
      expect(await ask()).toMatchObject(lost)
    }
    for (const said of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed', 'timeout of 15000 ms exceeded']) {
      expect(explain(new TypeError(said))).toMatchObject(lost)
    }
  })
  it('includes trouble inside the network, which arrives as a plain object', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32603, message: 'internal error' } }))
    expect(await ask()).toMatchObject(lost)
  })
  it('is not suspected every time a message has "network" or "502" in it', () => {
    expect(explain(new TypeError("Cannot read properties of undefined (reading 'network')")).kind).toBe('other')
    expect(explain(new Error('Seat 502 is odd')).kind).toBe('other')
  })
})

describe('other trouble', () => {
  it('shows what the network said, when it refuses the question itself', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'limit must not exceed 10000' } }))
    const shown = await new rpc.Server(RPC_URL).getLatestLedger().catch(explain)
    expect(shown).toMatchObject({ kind: 'other', message: 'Something went wrong: limit must not exceed 10000' })
  })
  it('explains a test network that was cleared', () => {
    const shown = explain(new Error('Transaction simulation failed: "HostError: Error(Storage, MissingValue)"'))
    expect(shown).toMatchObject({ kind: 'other', reason: 'Reset' })
    expect(shown.message).toMatch(/clears that network a few times a year/)
  })
  it('passes on what was already explained', () => {
    const known = new ActionError('Busy.', 'unreachable')
    expect(explain(known)).toBe(known)
    expect(known).toMatchObject({ name: 'ActionError', message: 'Busy.', kind: 'unreachable' })
  })
})
