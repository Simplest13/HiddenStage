import type { CorporateExperienceKey, ResolvedVibe, VibeConfiguration, VibeResolutionInput } from './types'
import { CORPORATE_EXPERIENCE_KEYS, MARKET_CODES } from './types'
import { corporateExperiences, parentVibes } from './registry'

const isCorporateExperience = (value: string | null | undefined): value is CorporateExperienceKey => Boolean(value && CORPORATE_EXPERIENCE_KEYS.includes(value as CorporateExperienceKey))
const isMarket = (value: string | null | undefined): value is keyof typeof parentVibes => Boolean(value && MARKET_CODES.includes(value as keyof typeof parentVibes))

function neutral(input: VibeResolutionInput, source: ResolvedVibe['source'] = 'fallback'): ResolvedVibe {
  const configuration = parentVibes.CORPORATE
  const tokens = configuration.tokens[input.appearance]
  return { market: 'CORPORATE', experienceKey: null, appearance: input.appearance, configuration, tokens, decorative: configuration.decorative, motion: input.reducedMotion ? { transition: '0ms', reveal: '0ms', ambient: '0ms' } : configuration.motion, source, isPubliclyEnabled: true }
}

export function resolveVibe(input: VibeResolutionInput): ResolvedVibe {
  const requestedMarket = (input.eventCategory?.market ?? input.market ?? 'CORPORATE').toUpperCase()
  if (!isMarket(requestedMarket)) return neutral(input)

  const publicMarkets = input.releaseConfig?.enabled_public_markets ?? ['CORPORATE']
  const isPubliclyEnabled = publicMarkets.includes(requestedMarket)
  if (requestedMarket !== 'CORPORATE' && !input.preview) return neutral(input)
  if (requestedMarket !== 'CORPORATE' && !isPubliclyEnabled && !input.preview) return neutral(input)

  const parent = parentVibes[requestedMarket]
  if (requestedMarket !== 'CORPORATE') {
    const tokens = parent.tokens[input.appearance]
    return { market: requestedMarket, experienceKey: null, appearance: input.appearance, configuration: parent, tokens, decorative: parent.decorative, motion: input.reducedMotion ? { transition: '0ms', reveal: '0ms', ambient: '0ms' } : parent.motion, source: 'parent', isPubliclyEnabled }
  }

  const requestedExperience = input.eventCategory?.experience_key
  if (!isCorporateExperience(requestedExperience)) return neutral(input)
  if (!input.releaseConfig && !input.preview) return neutral(input)
  const enabledExperiences = input.releaseConfig?.corporate_experiences
  if (!input.preview && enabledExperiences && !enabledExperiences.includes(requestedExperience)) return neutral(input)

  const configuration: VibeConfiguration = corporateExperiences[requestedExperience]
  const tokens = configuration.tokens[input.appearance]
  return { market: 'CORPORATE', experienceKey: requestedExperience, appearance: input.appearance, configuration, tokens, decorative: configuration.decorative, motion: input.reducedMotion ? { transition: '0ms', reveal: '0ms', ambient: '0ms' } : configuration.motion, source: 'experience', isPubliclyEnabled: true }
}
