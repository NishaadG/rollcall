import { describe, expect, it } from 'vitest'
import type { Course } from '../src/chain/read'
import { schoolsOf } from '../src/lib/schools'

const listed = (id: number, school: string, silence: bigint, objection = 21_600n) => ({ id, course: { terms: { school, silence, objection } } as Course })

describe('the list of schools', () => {
  const courses = [listed(4, 'B', 120n), listed(3, 'A', 86_400n), listed(2, 'B', 86_400n), listed(1, 'A', 120n), listed(0, 'C', 86_400n)]
  const names = (list: { address: string; courses: { id: number }[] }[]) => list.map((s) => `${s.address}${s.courses.map((c) => c.id)}`)

  it('keeps quick tests apart from courses with real times', () => {
    const { real, quick } = schoolsOf(courses, () => false)
    expect(names(real)).toEqual(['A3', 'B2', 'C0'])
    expect(names(quick)).toEqual(['B4', 'A1'])
  })
  it('counts a course as a test when nobody could object in time, however long its silence', () => {
    expect(names(schoolsOf([listed(5, 'D', 86_400n, 40n)], () => false).quick)).toEqual(['D5'])
  })
  it('puts the reader’s own schools first', () => {
    expect(names(schoolsOf(courses, (a) => a === 'C').real)).toEqual(['C0', 'A3', 'B2'])
  })
})
