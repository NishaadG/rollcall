/**
 * Holds a seat with a passkey on Stellar's test network, in a real browser with a pretend fingerprint reader. The
 * browser is then wiped, the seat is found again with the passkey alone, and the refund is checked. After that it tries
 * to get at the money without the passkey. The transactions go to `docs/passkey-proof.json`. Takes about three minutes.
 *
 * `npm run proof:passkey` starts the site by itself and uses the Chrome on this computer. For another Chromium, give its
 * path in CHROME. For pictures of every step, give a folder in SHOTS.
 */
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const { CHROME, SHOTS } = process.env

const DOLLAR = 10_000_000n
const START = 10_000n * DOLLAR
const LINK = 'https://stellar.expert/explorer/testnet/tx/'

const steps = []
const refusals = []
const done = (what, hash) => {
  if (hash) steps.push({ what, hash, link: LINK + hash })
  console.log(`ok  ${what}${hash ? `\n    ${LINK}${hash}` : ''}`)
}

// The page must not reload when this run saves its result. A passkey also needs the name localhost, not a number.
const site = await createServer({ logLevel: 'error', server: { host: 'localhost', port: 5199, hmr: false, watch: null } })
await site.listen()
const SITE = site.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : { channel: 'chrome' })
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 1100 } })).newPage()
  page.setDefaultTimeout(90_000)
  const troubles = []
  page.on('pageerror', (error) => troubles.push(error.message))
  const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })

  // A pretend device that stores passkeys and always recognises the finger.
  const device = await page.context().newCDPSession(page)
  await device.send('WebAuthn.enable')
  const { authenticatorId } = await device.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  })
  const passkeys = async () => (await device.send('WebAuthn.getCredentials', { authenticatorId })).credentials
  const keepOnly = async (credential) => {
    await device.send('WebAuthn.clearCredentials', { authenticatorId })
    await device.send('WebAuthn.addCredential', { authenticatorId, credential })
  }

  /** Runs the site's own code inside the page. */
  const inPage = (work, arg) => page.evaluate(work, arg)
  const balance = async (address) =>
    BigInt(await inPage(async (a) => String(await (await import('/src/chain/read.ts')).readBalance(a)), address))

  await page.goto(SITE)
  const { school, course, hash: opened } = await inPage(async () => {
    const { newPerson } = await import('/src/chain/people.ts')
    const { openCourse } = await import('/src/chain/act.ts')
    const school = await newPerson('School', 'school')
    const starts = Math.floor(Date.now() / 1000)
    const terms = { name: 'Piano for beginners', fee: 200_000_000n, classes: 8, seats: 4, starts, gap: 5, objection: 40, silence: 86_400 }
    const { value, hash } = await openCourse(school, terms)
    return { school, course: value, hash }
  })
  done(`The school opens course ${course}: 8 classes at $20`, opened)

  // Take a seat, by pressing what a family would press.
  const proofOf = async (line) => (await page.locator('.history li', { hasText: line }).first().locator('a').getAttribute('href')).split('/').pop()
  await page.goto(`${SITE}/#/course/${course}`)
  await page.getByLabel('Use this device’s passkey').check()
  await page.getByLabel('Child’s name').fill('Ada')
  await shot('1-choose')
  await page.getByRole('button', { name: 'Make a passkey' }).click()
  await page.getByText('Ada’s account is open').waitFor()
  await shot('2-ready')
  const saved = () => inPage(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => key.startsWith('rollcall.people'))) ?? '[]'))
  const [ada] = await saved()
  assert(ada.address.startsWith('C') && ada.passkey, 'the account is a contract with a passkey')
  assert.equal(await balance(ada.address), START)
  done(`Ada's family makes a passkey, and its account ${ada.address} holds $10,000`)
  await page.getByRole('button', { name: 'Pay $160 for 8 classes' }).click()
  await page.getByText('You are Ada’s parent').waitFor()
  assert.equal(await balance(ada.address), START - 160n * DOLLAR)
  await page.locator('.history li', { hasText: 'Ada: paid $160' }).waitFor()
  done("Ada's family pays $160, approved with the passkey", await proofOf('Ada: paid $160'))
  await shot('3-seated')
  const [adasPasskey] = await passkeys()

  // Somebody else's passkey, made the same way.
  const eve = await inPage(async () => (await import('/src/chain/people.ts')).newPasskeyFamily('Eve'))
  const evesPasskey = (await passkeys()).find((one) => one.credentialId !== adasPasskey.credentialId)
  await keepOnly(adasPasskey)
  await device.send('WebAuthn.addCredential', { authenticatorId, credential: evesPasskey })

  const attacks = await inPage(attack, { ada, eve })
  for (const { what, says, hash } of attacks.refused) {
    refusals.push({ what, says, ...(hash && { hash, link: LINK + hash }) })
    console.log(`ok  refused: ${what} (${says})${hash ? `\n    ${LINK}${hash}` : ''}`)
  }
  done("Ada's family sends $1 to Eve, approved with the passkey, to have an approval to steal", attacks.sent)
  assert.equal(await balance(ada.address), START - 161n * DOLLAR, 'only the approved $1 left the account')

  // Wipe the browser. Nothing about Ada is left in it.
  const forget = async () => {
    await inPage(() => localStorage.clear())
    await page.reload()
    await page.getByRole('button', { name: 'I have used a passkey here before' }).click()
    assert.deepEqual(await saved(), [])
    assert.equal(await page.getByText('You are Ada’s parent').count(), 0)
  }
  await forget()
  await keepOnly(evesPasskey)
  await page.getByRole('button', { name: 'Find it with my passkey' }).click()
  await page.getByText('It holds no seat in this course').waitFor()
  await shot('4-wrong-passkey')
  done("The browser is wiped, and Eve's passkey does not find Ada's seat")

  await forget()
  await keepOnly(adasPasskey)
  await page.getByLabel('Child’s name', { exact: false }).last().fill('Ada')
  await shot('5-find')
  await page.getByRole('button', { name: 'Find it with my passkey' }).click()
  await page.getByText('You are Ada’s parent').waitFor()
  assert.deepEqual(await saved(), [ada], 'the same account came back, exactly')
  await shot('6-found')
  done(`The browser is wiped again, and Ada's passkey alone finds ${ada.address}`)

  // One class is held, and then the family leaves with the rest.
  const marked = await inPage(async ({ school, course }) => (await import('/src/chain/act.ts')).markClass(school, course), { school, course })
  done('The school marks class 1', marked.hash)
  await page.getByText('Class 1 marked for 1 family', { exact: true }).waitFor()
  // The record and the register are read apart. If the register came second, the form would rightly ask again.
  await page.getByText('$140 of what you paid is still yours').waitFor()
  await page.getByRole('button', { name: 'Leave, or say a class did not happen' }).click()
  await page.getByRole('button', { name: 'Leave and take $140 back' }).click()
  await page.locator('.history li', { hasText: 'Ada: got $140 back' }).waitFor()
  done("Ada's family leaves, approved with the passkey, and $140 comes back", await proofOf('Ada: got $140 back'))
  assert.equal(await balance(ada.address), START - 21n * DOLLAR, 'paid $20 for one class and sent $1 to Eve')
  await shot('7-left')

  await forget()
  await page.getByRole('button', { name: 'Find it with my passkey' }).click()
  await page.getByText('Your seat here has ended, and $140 went back to your account').waitFor()
  await shot('8-ended')
  done('Wiped once more, the passkey still finds the account and what became of the seat')
  assert.deepEqual(troubles, [], 'the page had no errors')

  mkdirSync('docs', { recursive: true })
  const proof = { network: 'testnet', ranAt: new Date().toISOString(), course, account: ada.address, steps, refusals }
  writeFileSync('docs/passkey-proof.json', `${JSON.stringify(proof, null, 2)}\n`)
  console.log(`\nEvery balance matches, and all ${refusals.length} attempts without the right passkey were refused.`)
} finally {
  await browser.close()
  await site.close()
}

