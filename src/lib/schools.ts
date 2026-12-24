import type { Course } from '../chain/read'

export interface Listed { id: number; course: Course }
export interface School { address: string; courses: Listed[] }

/** Nobody can object, or be missed, in less time than this. A course that promises it can only be a test. */
const HOUR = 3_600n

/** Sorts courses by the account that opened them. Quick tests are kept apart, so they do not bury the rest. */
export function schoolsOf(courses: Listed[], mine: (address: string) => boolean): { real: School[]; quick: School[] } {
  const group = (list: Listed[]): School[] => {
    const schools = [...Map.groupBy(list, ({ course }) => course.terms.school)].map(([address, courses]) => ({ address, courses }))
    // The ones opened in this browser come first. The rest stay in the order they came, newest first.
    return schools.sort((a, b) => Number(mine(b.address)) - Number(mine(a.address)))
  }
  const quick = ({ course: { terms } }: Listed) => terms.silence < HOUR || terms.objection < HOUR
  return { real: group(courses.filter((c) => !quick(c))), quick: group(courses.filter(quick)) }
}
