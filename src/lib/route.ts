import { useSyncExternalStore } from 'react'

export type Route =
  | { page: 'home' | 'open' | 'courses' | 'how' | 'lost' }
  | { page: 'course'; id: number }

/** Pages live after the `#`, so the site works from any static host without server rules. */
export function parseRoute(hash: string): Route {
  const [page = '', id] = hash.replace(/^#\/?/, '').split('/')
  if (page === '') return { page: 'home' }
  if (page === 'open' || page === 'courses' || page === 'how') return { page }
  if (page === 'course' && id !== undefined && /^\d{1,9}$/.test(id)) return { page: 'course', id: Number(id) }
  return { page: 'lost' }
}

const subscribe = (tell: () => void) => {
  addEventListener('hashchange', tell)
  return () => removeEventListener('hashchange', tell)
}

export const useRoute = (): Route => parseRoute(useSyncExternalStore(subscribe, () => location.hash))
export const courseHref = (id: number): string => `#/course/${id}`
export function go(href: string): void {
  location.hash = href
}
