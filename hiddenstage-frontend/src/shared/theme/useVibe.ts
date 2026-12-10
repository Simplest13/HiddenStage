import { useContext } from 'react'
import { VibeContext } from './ThemeContext'

export function useVibe() {
  return useContext(VibeContext)
}
