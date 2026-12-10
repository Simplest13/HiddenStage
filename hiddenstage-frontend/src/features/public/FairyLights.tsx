import { useId, type CSSProperties } from 'react'

/**
 * Decorative fairy lights for the landing hero.
 * Two shallow back strands sit behind four foreground strands, each drawn as a
 * quadratic curve with bulbs spaced along it. Only opacity is animated, so the
 * effect stays cheap; reduced motion switches it off entirely.
 */

type Strand = { from: number; to: number; sag: number; inset: number; bulbs: number; depth: number }
type Bulb = { x: number; y: number; r: number; delay: number; duration: number; warm: boolean; glow: number }

const strands: Strand[] = [
  { from: -80, to: 420, sag: 64, inset: 2, bulbs: 11, depth: 0.5 },
  { from: 300, to: 780, sag: 148, inset: 8, bulbs: 13, depth: 0.44 },
  { from: -40, to: 500, sag: 92, inset: 4, bulbs: 14, depth: 1 },
  { from: 330, to: 860, sag: 128, inset: 0, bulbs: 16, depth: 1 },
  { from: 700, to: 1210, sag: 82, inset: 9, bulbs: 15, depth: 0.86 },
  { from: 1040, to: 1520, sag: 112, inset: 2, bulbs: 14, depth: 1 },
]

function seeded(seed: number) {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return value / 2147483647
  }
}

function pointOnCurve(from: number, to: number, sag: number, inset: number, t: number) {
  const controlX = (from + to) / 2 + sag * 0.22
  const controlY = 2 * sag
  const mt = 1 - t
  return {
    x: mt * mt * from + 2 * mt * t * controlX + t * t * to,
    y: mt * mt * inset + 2 * mt * t * controlY + t * t * inset,
  }
}

function buildStrand(strand: Strand, index: number) {
  const random = seeded(index * 7919 + 17)
  const { from, to, sag, inset, bulbs } = strand
  const controlX = (from + to) / 2 + sag * 0.22
  const path = `M ${from} ${inset} Q ${controlX} ${2 * sag} ${to} ${inset}`

  const lights: Bulb[] = Array.from({ length: bulbs }, (_, bulbIndex) => {
    const t = (bulbIndex + 0.5) / bulbs
    const { x, y } = pointOnCurve(from, to, sag, inset, t)
    return {
      x,
      y: y - 2.5,
      r: 2.2 + random() * 0.9,
      delay: Math.round(random() * 4200),
      duration: 2600 + Math.round(random() * 2400),
      warm: random() > 0.34,
      glow: 0.38 + random() * 0.3,
    }
  })

  return { path, lights }
}

export function FairyLights() {
  const gradientId = useId().replace(/[:]/g, '')
  const glowWarm = `${gradientId}-warm`
  const glowChampagne = `${gradientId}-champagne`
  const glints = strands.map((strand, index) => buildStrand(strand, index))

  return (
    <svg
      className="fairy-lights"
      viewBox="0 0 1440 240"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={glowWarm}>
          <stop offset="0%" stopColor="#FFEFD0" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#F7C978" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#F7C978" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={glowChampagne}>
          <stop offset="0%" stopColor="#FFF6E4" stopOpacity="0.9" />
          <stop offset="45%" stopColor="#F4C978" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#E8A5C4" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className="fairy-lights__strands">
        {glints.map((glint, index) => {
          const strand = strands[index]
          const isBack = strand.depth < 0.7
          return (
            <g
              key={`strand-${index}`}
              className={`fairy-lights__strand${isBack ? ' fairy-lights__strand--back' : ''}`}
              style={{ opacity: strand.depth }}
            >
              <path
                className="fairy-lights__wire"
                d={glint.path}
                strokeWidth={isBack ? 0.8 : 1.1}
              />
              <circle className="fairy-lights__hook" cx={strand.from} cy={strand.inset} r="2.1" />
              <circle className="fairy-lights__hook" cx={strand.to} cy={strand.inset} r="2.1" />
              {glint.lights.map((light, lightIndex) => (
                <g
                  key={`bulb-${index}-${lightIndex}`}
                  className="fairy-bulb"
                  style={
                    {
                      '--bulb-delay': `${light.delay}ms`,
                      '--bulb-duration': `${light.duration}ms`,
                    } as CSSProperties
                  }
                >
                  <circle
                    className="fairy-bulb__glow"
                    cx={light.x}
                    cy={light.y}
                    r={light.r * 3.6}
                    fill={`url(#${light.warm ? glowWarm : glowChampagne})`}
                    opacity={light.glow}
                  />
                  <circle
                    className="fairy-bulb__core"
                    cx={light.x}
                    cy={light.y}
                    r={light.r}
                    fill={light.warm ? '#FFF3D6' : '#FFE7C2'}
                  />
                </g>
              ))}
            </g>
          )
        })}
      </g>
    </svg>
  )
}
