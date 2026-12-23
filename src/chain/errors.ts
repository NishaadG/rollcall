import { Client, Errors } from './contract.gen'
import { PASSPHRASE, ROLLCALL_ID, RPC_URL } from './network'

/** What each refusal by the contract means to the person who pressed the button. */
const MEANING: Record<string, string> = {
  NotFound: 'There is no course or seat with that number.',
  BadTerms: 'The contract does not accept those terms.',
  CourseOver: 'This course is over, so nothing more can be added to it.',
  SeatTaken: 'Someone else has just taken that seat. Pick another one.',
  CannotReturn: 'This family left the course before, and leaving is final.',
  TooSoon: 'It is too soon for the next class. The course terms set the shortest time between two classes.',
  NobodyEnrolled: 'Nobody is enrolled, so there is no class to mark.',
  SeatEnded: 'This seat was already given up.',
  TooLateToObject: 'The time to object to that class has passed.',
  StillRunning: 'The course is still running, so only the family or the school can end a seat.',
  FamilyCanStillObject: 'The last class can still be objected to. Try again once that time has passed.',
  NothingToCollect: 'There is nothing to collect yet. Each class can be collected once nobody can object to it any more.',
  NothingToReturn: 'All of the money that can be sent back has already gone back.',
  TokenRefused: 'The money could not be paid to that account, so nothing was changed.',
  NotEnough: 'This test account does not have enough play money for that.',
}

/** The test money's own error for an account that cannot pay. */
const OUT_OF_MONEY = 202

export class ActionError extends Error {
  constructor(
    message: string,
    /** The contract's own name for the refusal, when it was the contract that refused. */
    readonly reason?: string,
  ) {
    super(message)
    this.name = 'ActionError'
  }
}

/** Turns whatever the network or the SDK threw into one sentence a person can act on. */
export function explain(error: unknown): ActionError {
  if (error instanceof ActionError) return error
  const text = error instanceof Error ? error.message : String(error)
  const reason = refusal(text)
  if (reason) return new ActionError(MEANING[reason] ?? reason, reason)
  // The network checked a signature and did not like it: the wrong key, a change on the way, or one that is too old.
  if (/Error\(Auth, /.test(text)) return new ActionError('The network did not accept that approval, so nothing was changed. Try again.')
  if (/transaction failed|sending the transaction failed|tx_?bad_?seq/i.test(text)) {
    return new ActionError('Someone else acted a moment before you, so nothing was changed. Look at the register and try again.')
  }
  if (/fetch|network|timed? ?out|50[0-9]|429/i.test(text)) {
    return new ActionError('The Stellar test network did not answer. Wait a few seconds and try again.')
  }
  return new ActionError(`Something went wrong: ${text.split('\n')[0]}`)
}

/** The SDK reports a refusal by the comment above it in the contract, so this finds its name from that. */
const nameByComment = new Map(
  new Client({ contractId: ROLLCALL_ID, networkPassphrase: PASSPHRASE, rpcUrl: RPC_URL }).spec
    .errorCases()
    .map((refusal) => [String(refusal.doc), String(refusal.name)]),
)

function refusal(text: string): string | undefined {
  const code = /Error\(Contract, #(\d+)\)/.exec(text)?.[1]
  if (code) return Number(code) === OUT_OF_MONEY ? 'NotEnough' : Errors[Number(code) as keyof typeof Errors]?.message
  return nameByComment.get(text) ?? Object.keys(MEANING).find((name) => text === name)
}
