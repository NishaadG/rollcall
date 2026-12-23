import { useEffect, useSyncExternalStore } from 'react'

export type Route =
  | { page: 'home' | 'courses' | 'how' | 'lost' }
  /** `quick` fills the form in with times short enough to watch. */
  | { page: 'open'; quick: boolean }
  | { page: 'course'; id: number }

/** Pages live after the `#`, so the site works from any static host without server rules. */
export function parseRoute(hash: string): Route {
  const [page = '', id] = hash.replace(/^#\/?/, '').split('/')
  if (page === '') return { page: 'home' }
  if (page === 'courses' || page === 'how') return { page }
  if (page === 'open') return { page, quick: id === 'quick' }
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

/** Names the browser tab, which is also the first thing a screen reader says about a page. */
export function useTitle(page?: string): void {
  useEffect(() => {
    document.title = page ? `${page} | Rollcall` : 'Rollcall: prepaid fees, earned one class at a time'
  }, [page])
}
