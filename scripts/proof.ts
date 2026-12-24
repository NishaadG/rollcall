/**
 * Runs three courses on Stellar's test network with new accounts, checks every balance, and writes the transactions to
 * `docs/proof.json` and the README. It uses the same code as the website. Takes about two minutes: `npm run proof`.
 */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Asset } from '@stellar/stellar-sdk'
import { collect, type Done, leave, markClass, openCourse, removeSeat, sendMoneyHome, stopCourse, takeSeat, takeTestMoney } from '../src/chain/act'
import { Client } from '../src/chain/contract.gen'
import { ActionError } from '../src/chain/errors'
import { Client as Money } from '../src/chain/money.gen'
import { FLOORS, MONEY_ID, NETWORK, PASSPHRASE, ROLLCALL_ID, server, txLink } from '../src/chain/network'
import { newPerson, type Person } from '../src/chain/people'
import { readBalance, readClock, readCourse } from '../src/chain/read'
import { nextClassAt, objectionsEnd, phase, silentAfter } from '../src/lib/register'
import { dollars } from '../src/lib/words'

const FEE = 200_000_000n
const CLASSES = 8
const terms = { name: 'Piano for beginners', fee: FEE, classes: CLASSES, seats: 4, gap: 5, objection: 40, silence: 60 }

interface Step { what: string; hash: string; link: string }
interface Refusal { what: string; reason: string }

/** Writes down what one course did, and what the contract refused to do. */
function newRecord() {
  const steps: Step[] = []
  const refusals: Refusal[] = []
  async function step<T>(what: string, doing: Promise<Done<T>>): Promise<T> {
    const { value, hash } = await doing
    steps.push({ what, hash, link: txLink(hash) })
    console.log(`ok  ${what}\n    ${txLink(hash)}`)
    return value
  }
  async function refused(what: string, reason: string, doing: Promise<unknown>): Promise<void> {
    const error = await doing.then(() => undefined, (e: unknown) => e)
    assert(error instanceof ActionError && error.reason === reason, `${what}: expected ${reason}, got ${error}`)
    refusals.push({ what, reason })
    console.log(`ok  refused: ${what} (${reason})`)
  }
  return { steps, refusals, step, refused }
}

/** Waits for the network's clock, not this computer's. */
async function until(time: number): Promise<void> {
  while ((await readClock()) < time) await new Promise((done) => setTimeout(done, 2_000))
}

/** New accounts for some families, with a way to ask how much each has spent. */
async function families<const Names extends readonly string[]>(...names: Names) {
  const people = await Promise.all(names.map((name) => newPerson(name, 'family')))
  await Promise.all(people.map(takeTestMoney))
  const start = await Promise.all(people.map(({ address }) => readBalance(address)))
  const spent = () => Promise.all(people.map(async ({ address }, i) => start[i]! - (await readBalance(address))))
  return { people: people as { [N in keyof Names]: Person }, spent }
}

