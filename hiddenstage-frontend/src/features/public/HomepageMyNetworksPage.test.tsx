import { fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HomepageMyNetworksPage } from './HomepageMyNetworksPage'
import { networkApi } from '../../shared/api/backend/ecosystem'

vi.mock('../../app/auth/useAuth', () => ({
  useAuth: () => ({ status: 'unauthenticated', roles: [], user: null }),
}))

vi.mock('../../shared/api/backend/ecosystem', () => ({
  networkApi: {
    searchProviders: vi.fn(),
    connect: vi.fn(),
  },
}))

function renderPage() {
  const router = createMemoryRouter(
    [{ path: '/my-networks', element: <HomepageMyNetworksPage /> }],
    { initialEntries: ['/my-networks'] }
  )

  return render(<RouterProvider router={router} />)
}

describe('HomepageMyNetworksPage provider search', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(networkApi.searchProviders).mockResolvedValue([])
  })

  it('shows an actionable error instead of the empty state when search fails', async () => {
    vi.mocked(networkApi.searchProviders).mockRejectedValueOnce(new Error('The service is unavailable.'))

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('The service is unavailable.')
    expect(screen.getByRole('heading', { name: 'Could not load specialists' })).toBeInTheDocument()
    expect(screen.queryByText('No specialists found')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('retries the provider search and shows the empty state after a successful retry', async () => {
    vi.mocked(networkApi.searchProviders)
      .mockRejectedValueOnce(new Error('The service is unavailable.'))
      .mockResolvedValueOnce([])

    renderPage()

    const alert = await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'No specialists found' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(networkApi.searchProviders).toHaveBeenCalledTimes(2)
    expect(alert).not.toBeInTheDocument()
  })
})
