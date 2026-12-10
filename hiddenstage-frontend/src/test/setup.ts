import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(cleanup)

// jsdom does not implement layout scrolling; keep the browser API deterministic
// without masking timers, subscriptions, or query cleanup behavior.
Object.defineProperty(window, 'scrollTo', { writable: true, value: vi.fn() })
