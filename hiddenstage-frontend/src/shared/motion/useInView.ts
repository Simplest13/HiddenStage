import { useEffect, useRef, useState } from 'react'

type UseInViewOptions = {
  /** Margin around the viewport, e.g. "0px 0px -8% 0px". */
  rootMargin?: string
  /** Visible fraction required before the element counts as in view. */
  threshold?: number
  /** Keep the revealed state once seen (default) instead of toggling. */
  once?: boolean
}

/**
 * Observes an element with IntersectionObserver. Falls back to "visible" when
 * the API is unavailable, so content is never trapped behind an animation.
 */
export function useInView<T extends Element = HTMLDivElement>({
  rootMargin = '0px 0px -8% 0px',
  threshold = 0.15,
  once = true,
}: UseInViewOptions = {}) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const node = ref.current
    if (!node) return

    if (typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        if (entry.isIntersecting) {
          setInView(true)
          if (once) observer.disconnect()
        } else if (!once) {
          setInView(false)
        }
      },
      { rootMargin, threshold },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [rootMargin, threshold, once])

  return { ref, inView }
}
