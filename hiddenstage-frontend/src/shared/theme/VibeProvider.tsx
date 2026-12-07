import { useMemo, type ReactNode } from 'react'
import { useReleaseConfig, type ApiReleaseConfig } from '../api/backend/release'
import type { ApiEventCategory } from '../api/backend/types'
import { useTheme } from '../../app/auth/useAuth'
import { resolveVibe } from './resolver'
import { VibeContext } from './ThemeContext'
import { vibeStyle } from './tokens'
import { useVibe } from './useVibe'
import type { AppearanceMode, MarketCode } from './types'

type VibeProviderProps = { children: ReactNode; appearance?: AppearanceMode; releaseConfig?: ApiReleaseConfig | null }

export function VibeProvider({ children, appearance: requestedAppearance, releaseConfig: providedReleaseConfig }: VibeProviderProps) {
  const inheritedAppearance = useTheme()
  const releaseQuery = useReleaseConfig()
  const appearance = requestedAppearance ?? inheritedAppearance
  const releaseConfig = providedReleaseConfig ?? releaseQuery.data ?? null
  const value = useMemo(() => ({ appearance, releaseConfig, vibe: resolveVibe({ appearance, releaseConfig }) }), [appearance, releaseConfig])
  return <VibeContext.Provider value={value}>{children}</VibeContext.Provider>
}

export function VibeScope({ children, className = '', eventCategory, market, preview = false, appearance }: { children: ReactNode; className?: string; eventCategory?: Pick<ApiEventCategory, 'market'> & { experience_key: string } | null; market?: MarketCode; preview?: boolean; appearance?: AppearanceMode }) {
  const context = useVibeContext()
  const vibe = resolveVibe({ appearance: appearance ?? context.appearance, releaseConfig: context.releaseConfig, eventCategory, market, preview })
  return <div className={`hs-vibe-scope hs-vibe-scope--${vibe.configuration.key.toLowerCase()} ${className}`} data-vibe-market={vibe.market} data-vibe-experience={vibe.experienceKey ?? 'neutral'} style={vibeStyle(vibe)}>{children}</div>
}

function useVibeContext() {
  return useVibe()
}

