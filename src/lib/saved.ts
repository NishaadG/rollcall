import proof from '../../docs/proof.json'
import { ROLLCALL_ID } from '../chain/network'

/** A course that ran from start to finish on this contract, for anyone who would rather look than play. */
export const FINISHED = proof.rollcall === ROLLCALL_ID ? proof.course : undefined

/** What happened in the proof run's two courses in play money, the only ones this site shows. The network drops the details after about a week, so they were written down. */
export function savedSteps(course: number): { what: string; hash: string }[] {
  if (proof.rollcall !== ROLLCALL_ID) return []
  return [proof, proof.stopped].find((ran) => ran.course === course)?.steps ?? []
}
