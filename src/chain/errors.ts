import { Client } from './contract.gen'
import { isBusy, PASSPHRASE, ROLLCALL_ID, RPC_URL } from './network'

/** What each refusal by the contract means to the person who pressed the button. */
const MEANING: Record<string, string> = {
  NotFound: 'There is no course or seat with that number.',
  BadTerms: 'The contract does not accept those terms.',
  CourseOver: 'This course is over, so nothing more can be added to it.',
  SeatTaken: 'Someone else has just taken that seat. Pick another one.',
  AlreadyJoined: 'This account has already had a seat in this course, and each account gets only one.',
  TooSoon: 'It is too soon for the next class. The course terms set the shortest time between two classes.',
  NobodyEnrolled: 'Nobody is enrolled, so there is no class to mark.',
  SeatEnded: 'This seat was already given up, or another family has it now.',
  TooLateToObject: 'The time to object to that class has passed.',
  StillRunning: 'The course is still running, so only the family or the school can end a seat.',
  FamilyCanStillObject: 'The last class can still be objected to. Try again once that time has passed.',
  NothingToCollect: 'There is nothing to collect yet. Each class can be collected once nobody can object to it any more.',
  NothingToReturn: 'All of the money that can be sent back has already gone back.',
  TokenRefused: 'The money could not be paid to that account, so nothing was changed.',
  NotEnough: 'This test account does not have enough play money for that.',
}

/**
 * What kind of trouble it was, because each one needs something else from the person.
 *
 * - `refused`: the contract said no.
 * - `unreachable`: nothing was sent, so trying again is safe.
 * - `unknown`: it was sent, but its result could not be seen. Trying again could do it twice.
 * - `other`: anything else. The message says what to do.
 */
export type Trouble = 'refused' | 'unreachable' | 'unknown' | 'other'

export class ActionError extends Error {
  constructor(
    message: string,
    readonly kind: Trouble = 'other',
    /** The contract's own name for a refusal. Also `Reset` or `NoAccount`, for what a cleared test network leaves behind. */
    readonly reason?: string,
    /** The contract's own number for a refusal. */
    readonly code?: number,
    /** The transaction, when there is one to look up. A refusal in the dry run has none. */
    readonly hash?: string,
  ) {
    super(message)
    this.name = 'ActionError'
  }
}

/** Every refusal the contract can give, read from the contract's own description. */
const refusals = new Client({ contractId: ROLLCALL_ID, networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL }).spec
  .errorCases()
  .map((refusal) => ({ name: String(refusal.name), code: refusal.value, says: String(refusal.doc) }))
// The test money's own error for an account that cannot pay.
refusals.push({ name: 'NotEnough', code: 202, says: '' })

function refused({ name, code }: (typeof refusals)[number], hash?: string): ActionError {
  return new ActionError(MEANING[name] ?? name, 'refused', name, code, hash)
}

/** The refusal with this number. Undefined for a number that belongs to neither of our contracts. */
export function refusedByCode(code: number, hash?: string): ActionError | undefined {
  const found = refusals.find((refusal) => refusal.code === code)
  return found && refused(found, hash)
}

/** The refusal inside a result. The SDK gives it the comment above the error in the contract, and not its name. */
export function refusedByResult({ message }: { message: string }): ActionError {
  const found = refusals.find((refusal) => refusal.says === message || refusal.name === message)
  return found ? refused(found) : new ActionError(message, 'refused')
}

/** Turns whatever the network or the SDK threw into one sentence a person can act on. */
export function explain(error: unknown): ActionError {
  if (error instanceof ActionError) return error
  const text = textOf(error)
  // What the network says when a dry run fails. A long log can follow, with errors that were not the reason.
  const [, source, what = ''] = /HostError: Error\((\w+), #?(\w+)\)/.exec(text) ?? []
  const refusal = source === 'Contract' ? refusedByCode(Number(what)) : undefined
  if (refusal) return refusal
  // The network checked a signature and did not like it: the wrong key, a change on the way, or one that is too old.
  if (source === 'Auth') return new ActionError('The network did not accept that approval, so nothing was changed. Try again.')
  if (source === 'Storage' && what === 'MissingValue') {
    return new ActionError(
      'Rollcall is not on the test network any more. Stellar clears that network a few times a year, and Rollcall has to be put back on it.',
      'other',
      'Reset',
    )
  }
  if (isBusy(text)) return new ActionError('The Stellar test network is busy. Wait a few seconds and try again.', 'unreachable')
  if (nobodyAnswered(error, text)) {
    return new ActionError('The Stellar test network did not answer. Wait a few seconds and try again.', 'unreachable')
  }
  return new ActionError(`Something went wrong: ${text.split('\n')[0]}`)
}

/** The network's own errors arrive as plain objects, and everything else as an `Error`. */
function textOf(error: unknown): string {
  const { message } = Object(error) as { message?: unknown }
  return typeof message === 'string' ? message : String(error)
}

/** The network's number for trouble of its own, such as being overloaded. */
const INTERNAL_ERROR = -32603

function nobodyAnswered(error: unknown, text: string): boolean {
  const { name, code } = Object(error) as { name?: unknown; code?: unknown }
  if (name === 'AxiosError' || code === INTERNAL_ERROR) return true
  // The SDK says this one whatever goes wrong while it looks an account up. `act.ts` finds out whether it is true.
  return /^Account not found|failed to fetch|fetch failed|networkerror|load failed|^timeout of/i.test(text)
}