/** Runs in the page. Tries to spend Ada's money in every way that does not have her passkey approve that very payment. */
async function attack({ ada, eve }) {
  const { approve, openAccount } = await import('/src/chain/account.ts')
  const { plainSignature } = await import('/src/chain/passkey.ts')
  const { MONEY_ID, PASSPHRASE, RPC_URL } = await import('/src/chain/network.ts')
  const { Address, authorizeEntry, Client, contract, Keypair, scValToNative, xdr } = await import('/src/chain/money.gen.ts')
  const payer = Keypair.fromSecret(ada.secret)
  const money = new Client({
    contractId: MONEY_ID, networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL, publicKey: payer.publicKey(),
    ...contract.basicNodeSigner(payer, PASSPHRASE),
  })
  const DOLLAR = 10_000_000n
  const pay = (dollars) => money.transfer({ from: ada.address, to: eve.address, amount: dollars * DOLLAR })
  const authOf = (tx) => tx.built.operations[0].auth

  // Every approval passes through here, so each attack can change it on the way.
  const honest = navigator.credentials.get.bind(navigator.credentials)
  let last
  const meddle = (change = (r) => r) => {
    navigator.credentials.get = async (options) => {
      const { rawId, response: r } = await honest(options)
      const bytes = (part) => new Uint8Array(part)
      last = { authenticatorData: bytes(r.authenticatorData), clientDataJSON: bytes(r.clientDataJSON), signature: bytes(r.signature) }
      return Object.create(PublicKeyCredential.prototype, { rawId: { value: rawId }, response: { value: change({ ...last }) } })
    }
  }

  /** The contracts' own numbers for each reason. From OpenZeppelin's `WebAuthnError` and `SmartAccountError`. */
  const NOT_FOR_APPROVING = '#3113)', NOT_THIS_CALL = '#3114)', NOBODY_THERE = '#3116)', NOT_CHECKED = '#3117)', NOT_THE_OWNER = '#3002)'
  const BAD_SIGNATURE = 'failed secp256r1 verification'

  const refused = []
  /** Refused is not enough. It has to be refused for the reason this attack should fail, or the attack proves nothing. */
  const check = (what, because, tx) => {
    if (!tx.simulation.error) throw new Error(`NOT REFUSED: ${what}`)
    const said = [tx.simulation.error, ...tx.simulation.events.map((event) => JSON.stringify(plain(event), (_, x) => (typeof x === 'bigint' ? String(x) : x)))].join('\n')
    if (!said.includes(because)) throw new Error(`Refused for another reason: ${what}\n${said}`)
    refused.push({ what, says: because.startsWith('#') ? `contract error ${because.slice(1, -1)}` : because })
  }
  const plain = ({ event }) => {
    const { topics, data } = event.body.value
    const text = (value) => value.type === 'scvError' ? `Error(${value.error.type}, #${value.error.value})` : value.type === 'scvVec' ? value.vec.map(text) : scValToNative(value)
    return [...topics, data].map(text)
  }
  const attempt = async (what, because, passkey, change) => {
    meddle(change)
    const tx = await pay(100n)
    await approve(tx, ada.address, passkey)
    check(what, because, tx)
  }

  // One honest payment, so there is a real approval to steal.
  meddle()
  const first = await pay(1n)
  await approve(first, ada.address, ada.passkey)
  const [used] = authOf(first)
  const stolen = last
  const sent = (await first.signAndSend()).sendTransactionResponse.hash

  const again = await pay(1n)
  authOf(again)[0] = used
  await again.simulate()
  check('the same approval is sent a second time', 'nonce already exists', again)

  const flags = (clear) => (r) => ({ ...r, authenticatorData: r.authenticatorData.with(32, r.authenticatorData[32] & ~clear) })
  const client = (from, to) => (r) => ({ ...r, clientDataJSON: new TextEncoder().encode(new TextDecoder().decode(r.clientDataJSON).replace(from, to)) })
  await attempt('an old approval of $1 is used to send $100', NOT_THIS_CALL, ada.passkey, () => stolen)
  await attempt("another passkey signs in Ada's name", BAD_SIGNATURE, { id: eve.passkey.id, key: ada.passkey.key })
  await attempt("another passkey signs in its own name for Ada's account", NOT_THE_OWNER, eve.passkey)
  await attempt('the device did not check whose finger it was', NOT_CHECKED, ada.passkey, flags(0x04))
  await attempt('nobody touched the device', NOBODY_THERE, ada.passkey, flags(0x01))
  await attempt('the signature was for making a passkey, not for approving', NOT_FOR_APPROVING, ada.passkey, client('webauthn.get', 'webauthn.create'))
  await attempt('the approval was changed to name another website', BAD_SIGNATURE, ada.passkey, client('http://', 'https://'))

  const { scvAddress, scvBytes, scvMap, scvSymbol, scvU32, scvVec } = xdr.ScVal
  const field = (key, val) => new xdr.ScMapEntry({ key, val })
  const alone = await pay(100n)
  await alone.signAuthEntries({
    address: ada.address,
    authorizeEntry: (entry, _signer, until, passphrase) =>
      authorizeEntry(entry, async (_preimage, payload) => {
        const signer = scvVec([scvSymbol('Delegated'), scvAddress(new Address(payer.publicKey()).toScAddress())])
        return { signatureScVal: scvMap([
          field(scvSymbol('context_rule_ids'), scvVec([scvU32(0)])),
          field(scvSymbol('signers'), scvMap([field(signer, scvBytes(payer.sign(payload)))])),
        ]) }
      }, until, passphrase),
  })
  await alone.simulate()
  check('the key that pays the fees signs by itself', NOT_THE_OWNER, alone)

  const takeover = await openAccount(payer, { id: ada.passkey.id, key: eve.passkey.key }).then(() => undefined, (e) => e)
  if (!takeover) throw new Error('NOT REFUSED: takeover')
  refused.push({ what: 'the key that pays the fees opens the account again with another owner', says: takeover.message.match(/Error\(Storage, ExistingValue\)/)[0] })

  // The network checks a call before it is sent, so everything above cost nothing. This one is pushed through anyway.
  meddle()
  const forced = await pay(100n)
  await approve(forced, ada.address, ada.passkey)
  const [entry] = authOf(forced)
  const bytes = entry.toXdr()
  const signature = plainSignature(last.signature)
  const at = bytes.findIndex((_, i) => signature.every((byte, n) => bytes[i + n] === byte))
  if (at < 0) throw new Error('the signature was not where it should be')
  bytes[at + 63] ^= 1
  authOf(forced)[0] = xdr.SorobanAuthorizationEntry.fromXdr(bytes)
  const result = await forced.signAndSend()
  const { status } = result.getTransactionResponse
  if (status !== 'FAILED') throw new Error(`NOT REFUSED: forced (${status})`)
  refused.push({ what: 'one bit of the signature is wrong, and the payment is sent regardless', says: 'failed on the network', hash: result.sendTransactionResponse.hash })

  navigator.credentials.get = honest
  return { refused, sent }
}
