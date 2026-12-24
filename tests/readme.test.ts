import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { contractLink, MONEY_ID, ROLLCALL_ID } from '../src/chain/network'

const readme = readFileSync('README.md', 'utf8')

it('the README names the contracts that the site really uses, and no others', () => {
  for (const id of [ROLLCALL_ID, MONEY_ID]) expect(readme).toContain(`[\`${id}\`](${contractLink(id)})`)
  expect(new Set(readme.match(/\bC[A-Z2-7]{55}\b/g))).toEqual(new Set([ROLLCALL_ID, MONEY_ID]))
})

it('the README checks the signature of the contract that holds the money', () => {
  expect(readme).toContain(`--id ${ROLLCALL_ID}`)
})
