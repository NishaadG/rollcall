/** What a family said about the latest classes: how many had been marked at that moment, and how many of them it accepts. */
export interface Answer {
  held: number
  accepts: number
}

/**
 * What that answer means now. The register can change while the form is open, and an answer about two classes must not
 * turn into one about three. `stale` says why the family has to answer again.
 */
export function answerNow({ held, accepts }: Answer, heldNow: number, open: number): { notHeld: number; stale?: string } {
  if (heldNow !== held) return { notHeld: 0, stale: `Class ${heldNow} was marked just now. Say again which classes did not happen` }
  const notHeld = held - accepts
  if (notHeld > open) return { notHeld: 0, stale: `The time to object to class ${held - open} has passed` }
  return { notHeld }
}
