import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../app/providers/AppProviders'
import { clearApiDataCache } from '../../shared/api/backend/useApiData'
import { eventsApi } from '../../shared/api/backend/events'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { profilesApi } from '../../shared/api/backend/profiles'
import CustomerPages from './CustomerPages'

vi.mock('../../shared/api/backend/events', () => ({
  eventsApi: { list: vi.fn() },
}))

vi.mock('../../shared/api/backend/marketplace', () => ({
  marketplaceApi: {
    listCommitments: vi.fn(),
    listCustomerQuotations: vi.fn(),
  },
}))

vi.mock('../../shared/api/backend/profiles', () => ({
  profilesApi: { getCustomerProfile: vi.fn() },
}))

const authState = {
  status: 'authenticated' as const,
  roles: ['CUSTOMER' as const],
  user: {
    id: 'customer-1',
    fullName: 'Demo Customer',
    email: 'customer@example.test',
    phone: '',
    emailVerified: true,
    emailVerificationRequired: false,
    profileCompleted: true,
    accountType: 'CUSTOMER' as const,
  },
}

describe('customer dashboard', () => {
  beforeEach(() => {
    clearApiDataCache()
    vi.clearAllMocks()
    vi.mocked(eventsApi.list).mockResolvedValue([])
    vi.mocked(marketplaceApi.listCommitments).mockResolvedValue([])
    vi.mocked(marketplaceApi.listCustomerQuotations).mockResolvedValue([])
    vi.mocked(profilesApi.getCustomerProfile).mockResolvedValue({ organization: null } as never)
  })

  it('renders when the customer profile omits completion state', async () => {
    const router = createMemoryRouter(
      [{ path: '/app', element: <CustomerPages />, handle: { page: 'customerHome' } }],
      { initialEntries: ['/app'] },
    )

    render(
      <AppProviders authState={authState}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('heading', { name: /Welcome back/ })).toBeInTheDocument()
    expect(screen.getByText('Complete your corporate identity before submitting a request.')).toBeInTheDocument()
  })
})
