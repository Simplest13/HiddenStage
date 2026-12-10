import { Fragment, type CSSProperties } from 'react'

type AnimatedTitleProps = {
  lead: string
  accent: string
  tail: string
}

/**
 * Hero headline with a word-by-word rise. Words keep normal text flow so the
 * line still reads as one sentence to screen readers; reduced motion removes
 * the animation and leaves the final state.
 */
export function AnimatedTitle({ lead, accent, tail }: AnimatedTitleProps) {
  const words = [
    ...lead.split(' ').map((text) => ({ text, accent: false })),
    { text: accent, accent: true },
    ...tail.split(' ').map((text) => ({ text, accent: false })),
  ]

  return (
    <h1 className="stage-hero__title stage-hero__title--motion">
      {words.map((word, index) => (
        <Fragment key={`${word.text}-${index}`}>
          <span
            className="stage-hero__word"
            style={{ '--word-index': index } as CSSProperties}
          >
            {word.accent ? <em>{word.text}</em> : word.text}
          </span>
          {index < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </h1>
  )
}
