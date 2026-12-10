import { describe, expect, it } from 'vitest'
import { corporateExperiences, parentVibes } from './registry'
import { contrastRatio, validateThemeContrast } from './contrast'
import { resolveVibe } from './resolver'

const releaseConfig = {
  version: 'test',
  default_market: 'CORPORATE',
  enabled_public_markets: ['CORPORATE'],
  corporate_experiences: Object.keys(corporateExperiences),
  enabled_public_event_categories: [],
  public_service_category_codes: [],
  public_features: {},
}

describe('adaptive vibe engine', () => {
  it('registers all parent markets and corporate experiences', () => {
    expect(Object.keys(parentVibes)).toEqual(['CORPORATE', 'SHAADI', 'CELEBRATION', 'FESTIVAL', 'CULTURAL', 'CAMPUS'])
    expect(Object.keys(corporateExperiences)).toEqual(['EXECUTIVE', 'BRAND_ACTIVATION', 'GALA', 'EXPO', 'CONNECT', 'INNOVATION'])
  })

  it('resolves backend-provided corporate experience without changing appearance', () => {
    const resolved = resolveVibe({ appearance: 'dark', eventCategory: { market: 'CORPORATE', experience_key: 'GALA' }, releaseConfig })
    expect(resolved.market).toBe('CORPORATE')
    expect(resolved.experienceKey).toBe('GALA')
    expect(resolved.appearance).toBe('dark')
    expect(resolved.tokens.surface).toBe('#19151F')
  })

  it('falls back to neutral corporate for unknown, historical, and disabled values', () => {
    expect(resolveVibe({ appearance: 'light', eventCategory: { market: 'CORPORATE', experience_key: 'UNSUPPORTED' }, releaseConfig }).experienceKey).toBeNull()
    expect(resolveVibe({ appearance: 'light', eventCategory: null, releaseConfig }).experienceKey).toBeNull()
    expect(resolveVibe({ appearance: 'light', market: 'SHAADI', releaseConfig }).market).toBe('CORPORATE')
    expect(resolveVibe({ appearance: 'light', market: 'SHAADI', releaseConfig, preview: true }).market).toBe('SHAADI')
  })

  it('returns safe neutral corporate tokens when release configuration is unavailable', () => {
    const resolved = resolveVibe({ appearance: 'light', eventCategory: { market: 'CORPORATE', experience_key: 'INNOVATION' }, releaseConfig: null })
    expect(resolved.experienceKey).toBeNull()
    expect(resolved.isPubliclyEnabled).toBe(true)
  })

  it('passes the repeatable contrast checks for every registered theme variant', () => {
    const configurations = [...Object.values(parentVibes), ...Object.values(corporateExperiences)]
    const failed = configurations.flatMap((configuration) => Object.entries(configuration.tokens).flatMap(([appearance, tokens]) => validateThemeContrast(tokens).filter((check) => !check.passed).map((check) => `${configuration.key}/${appearance}/${check.name}=${check.ratio.toFixed(2)}`)))
    expect(failed).toEqual([])
    expect(contrastRatio('#FFFFFF', '#14243A')).toBeGreaterThan(10)
  })

  it('zeros decorative motion tokens when reduced motion is requested', () => {
    const resolved = resolveVibe({ appearance: 'light', eventCategory: { market: 'CORPORATE', experience_key: 'BRAND_ACTIVATION' }, releaseConfig, reducedMotion: true })
    expect(resolved.motion).toEqual({ transition: '0ms', reveal: '0ms', ambient: '0ms' })
  })
})
