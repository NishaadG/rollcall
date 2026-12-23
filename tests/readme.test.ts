import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { MONEY_ID, ROLLCALL_ID } from '../src/chain/network'

it('the README names the contracts that the site really uses', () => {
  const readme = readFileSync('README.md', 'utf8')
  // Once as the text, once in the link.
  for (const id of [ROLLCALL_ID, MONEY_ID]) expect(readme.split(id)).toHaveLength(3)
})
