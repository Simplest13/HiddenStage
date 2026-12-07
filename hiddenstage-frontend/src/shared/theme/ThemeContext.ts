import { createContext } from 'react'
import type { VibeContextValue } from './types'
import { resolveVibe } from './resolver'

export const VibeContext = createContext<VibeContextValue>({
  appearance: 'light',
  releaseConfig: null,
  vibe: resolveVibe({ appearance: 'light' }),
})
