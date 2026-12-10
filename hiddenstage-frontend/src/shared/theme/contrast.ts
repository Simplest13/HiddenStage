import type { ThemeTokens } from './types'

function channel(value: number): number {
  const normalized = value / 255
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const normalized = hex.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(normalized)) throw new Error(`Contrast validation requires a six-digit hex color: ${hex}`)
  return 0.2126 * channel(Number.parseInt(normalized.slice(0, 2), 16))
    + 0.7152 * channel(Number.parseInt(normalized.slice(2, 4), 16))
    + 0.0722 * channel(Number.parseInt(normalized.slice(4, 6), 16))
}

export function contrastRatio(foreground: string, background: string): number {
  const lightest = Math.max(luminance(foreground), luminance(background))
  const darkest = Math.min(luminance(foreground), luminance(background))
  return (lightest + 0.05) / (darkest + 0.05)
}

export type ContrastCheck = { name: string; ratio: number; minimum: number; passed: boolean }

export function validateThemeContrast(tokens: ThemeTokens): ContrastCheck[] {
  return [
    { name: 'body text on surface', ratio: contrastRatio(tokens.foreground, tokens.surface), minimum: 4.5, passed: contrastRatio(tokens.foreground, tokens.surface) >= 4.5 },
    { name: 'hero text on hero background', ratio: contrastRatio(tokens.heroForeground, tokens.heroBackground), minimum: 4.5, passed: contrastRatio(tokens.heroForeground, tokens.heroBackground) >= 4.5 },
    { name: 'button text on accent', ratio: contrastRatio(tokens.textOnAccent, tokens.accent), minimum: 4.5, passed: contrastRatio(tokens.textOnAccent, tokens.accent) >= 4.5 },
    { name: 'focus treatment on surface', ratio: contrastRatio(tokens.focus, tokens.surface), minimum: 3, passed: contrastRatio(tokens.focus, tokens.surface) >= 3 },
    { name: 'accent boundary on surface', ratio: contrastRatio(tokens.accentStrong, tokens.surface), minimum: 3, passed: contrastRatio(tokens.accentStrong, tokens.surface) >= 3 },
  ]
}