/** The school teaches one class, invents another and goes silent. */
async function silentCourse() {
  const { steps, refusals, step, refused } = newRecord()
  const [school, stranger, { people, spent }] = await Promise.all([
    newPerson('School', 'school'),
    newPerson('Stranger', 'visitor'),
    families('Ada', 'Ben', 'Cleo'),
  ])
  const [, ben] = people

  const id = await step(
    `The school opens a course of ${CLASSES} classes at ${dollars(FEE)} each`,
    openCourse(school, { ...terms, starts: await readClock() }),
  )
  await Promise.all(people.map((f, seat) => step(`${f.name}'s family pays for all ${CLASSES} classes`, takeSeat(f, id, seat))))
  assert.deepEqual(await spent(), [FEE * 8n, FEE * 8n, FEE * 8n])
  assert((await readBalance(ROLLCALL_ID)) >= FEE * 24n)
  assert.equal(await readBalance(school.address), 0n)

  await step('The school marks class 1', markClass(school, id))
  await refused('the school collects before families had time to object', 'NothingToCollect', collect(school, id))
  await until(nextClassAt((await readCourse(id)).course))
  await step('The school marks class 2, which did not happen', markClass(school, id))
  await step("Ben's family says class 2 did not happen, and leaves with that fee and every unused one", leave(ben, id, 1, 1))
  await refused("Ben's family comes back for more free classes", 'AlreadyJoined', takeSeat(ben, id, 3))
  assert.deepEqual(await spent(), [FEE * 8n, FEE, FEE * 8n])

  await refused('someone sends the money home while the course is running', 'StillRunning', sendMoneyHome(stranger, id, [0, 2]))
  await until(silentAfter((await readCourse(id)).course) + 1)
  const quiet = await readCourse(id)
  assert.equal(phase(quiet.course, quiet.now), 'silent')
  await refused('the school marks another class after going silent', 'CourseOver', markClass(school, id))
  await refused('the school says it ended the course properly after going silent', 'CourseOver', stopCourse(school, id))
  await step('The school went silent, so a stranger sends the unused money home', sendMoneyHome(stranger, id, [0, 1, 2]))
  assert.deepEqual(await spent(), [FEE * 2n, FEE, FEE * 2n])
  assert.equal(await readBalance(stranger.address), 0n)

  await step('The school collects the fees it earned', collect(school, id))
  assert.equal(await readBalance(school.address), FEE * 5n)
  const { course } = await readCourse(id)
  assert.deepEqual([course.held, course.disputed, course.removed, course.seats, course.earned], [2, 1, 0, 0, 0n])
  return { id, steps, refusals }
}

/** The school ends one seat, then ends the course early. */
async function stoppedCourse() {
  const { steps, refusals, step, refused } = newRecord()
  const [school, stranger, { people, spent }] = await Promise.all([
    newPerson('School', 'school'),
    newPerson('Stranger', 'visitor'),
    families('Dev', 'Eva'),
  ])
  const [dev, eva] = people

  const id = await step('Another school opens a course', openCourse(school, { ...terms, name: 'Chess club', starts: await readClock() }))
  await Promise.all(people.map((f, seat) => step(`${f.name}'s family pays for all ${CLASSES} classes`, takeSeat(f, id, seat))))
  await step('The school marks class 1', markClass(school, id))
  await refused('the school ends a seat, but names the wrong family', 'SeatEnded', removeSeat(school, id, 0, eva.address))
  await step("The school ends Dev's seat, and has to return everything that is not final", removeSeat(school, id, 0, dev.address))
  assert.deepEqual(await spent(), [0n, FEE * 8n])

  await step('The school ends the course early', stopCourse(school, id))
  await refused('someone sends the money home while the last class can be objected to', 'FamilyCanStillObject', sendMoneyHome(stranger, id, [1]))
  await until(objectionsEnd((await readCourse(id)).course))
  await step('A stranger sends the unused money home', sendMoneyHome(stranger, id, [0, 1]))
  assert.deepEqual(await spent(), [0n, FEE])
  await step('The school collects the one fee it earned', collect(school, id))
  assert.equal(await readBalance(school.address), FEE)
  const { course } = await readCourse(id)
  assert.deepEqual([course.held, course.disputed, course.removed, course.seats, course.stopped], [1, 0, 1, 0, true])
  return { id, steps, refusals }
}

/**
 * The same contract, paid in the network's own XLM instead of our play money. It goes through the contract that is built
 * into Stellar for its assets. Every account also pays its network fees in XLM, so those are looked up and counted too.
 * Most are below 0.2 XLM. The first call to a new contract also pays rent for storing it, which was 35 XLM for this one.
 */
