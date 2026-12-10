import { useId } from 'react'

type RibbonProps = { variant?: 'hero' | 'divider' }

/**
 * A single blush-to-champagne light trail. Used twice on the landing page:
 * once behind the hero copy and once as a quiet divider before the final CTA.
 * Decorative only, so it is hidden from assistive technology.
 */
export function Ribbon({ variant = 'hero' }: RibbonProps) {
  const gradientId = useId().replace(/[:]/g, '')

  if (variant === 'divider') {
    return (
      <svg className="ribbon ribbon--divider" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1">
            <stop offset="0%" stopColor="#E879A9" stopOpacity="0" />
            <stop offset="28%" stopColor="#E879A9" stopOpacity="0.45" />
            <stop offset="62%" stopColor="#F4C978" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#F4C978" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M -40 58 C 260 8, 520 82, 780 40 S 1240 14, 1480 52"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  return (
    <svg className="ribbon ribbon--hero" viewBox="0 0 900 320" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F5D6DF" stopOpacity="0.55" />
          <stop offset="46%" stopColor="#E879A9" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#F4C978" stopOpacity="0.42" />
        </linearGradient>
      </defs>
      <path
        className="ribbon__path"
        d="M -60 96 C 150 250, 330 -20, 520 122 S 790 300, 960 138"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        className="ribbon__path ribbon__path--faint"
        d="M -40 138 C 160 282, 350 18, 540 150 S 800 320, 980 168"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="0.8"
        strokeLinecap="round"
      />
    </svg>
  )
}
