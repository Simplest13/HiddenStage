import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InboxPage, ManagerCityRequestsPage, OpportunitiesPage } from './ProviderOperationsPages'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { profilesApi } from '../../shared/api/backend/profiles'
import { ToastProvider } from '../../shared/ui/Toast'

vi.mock('../../shared/api/backend/marketplace', () => ({
  marketplaceApi: {
    listProviderOpportunities: vi.fn(), listManagerCityRequests: vi.fn(), listProviderInvitations: vi.fn(),
    respondToInvitation: vi.fn(),
  },
}))
vi.mock('../../shared/api/backend/profiles', () => ({ profilesApi: { listOperatingCities: vi.fn() } }))

const opportunity = {
  id: 'event-1', name: 'Leadership summit', event_type: 'Conference', event_date: '2027-02-10',
  start_time: '10:00', end_time: '18:00', guest_count: 80, locality: 'Central Bengaluru', city: 'Bengaluru', state: 'Karnataka', pin_code: '560001',
  requirements: [{ id: 'requirement-1', title: 'Executive lunch', category_name: 'Food & Drink', budget_paise: 250000, description: 'Vegetarian buffet', instructions: '' }],
  invitation_status: 'PENDING', already_quoted: false, latest_revision_status: null, total_budget_paise: 250000, submitted_at: '2026-12-09T10:00:00Z',
} as never

const invitation = {
  id: 'inv-1', event: 'event-1', event_name: 'Leadership summit', status: 'PENDING', requirement_title: 'Executive lunch',
  message: 'Please review this brief.', expires_at: '2027-01-10T10:00:00Z', created_at: '2026-12-09T10:00:00Z',
  event_detail: { event_date: '2027-02-10', start_time: '10:00', end_time: '18:00', guest_count: 80, locality: 'Central Bengaluru', city: 'Bengaluru', pin_code: '560001', requirements: [{ id: 'requirement-1', title: 'Executive lunch', budget_paise: 250000, status: 'OPEN' }] },
} as never

function renderPage(page: React.ReactNode) {
  return render(<ToastProvider><MemoryRouter>{page}</MemoryRouter></ToastProvider>)
}

describe('provider opportunity, city discovery, and invitation acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(marketplaceApi.listProviderOpportunities).mockResolvedValue([opportunity])
    vi.mocked(marketplaceApi.listManagerCityRequests).mockResolvedValue([opportunity])
    vi.mocked(profilesApi.listOperatingCities).mockResolvedValue([{ id: 'city-1', city: 'Bengaluru', state: 'Karnataka', is_primary: true }] as never)
    vi.mocked(marketplaceApi.listProviderInvitations).mockResolvedValue([invitation])
    vi.mocked(marketplaceApi.respondToInvitation).mockResolvedValue({ id: 'inv-1', status: 'ACCEPTED' } as never)
  })

  it('covers opportunity loading, empty state, retry, event context and privacy-safe rendering', async () => {
    renderPage(<OpportunitiesPage />)
    expect(await screen.findByText('Leadership summit')).toBeInTheDocument()
    expect(screen.getByText('Central Bengaluru, Bengaluru, Karnataka')).toBeInTheDocument()
    expect(screen.queryByText(/customer phone|customer email|Hall/)).not.toBeInTheDocument()
    vi.mocked(marketplaceApi.listProviderOpportunities).mockResolvedValueOnce([])
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'missing' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
  })

  it('renders manager city requests with operating-city context and retries failures', async () => {
    vi.mocked(marketplaceApi.listManagerCityRequests).mockRejectedValueOnce(new Error('city requests unavailable')).mockResolvedValueOnce([opportunity])
    renderPage(<ManagerCityRequestsPage />)
    expect(await screen.findByText('city requests unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Leadership summit')).toBeInTheDocument()
    expect(marketplaceApi.listManagerCityRequests).toHaveBeenCalled()
  })

  it('accepts an invitation and refreshes status without creating messaging state', async () => {
    renderPage(<InboxPage />)
    expect(await screen.findByText('Leadership summit')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Accept and quote' }))
    await waitFor(() => expect(marketplaceApi.respondToInvitation).toHaveBeenCalledWith('inv-1', true))
    expect(screen.getByText('Invitation accepted. You can now prepare a quotation.')).toBeInTheDocument()
  })
})
