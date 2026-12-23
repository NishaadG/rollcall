/**
 * Runs the whole story on Stellar's test network with new accounts, checks every balance, and writes the transactions
 * to `docs/proof.json` and the README. It uses the same code as the website. Takes about two minutes: `npm run proof`.
 */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { collect, type Done, leave, markClass, openCourse, sendMoneyHome, takeSeat, takeTestMoney } from '../src/chain/act'
import { ActionError } from '../src/chain/errors'
import { MONEY_ID, ROLLCALL_ID, txLink } from '../src/chain/network'
import { newPerson } from '../src/chain/people'
import { readBalance, readCourse } from '../src/chain/read'
import { nextClassAt, phase, silentAfter } from '../src/lib/register'
import { dollars } from '../src/lib/words'

const FEE = 200_000_000n
const CLASSES = 8

const steps: { what: string; hash: string; link: string }[] = []
const refusals: { what: string; reason: string }[] = []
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

/** Waits for the network's clock, not this computer's. */
async function until(course: number, ready: (now: number) => boolean): Promise<void> {
  while (!ready((await readCourse(course)).now)) await new Promise((done) => setTimeout(done, 2_000))
}

const [school, ada, ben, cleo, stranger] = await Promise.all([
  newPerson('School', 'centre'),
  newPerson('Ada', 'family'),
  newPerson('Ben', 'family'),
  newPerson('Cleo', 'family'),
  newPerson('Stranger', 'visitor'),
])
const families = [ada, ben, cleo]
await Promise.all(families.map(takeTestMoney))
const start = await Promise.all(families.map((f) => readBalance(f.address)))
const spent = async () => Promise.all(families.map(async (f, i) => start[i]! - (await readBalance(f.address))))

const now = Math.floor(Date.now() / 1000)
const id = await step(
  `The school opens a course of ${CLASSES} classes at ${dollars(FEE)} each`,
  openCourse(school, { name: 'Piano for beginners', fee: FEE, classes: CLASSES, seats: 4, starts: now, gap: 5, objection: 40, silence: 60 }),
)
await Promise.all(
  families.map((f, seat) => step(`${f.name}'s family pays for all ${CLASSES} classes`, takeSeat(f, id, seat))),
)
assert.deepEqual(await spent(), families.map(() => FEE * BigInt(CLASSES)))
assert(await readBalance(ROLLCALL_ID) >= FEE * BigInt(CLASSES * 3))
assert.equal(await readBalance(school.address), 0n)

await step('The school marks class 1', markClass(school, id))
await refused('the school collects before families had time to object', 'NothingToCollect', collect(school, id))
const first = await readCourse(id)
await until(id, (t) => t >= nextClassAt(first.course))
await step('The school marks class 2, which did not happen', markClass(school, id))
await step("Ben's family says class 2 did not happen, and leaves with that fee and every unused one", leave(ben, id, 1, 1))
await refused("Ben's family comes back after leaving", 'CannotReturn', takeSeat(ben, id, 3))
assert.deepEqual(await spent(), [FEE * 8n, FEE, FEE * 8n])

await refused('someone sends the money home while the course is running', 'StillRunning', sendMoneyHome(stranger, id, [0, 2]))
const { course } = await readCourse(id)
await until(id, (t) => t > silentAfter(course))
const quiet = await readCourse(id)
assert.equal(phase(quiet.course, quiet.now), 'silent')
await refused('the school marks another class after going silent', 'CourseOver', markClass(school, id))
await step('The school went silent, so a stranger sends the unused money home', sendMoneyHome(stranger, id, [0, 1, 2]))
assert.deepEqual(await spent(), [FEE * 2n, FEE, FEE * 2n])
assert.equal(await readBalance(stranger.address), 0n)

await step('The school collects the fees it earned', collect(school, id))
assert.equal(await readBalance(school.address), FEE * 5n)
const end = await readCourse(id)
assert.deepEqual([end.course.held, end.course.disputed, end.course.seats, end.course.earned], [2, 1, 0, 0n])
console.log(`\nEvery balance matches: families paid ${dollars(FEE * 5n)} for classes, and the school received ${dollars(FEE * 5n)}.`)

mkdirSync('docs', { recursive: true })
writeFileSync(
  'docs/proof.json',
  `${JSON.stringify({ network: 'testnet', ranAt: new Date().toISOString(), rollcall: ROLLCALL_ID, money: MONEY_ID, course: id, steps, refusals }, null, 2)}\n`,
)

const table = [
  '| Step | Transaction |',
  '|---|---|',
  ...steps.map(({ what, hash, link }) => `| ${what} | [${hash.slice(0, 8)}](${link}) |`),
].join('\n')
const readme = readFileSync('README.md', 'utf8')
const filled = readme.replace(/(<!-- proof -->\r?\n)[^]*?(<!-- \/proof -->)/, (_, open, close) => `${open}${table}\n${close}`)
assert(filled.includes(table), 'README.md has lost its proof markers')
writeFileSync('README.md', filled)
