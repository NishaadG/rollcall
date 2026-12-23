import { xdr } from '@stellar/stellar-sdk'
import { ActionError } from './errors'

/** Which passkey to ask for, and how to check it. Neither part is secret: the secret never leaves the device. */
export interface Passkey {
  /** The credential id the browser knows it by, in hex. */
  id: string
  /** The public key, in hex: 65 bytes on the P-256 curve. */
  key: string
}

/** What a passkey signs, in the form the checking contract reads it. */
export interface Approval {
  authenticatorData: Uint8Array
  clientData: Uint8Array
  signature: Uint8Array
}

/** Browsers only offer passkeys on a secure address. */
export const passkeysWork = (): boolean => typeof PublicKeyCredential !== 'undefined'

const hex = (bytes: ArrayBuffer | Uint8Array) => xdr.encodeBytes(new Uint8Array(bytes), 'hex')
const unhex = (text: string) => new Uint8Array(xdr.decodeBytes(text, 'hex'))
const random = () => crypto.getRandomValues(new Uint8Array(32))

const SEED_LENGTH = 32

/**
 * Makes a passkey that the device can find again without being told its id.
 *
 * `seed` is a random number the passkey keeps and hands back each time someone unlocks it. It becomes the key that
 * pays the fees, so the same passkey always leads to the same account, with nothing saved in the browser.
 */
export async function makePasskey(): Promise<Passkey & { seed: Uint8Array }> {
  const seed = random()
  // The name shows up in the device's list of passkeys, so it must not give away the child's.
  const name = `Rollcall seat, ${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`
  const made = await ask(() =>
    navigator.credentials.create({
      publicKey: {
        rp: { name: 'Rollcall' },
        user: { id: seed, name, displayName: name },
        challenge: random(),
        // P-256, the only kind of passkey a Stellar contract can check.
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
      },
    }),
  )
  const key = await rawKey((made.response as AuthenticatorAttestationResponse).getPublicKey())
  return { id: hex(made.rawId), key: hex(key), seed }
}

/** Lets the person pick any passkey they made here, and gives back what `makePasskey` put in it. */
export async function findPasskey(): Promise<{ id: string; seed: Uint8Array }> {
  const { rawId, response } = await assertion(random(), [])
  const seed = new Uint8Array(response.userHandle ?? [])
  if (seed.length !== SEED_LENGTH) throw new ActionError('That passkey was not made here. Pick the one called “Rollcall seat”.')
  return { id: hex(rawId), seed }
}

/** Has the person approve exactly this 32-byte message with exactly this passkey. */
export async function approveWith(id: string, message: Uint8Array): Promise<Approval> {
  const { response } = await assertion(message, [{ type: 'public-key', id: unhex(id) }])
  return {
    authenticatorData: new Uint8Array(response.authenticatorData),
    clientData: new Uint8Array(response.clientDataJSON),
    signature: plainSignature(new Uint8Array(response.signature)),
  }
}

async function assertion(message: Uint8Array, allowCredentials: PublicKeyCredentialDescriptor[]) {
  const challenge = new Uint8Array(message)
  const used = await ask(() =>
    navigator.credentials.get({ publicKey: { challenge, allowCredentials, userVerification: 'required' } }),
  )
  return { rawId: used.rawId, response: used.response as AuthenticatorAssertionResponse }
}

async function ask(asking: () => Promise<Credential | null>): Promise<PublicKeyCredential> {
  try {
    const answer = await asking()
    if (answer instanceof PublicKeyCredential) return answer
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ''
    if (name === 'SecurityError') throw new ActionError('Passkeys do not work at this web address. Use the quick test account.')
    if (name !== 'NotAllowedError' && name !== 'AbortError') {
      throw new ActionError('This device cannot make the kind of passkey this needs. Use the quick test account.')
    }
  }
  // Browsers give the same answer for a wrong passkey, a cancelled one and one that took too long.
  throw new ActionError('The passkey was not used, so nothing was changed. Try again when you are ready.')
}

/** Browsers wrap the public key in a longer format. Reading it this way also proves that it is a real P-256 key. */
async function rawKey(wrapped: ArrayBuffer | null): Promise<ArrayBuffer> {
  if (!wrapped) throw new ActionError('This browser did not share the passkey’s public key. Use the quick test account.')
  const key = await crypto.subtle.importKey('spki', wrapped, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify'])
  return crypto.subtle.exportKey('raw', key)
}

/** The number of points on the P-256 curve. */
const ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n

/**
 * Devices send a signature as two numbers in the DER format. Stellar wants them as two plain 32-byte numbers, with the
 * second in the lower half of its range: both halves are valid, so allowing one stops a signature having two forms.
 */
export function plainSignature(der: Uint8Array): Uint8Array {
  const bad = () => new ActionError('The passkey sent a signature that cannot be read. Try again.')
  let at = 0
  const take = (tag: number): Uint8Array => {
    const [found, length] = [der[at], der[at + 1]]
    if (found !== tag || length === undefined || length > 127 || at + 2 + length > der.length) throw bad()
    const part = der.subarray(at + 2, at + 2 + length)
    at += tag === 0x30 ? 2 : 2 + length
    return part
  }
  const whole = take(0x30)
  const [r, s] = [take(0x02), take(0x02)].map((part) => BigInt(`0x${hex(part) || '0'}`)) as [bigint, bigint]
  if (at !== der.length || whole.length !== der.length - 2 || r < 1n || r >= ORDER || s < 1n || s >= ORDER) throw bad()
  const low = s > ORDER / 2n ? ORDER - s : s
  return unhex([r, low].map((n) => n.toString(16).padStart(64, '0')).join(''))
}
