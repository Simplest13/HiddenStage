import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useContext, type ReactNode } from 'react'
import { AuthProvider, toSessionUser } from './AuthProvider'
import { AuthContext } from './AuthContext'
import { clearApiDataCache, useApiData } from '../../shared/api/backend/useApiData'
import type { ApiUser } from '../../shared/api/backend/types'

const sessionApi = vi.hoisted(() => ({
  login: vi.fn(), logout: vi.fn().mockResolvedValue(undefined),
  bootstrap: vi.fn(), me: vi.fn(), updateSettings: vi.fn(),
}))

vi.mock('../../shared/api/backend/session', () => ({ sessionApi }))

const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>

const user = (id: string, email: string) => ({
  id, full_name: email.split('@')[0], username: null, email, phone: '', role: 'CUSTOMER',
  avatar_url: null, theme_preference: 'light', email_verified: true,
  email_verification_required: false, profile_completed: true, is_staff: true, is_superuser: true,
})

describe('AuthProvider cache isolation', () => {
  afterEach(() => {
    clearApiDataCache()
    vi.clearAllMocks()
  })

  describe('theme preference mapping', () => {
    it.each([
      ['LIGHT', 'light'],
      ['DARK', 'dark'],
      ['SYSTEM', 'light'],
    ] as const)('maps backend preference %s to a supported appearance', (themePreference, expected) => {
      const apiUser: ApiUser = {
        id: 'customer-1',
        email: 'customer@example.test',
        username: null,
        full_name: 'Demo Customer',
        phone: '',
        avatar_url: null,
        theme_preference: themePreference,
        role: 'CUSTOMER',
        email_verified: true,
        email_verification_required: false,
        email_verified_at: null,
        profile_completed: true,
        terms_accepted_at: null,
        date_joined: '2026-01-01T00:00:00Z',
      }

      expect(toSessionUser(apiUser).themePreference).toBe(expected)
    })
  })

  it('clears identity-scoped data when administrator A switches to administrator B', async () => {
    const cached = renderHook(() => useApiData(async () => 'administrator-a-data', [], { key: 'admin-identity-data' }))
    await waitFor(() => expect(cached.result.current.data).toBe('administrator-a-data'))

    sessionApi.login.mockResolvedValueOnce(user('admin-b', 'b@example.test'))
    const auth = renderHook(() => useContext(AuthContext), { wrapper })
    await act(async () => { await auth.result.current.login({ email: 'b@example.test', password: 'secret' }) })

    expect(window.sessionStorage.getItem('hs_cache:admin-identity-data')).toBeNull()
    const replacement = renderHook(() => useApiData(async () => 'administrator-b-data', [], { key: 'admin-identity-data' }))
    expect(replacement.result.current.data).toBeNull()
    cached.unmount()
    replacement.unmount()
  })

  it('clears privileged data when logout completes', async () => {
    const cached = renderHook(() => useApiData(async () => 'privileged-data', [], { key: 'admin-overview' }))
    await waitFor(() => expect(cached.result.current.data).toBe('privileged-data'))
    const auth = renderHook(() => useContext(AuthContext), { wrapper })
    await act(async () => { await auth.result.current.logout() })
    expect(window.sessionStorage.getItem('hs_cache:admin-overview')).toBeNull()
    cached.unmount()
  })
})
