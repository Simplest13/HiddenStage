import type { ApiEventCategory } from '../api/backend/types'
import type { ApiReleaseConfig } from '../api/backend/release'

export const MARKET_CODES = ['CORPORATE', 'SHAADI', 'CELEBRATION', 'FESTIVAL', 'CULTURAL', 'CAMPUS'] as const
export type MarketCode = (typeof MARKET_CODES)[number]

export const CORPORATE_EXPERIENCE_KEYS = ['EXECUTIVE', 'BRAND_ACTIVATION', 'GALA', 'EXPO', 'CONNECT', 'INNOVATION'] as const
export type CorporateExperienceKey = (typeof CORPORATE_EXPERIENCE_KEYS)[number]
export type AppearanceMode = 'light' | 'dark'

export type ThemeTokens = {
  accent: string
  accentStrong: string
  secondaryAccent: string
  surface: string
  surfaceSubtle: string
  foreground: string
  heroBackground: string
  heroForeground: string
  decorativeSurface: string
  decorativeGradient: string
  focus: string
  textOnAccent: string
}

export type DecorativeTokens = {
  treatment: 'geometry' | 'sweep' | 'trail' | 'lights' | 'grid' | 'organic' | 'confetti' | 'pattern'
  intensity: 'quiet' | 'balanced' | 'expressive'
}

export type MotionTokens = {
  transition: string
  reveal: string
  ambient: string
}

export type VibeConfiguration = {
  key: string
  label: string
  market: MarketCode
  description: string
  tokens: Record<AppearanceMode, ThemeTokens>
  decorative: DecorativeTokens
  motion: MotionTokens
}

export type VibeResolutionInput = {
  appearance: AppearanceMode
  market?: string | null
  eventCategory?: Pick<ApiEventCategory, 'market'> & { experience_key: string } | null
  releaseConfig?: ApiReleaseConfig | null
  reducedMotion?: boolean
  preview?: boolean
}

export type ResolvedVibe = {
  market: MarketCode
  experienceKey: CorporateExperienceKey | null
  appearance: AppearanceMode
  configuration: VibeConfiguration
  tokens: ThemeTokens
  decorative: DecorativeTokens
  motion: MotionTokens
  source: 'base' | 'parent' | 'experience' | 'fallback'
  isPubliclyEnabled: boolean
}

export type VibeContextValue = {
  appearance: AppearanceMode
  releaseConfig: ApiReleaseConfig | null
  vibe: ResolvedVibe
}
