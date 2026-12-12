import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearApiDataCache, useApiData } from './useApiData'

describe('useApiData session isolation', () => {
  afterEach(() => {
    clearApiDataCache()
  })

  it('does not repopulate protected cache after logout clears an in-flight request', async () => {
    let resolveRequest: ((value: string) => void) | undefined
    const loader = vi.fn(() => new Promise<string>((resolve) => { resolveRequest = resolve }))
    const { result } = renderHook(() => useApiData(loader, [], { key: 'protected-session' }))

    act(() => { clearApiDataCache() })
    await act(async () => { resolveRequest?.('old-account-data') })

    expect(result.current.data).toBeNull()
    const replacement = renderHook(() => useApiData(async () => 'new-account-data', [], { key: 'protected-session' }))
    expect(replacement.result.current.data).toBeNull()
    replacement.unmount()
  })

  it('removes privileged memory and sessionStorage entries during account isolation', async () => {
    const first = renderHook(() => useApiData(async () => 'administrator-data', [], { key: 'admin-overview' }))
    await waitFor(() => expect(first.result.current.data).toBe('administrator-data'))
    expect(window.sessionStorage.getItem('hs_cache:admin-overview')).toContain('administrator-data')

    act(() => { clearApiDataCache() })

    expect(window.sessionStorage.getItem('hs_cache:admin-overview')).toBeNull()
    const second = renderHook(() => useApiData(async () => 'customer-data', [], { key: 'admin-overview' }))
    expect(second.result.current.data).toBeNull()
    first.unmount()
    second.unmount()
  })
})