async function xlmCourse() {
  const { steps, refusals, step } = newRecord()
  const token = Asset.native().contractId(PASSPHRASE)
  const xlm = new Money({ ...NETWORK, contractId: token })
  const has = async ({ address }: Person) => (await xlm.balance({ id: address })).result
  const everyone = await Promise.all([
    newPerson('School', 'school'), newPerson('Fay', 'family'), newPerson('Gus', 'family'), newPerson('Stranger', 'visitor'),
  ])
  const [school, fay, gus, stranger] = everyone
  const start = await Promise.all(everyone.map(has))
  const networkFees = new Map(everyone.map((person) => [person, 0n]))
  async function by<T>(person: Person, doing: Promise<Done<T>>): Promise<Done<T>> {
    const done = await doing
    const sent = await server.getTransaction(done.hash)
    assert('resultXdr' in sent, `the network does not know ${done.hash}`)
    networkFees.set(person, networkFees.get(person)! + sent.resultXdr.feeCharged)
    return done
  }
  const changed = async (classFees: number[]) => {
    const expected = everyone.map((person, i) => start[i]! + FEE * BigInt(classFees[i]!) - networkFees.get(person)!)
    assert.deepEqual(await Promise.all(everyone.map(has)), expected)
  }

  const id = await step('A school opens a course of 8 classes at 20 XLM each', by(school, openCourse(school, { ...terms, name: 'Paid in XLM', token, starts: await readClock() })))
  await Promise.all([fay, gus].map((f, seat) => step(`${f.name}'s family pays 160 XLM for all ${CLASSES} classes`, by(f, takeSeat(f, id, seat)))))
  await changed([0, -8, -8, 0])
  await step('The school marks class 1', by(school, markClass(school, id)))
  await until(nextClassAt((await readCourse(id)).course))
  await step('The school marks class 2, which did not happen', by(school, markClass(school, id)))
  assert.equal(await step("Gus's family says so, and 140 XLM comes back", by(gus, leave(gus, id, 1, 1))), FEE * 7n)
  await step('The school ends the course early', by(school, stopCourse(school, id)))
  await until(objectionsEnd((await readCourse(id)).course))
  assert.equal(await step("A stranger sends Fay's family its unused 120 XLM", by(stranger, sendMoneyHome(stranger, id, [0, 1]))), FEE * 6n)
  assert.equal(await step('The school collects the 60 XLM it earned', by(school, collect(school, id))), FEE * 3n)
  await changed([3, -2, -1, 0])
  return { id, steps, refusals }
}

const { result: floors } = await new Client({ ...NETWORK, contractId: ROLLCALL_ID }).floors()
assert.deepEqual({ gap: Number(floors.gap), objection: Number(floors.objection) }, FLOORS, 'the site knows the shortest times this contract accepts')

const [silent, stopped, xlm] = await Promise.all([silentCourse(), stoppedCourse(), xlmCourse()])
console.log(`\nEvery balance matches. In the first course families paid ${dollars(FEE * 5n)} for classes, and the school received ${dollars(FEE * 5n)}.`)

const written = ({ id, steps, refusals }: typeof silent) => ({ course: id, steps, refusals })
mkdirSync('docs', { recursive: true })
writeFileSync(
  'docs/proof.json',
  `${JSON.stringify({ network: 'testnet', ranAt: new Date().toISOString(), rollcall: ROLLCALL_ID, money: MONEY_ID, ...written(silent), stopped: written(stopped), xlm: written(xlm) }, null, 2)}\n`,
)

const table = (title: string, steps: Step[]) => [
  `| ${title} | Transaction |`,
  '|---|---|',
  ...steps.map(({ what, hash, link }) => `| ${what} | [${hash.slice(0, 8)}](${link}) |`),
].join('\n')
const tables = `${table('A school that goes silent', silent.steps)}\n\n${table('A school that ends a seat, then the course', stopped.steps)}\n\n${table('The same contract, paid in test XLM', xlm.steps)}`
const readme = readFileSync('README.md', 'utf8')
const filled = readme.replace(/(<!-- proof -->\r?\n)[^]*?(<!-- \/proof -->)/, (_, open, close) => `${open}${tables}\n${close}`)
assert(filled.includes(tables), 'README.md has lost its proof markers')
writeFileSync('README.md', filled)
