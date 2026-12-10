import type { CSSProperties } from 'react'
import type { ResolvedVibe } from './types'

type VibeStyle = CSSProperties & Record<`--${string}`, string>

export function vibeStyle(vibe: ResolvedVibe): VibeStyle {
  const { tokens } = vibe
  return {
    '--hs-vibe-accent': tokens.accent,
    '--hs-vibe-accent-strong': tokens.accentStrong,
    '--hs-vibe-secondary-accent': tokens.secondaryAccent,
    '--hs-vibe-surface': tokens.surface,
    '--hs-vibe-surface-subtle': tokens.surfaceSubtle,
    '--hs-vibe-foreground': tokens.foreground,
    '--hs-vibe-hero-background': tokens.heroBackground,
    '--hs-vibe-hero-foreground': tokens.heroForeground,
    '--hs-vibe-decorative-surface': tokens.decorativeSurface,
    '--hs-vibe-decorative-gradient': tokens.decorativeGradient,
    '--hs-vibe-focus': tokens.focus,
    '--hs-vibe-text-on-accent': tokens.textOnAccent,
    '--color-primary': tokens.accent,
    '--color-primary-hover': tokens.accentStrong,
    '--color-primary-active': tokens.accentStrong,
    '--color-primary-fg': tokens.textOnAccent,
    '--color-accent': tokens.secondaryAccent,
    '--color-rose': tokens.accent,
    '--color-burgundy': tokens.accentStrong,
    '--color-tint': tokens.surfaceSubtle,
    '--color-tint-strong': tokens.decorativeSurface,
    '--color-rose-soft': tokens.surfaceSubtle,
    '--color-rose-border': tokens.accent,
  }
}
