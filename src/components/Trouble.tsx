import type { ActionError } from '../chain/errors'
import { txLink } from '../chain/network'
import { ruleLink } from '../lib/source'

const TITLE = {
  refused: 'The contract said no.',
  unreachable: 'It was not sent.',
  unknown: 'We cannot tell yet.',
  other: 'That did not work.',
}

/** Why the last press did not do what it said. A refusal by the contract comes with the contract's own rule. */
export function Trouble({ trouble }: { trouble?: ActionError }) {
  if (!trouble) return null
  const { kind, message, reason, code, hash } = trouble
  const rule = reason && ruleLink(reason)
  const proof = hash && <a href={txLink(hash)} target="_blank" rel="noreferrer">Look at the transaction</a>
  return (
    <div className={kind === 'refused' ? 'refusal' : 'refusal unsure'} role="alert">
      <p><strong>{TITLE[kind]}</strong> {message}</p>
      {kind === 'refused' && code !== undefined && (
        <p className="small">
          Its answer was {reason}, error {code}. {rule && <><a href={rule} target="_blank" rel="noreferrer">Read the rule</a>. </>}
          {proof || 'It said no before anything was sent, so there is no transaction to show.'}
        </p>
      )}
      {kind !== 'refused' && proof && <p className="small">{proof}</p>}
    </div>
  )
}
