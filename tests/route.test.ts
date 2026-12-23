import { describe, expect, it } from 'vitest'
import { courseHref, parseRoute } from '../src/lib/route'

describe('page addresses', () => {
  it.each([
    ['', { page: 'home' }],
    ['#/', { page: 'home' }],
    ['#/how', { page: 'how' }],
    ['#/open', { page: 'open', quick: false }],
    ['#/open/quick', { page: 'open', quick: true }],
    [courseHref(12), { page: 'course', id: 12 }],
    ['#/course', { page: 'lost' }],
    ['#/course/-1', { page: 'lost' }],
    ['#/course/1x', { page: 'lost' }],
    ['#/course/9999999999', { page: 'lost' }],
    ['#/admin', { page: 'lost' }],
  ])('reads %s', (hash, route) => expect(parseRoute(hash)).toEqual(route))
})
