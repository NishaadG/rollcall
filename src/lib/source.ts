/** Where the code is public. */
export const SOURCE = 'https://github.com/NishaadG/rollcall'

/**
 * The line that refuses each thing, or that says what the refusal means when several calls can give it. A test checks
 * every number against the contract.
 */
export const RULES: Record<string, [file: 'lib.rs' | 'types.rs', line: number]> = {
  NotFound: ['types.rs', 10],
  BadTerms: ['lib.rs', 314],
  CourseOver: ['types.rs', 14],
  SeatTaken: ['lib.rs', 84],
  AlreadyJoined: ['lib.rs', 89],
  TooSoon: ['lib.rs', 121],
  NobodyEnrolled: ['lib.rs', 118],
  SeatEnded: ['types.rs', 24],
  TooLateToObject: ['lib.rs', 148],
  StillRunning: ['lib.rs', 213],
  FamilyCanStillObject: ['lib.rs', 218],
  NothingToCollect: ['lib.rs', 263],
  NothingToReturn: ['types.rs', 34],
  TokenRefused: ['types.rs', 36],
}

/** The contract's own rule behind a refusal, for anyone who would rather read it than believe us. */
export function ruleLink(reason: string): string | undefined {
  const rule = RULES[reason]
  return rule && `${SOURCE}/blob/main/contracts/rollcall/src/${rule[0]}#L${rule[1]}`
}
