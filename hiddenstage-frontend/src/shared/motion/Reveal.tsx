import type { CSSProperties, HTMLAttributes, Ref, ReactNode } from 'react'
import { useInView } from './useInView'
import { useReducedMotion } from './useReducedMotion'

type RevealTag =
  | 'div'
  | 'section'
  | 'article'
  | 'header'
  | 'footer'
  | 'aside'
  | 'figure'
  | 'li'
  | 'span'
  | 'p'
  | 'h1'
  | 'h2'
  | 'h3'

type RevealProps = {
  as?: RevealTag
  /** Stagger in milliseconds. Keep steps within the 60–90ms rhythm. */
  delay?: number
  /** Travel distance in pixels. */
  distance?: number
  /** Reveal again when the element leaves and re-enters the viewport. */
  once?: boolean
  className?: string
  children: ReactNode
} & Omit<HTMLAttributes<HTMLElement>, 'children'>

/**
 * Shared scroll-reveal wrapper. Content renders visible and unanimated when the
 * user prefers reduced motion, and reveals only once by default so scrolling
 * back and forth does not replay the animation.
 */
export function Reveal({
  as = 'div',
  delay = 0,
  distance = 18,
  once = true,
  className = '',
  style,
  children,
  ...rest
}: RevealProps) {
  const reduced = useReducedMotion()
  const { ref, inView } = useInView<HTMLElement>({ once })
  const revealed = reduced || inView
  const Tag = as as 'div'

  return (
    <Tag
      {...rest}
      ref={ref as Ref<HTMLDivElement>}
      className={`motion-reveal ${className}`.trim()}
      data-reveal={revealed ? 'shown' : 'hidden'}
      style={
        {
          ...style,
          transitionDelay: revealed && !reduced ? `${delay}ms` : undefined,
          '--motion-reveal-distance': `${distance}px`,
        } as CSSProperties
      }
    >
      {children}
    </Tag>
  )
}
