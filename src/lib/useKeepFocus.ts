import { useEffect, useRef } from 'react'

/**
 * A press can take away the very button that was pressed, and then the keyboard is back at the top of the page. This
 * moves it to the element with this ref, once `sign` has changed. Someone who is elsewhere on the page is left alone.
 */
export function useKeepFocus(sign: unknown) {
  const place = useRef<HTMLButtonElement & HTMLDivElement & HTMLElement>(null)
  const last = useRef(sign)
  useEffect(() => {
    if (last.current === sign) return
    last.current = sign
    if (document.activeElement === document.body) place.current?.focus({ preventScroll: true })
  }, [sign])
  return place
}
