import { createPublicKey, createVerify, generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { accountAddress, messageFor } from '../src/chain/account'
import { explain } from '../src/chain/errors'
import { passkeysWork, plainSignature } from '../src/chain/passkey'

const HALF = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n / 2n
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')
const bytes = (length: number, from: number) => Uint8Array.from({ length }, (_, i) => (i * 7 + from) & 255)

describe('a passkey signature', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const message = Buffer.from('leave the course')
  const signed = () => new Uint8Array(sign('sha256', message, privateKey))
  const holds = (signature: Uint8Array) =>
    createVerify('sha256').update(message).verify({ key: createPublicKey(publicKey.export({ type: 'spki', format: 'pem' })), dsaEncoding: 'ieee-p1363' }, signature)

  it('still holds in the form Stellar wants, whatever the device sent', () => {
    // Enough of them to meet short numbers, and both halves of the second one.
    for (let i = 0; i < 400; i++) {
      const plain = plainSignature(signed())
      expect(plain).toHaveLength(64)
      expect(BigInt(`0x${hex(plain.subarray(32))}`) <= HALF).toBe(true)
      expect(holds(plain)).toBe(true)
    }
  })
  it('is refused when it is cut short, too long or not a signature', () => {
    const good = signed()
    const broken = [new Uint8Array(), good.subarray(0, -1), Uint8Array.of(...good, 0), good.with(0, 0x31), good.with(1, 0x81), good.with(3, 90), Uint8Array.of(0x30, 6, 2, 1, 0, 2, 1, 1)]
    for (const der of broken) expect(() => plainSignature(der)).toThrow('cannot be read')
  })
})

/** The expected values come from another program that does the same: `smart-account-kit` 0.11.1, from Stellar's own repository. */
describe('a passkey account', () => {
  const opener = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7'
  const address = 'CADMGO3WQS2XX6PVXKUAZPMKYVB654SYRXEQS3N4QCR4WSMU34ICP442'

  it('is where the network will put it', () => {
    expect(accountAddress(opener, hex(bytes(32, 3)))).toBe(address)
  })
  it('is somewhere else for another passkey or another opener', () => {
    expect(accountAddress(opener, hex(bytes(32, 4)))).not.toBe(address)
    expect(accountAddress('GAAH4OT36RRCCAGKARGPN2HLHT2NOBVFHO4GUHA6CF7UKQ4MMV24WQ4N', hex(bytes(32, 3)))).not.toBe(address)
  })
  it('has the passkey sign the message its contract will check', () => {
    expect(hex(messageFor(address, bytes(32, 9), [0, 0]))).toBe('76f5bacb0f45ba84a055b6d2768f07dcf09a0afe1b357f7fe24fb2357d781dc4')
  })
})

describe('without a passkey', () => {
  it('is not offered where the browser has none', () => expect(passkeysWork()).toBe(false))
  it('says so when the network refuses an approval', () => {
    const said = 'Transaction simulation failed: "HostError: Error(Auth, InvalidAction)\n\nEvent log (newest first): Error(Contract, #3114) failed network"'
    expect(explain(new Error(said)).message).toMatch(/did not accept that approval/)
  })
})
