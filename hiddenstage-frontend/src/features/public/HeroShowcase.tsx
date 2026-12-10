import { useEffect, useState } from 'react'
import { useInView, useReducedMotion } from '../../shared/motion'

/**
 * Hero showcase: a slow crossfade between event disciplines with a subtle
 * drift on the active frame. Rotation pauses when the hero is off screen and
 * stops entirely for reduced-motion users, who keep the first image.
 */

const slides = [
  {
    src: '/events/gala.jpg',
    alt: 'A long dining table set with blush florals under strings of warm lights',
  },
  {
    src: '/events/corporate-stage.jpg',
    alt: 'Conference stage with LED screens and theatrical lighting',
  },
  {
    src: '/events/stage-lighting.jpg',
    alt: 'Lighting rig casting warm beams across an event floor',
  },
  {
    src: '/events/catering.jpg',
    alt: 'Plated catering served at an evening reception',
  },
  {
    src: '/events/brand-activation.jpg',
    alt: 'Guests moving through a branded event activation',
  },
]

const ROTATE_MS = 6500

export function HeroShowcase() {
  const reduced = useReducedMotion()
  const { ref, inView } = useInView<HTMLDivElement>({ once: false, threshold: 0.2 })
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (reduced || !inView) return
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % slides.length)
    }, ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [reduced, inView])

  return (
    <div className="stage-hero__frame" ref={ref}>
      <div className="stage-hero__slides">
        {slides.map((slide, slideIndex) => {
          const active = slideIndex === index
          return (
            <img
              key={slide.src}
              className={`stage-hero__slide${active ? ' is-active' : ''}`}
              src={slide.src}
              alt={active ? slide.alt : ''}
              aria-hidden={active ? undefined : true}
              loading={slideIndex === 0 ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={slideIndex === 0 ? 'high' : 'low'}
            />
          )
        })}
      </div>
    </div>
  )
}
