import type { CSSProperties } from 'react'

/**
 * A very low-density drift of champagne motes, kept to the right-hand side of
 * the hero so it never crosses the headline or the calls to action. Purely
 * decorative: aria-hidden, pointer-events off, and static under reduced motion.
 */

const particles = [
  { left: 58, top: 18, size: 4, opacity: 0.5, drift: 14, duration: 22, delay: -3 },
  { left: 66, top: 34, size: 3, opacity: 0.42, drift: -10, duration: 26, delay: -11 },
  { left: 74, top: 12, size: 5, opacity: 0.36, drift: 18, duration: 24, delay: -7 },
  { left: 81, top: 46, size: 3, opacity: 0.5, drift: -14, duration: 19, delay: -15 },
  { left: 88, top: 24, size: 4, opacity: 0.38, drift: 10, duration: 27, delay: -2 },
  { left: 94, top: 58, size: 3, opacity: 0.45, drift: -8, duration: 21, delay: -9 },
  { left: 62, top: 62, size: 4, opacity: 0.34, drift: 12, duration: 28, delay: -18 },
  { left: 71, top: 72, size: 3, opacity: 0.4, drift: -12, duration: 23, delay: -5 },
  { left: 84, top: 68, size: 5, opacity: 0.3, drift: 16, duration: 25, delay: -13 },
  { left: 55, top: 42, size: 3, opacity: 0.38, drift: -9, duration: 20, delay: -6 },
  { left: 90, top: 38, size: 4, opacity: 0.32, drift: 11, duration: 29, delay: -20 },
  { left: 77, top: 84, size: 3, opacity: 0.42, drift: -15, duration: 24, delay: -16 },
]

export function HeroParticles() {
  return (
    <div className="hero-particles" aria-hidden="true">
      {particles.map((particle, index) => (
        <span
          key={index}
          className="hero-particle"
          style={
            {
              '--p-left': `${particle.left}%`,
              '--p-top': `${particle.top}%`,
              '--p-size': `${particle.size}px`,
              '--p-opacity': particle.opacity,
              '--p-drift': `${particle.drift}px`,
              '--p-duration': `${particle.duration}s`,
              '--p-delay': `${particle.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
