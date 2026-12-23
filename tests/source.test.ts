import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Errors } from '../src/chain/contract.gen'
import { ruleLink, RULES } from '../src/lib/source'

const lines = (file: string) => readFileSync(`contracts/rollcall/src/${file}`, 'utf8').split(/\r?\n/)
const code = { 'lib.rs': lines('lib.rs'), 'types.rs': lines('types.rs') }

describe('links to the rule behind a refusal', () => {
  it.each(Object.values(Errors).map(({ message }) => message))('%s points at the right line', (reason) => {
    const [file, line] = RULES[reason]!
    expect(code[file][line - 1]).toMatch(file === 'lib.rs' ? new RegExp(`Error::${reason}\\b`) : new RegExp(`^\\s*${reason} = \\d+,`))
    expect(ruleLink(reason)).toContain(`${file}#L${line}`)
  })
  it('has no link for a refusal that is not the contract’s', () => expect(ruleLink('NotEnough')).toBeUndefined())
})
