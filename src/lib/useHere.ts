import { type RefObject, useEffect, useRef } from 'react'

/** True until the reader goes to another page. Work that takes a while must not pull them back when it is done. */
export function useHere(): RefObject<boolean> {
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => { here.current = false }
  }, [])
  return here
}
