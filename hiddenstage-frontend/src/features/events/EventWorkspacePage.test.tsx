import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EventWorkspacePage from './EventWorkspacePage'
import { eventsApi } from '../../shared/api/backend/events'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { ToastProvider } from '../../shared/ui/Toast'

vi.mock('../../shared/api/backend/events', () => ({
  eventsApi: { get: vi.fn(), categories: vi.fn() },
}))

vi.mock('../../shared/api/backend/marketplace', () => ({
  marketplaceApi: {
    discover: vi.fn(), listEventInvitations: vi.fn(), listEventQuotations: vi.fn(), listCommitments: vi.fn(),
    inviteProvider: vi.fn(), withdrawInvitation: vi.fn(),
  },
}))

const event = {
  id: 'event-1', name: 'Leadership summit', status: 'SUBMITTED', event_type: 'Conference',
  event_category_detail: undefined, city: 'Bengaluru', state: 'Karnataka', pin_code: '560001',
  event_date: '2027-02-10', end_date: '2027-02-10', start_time: '10:00', end_time: '18:00', guest_count: 80,
  venue_name: 'Hall', venue_address: 'Central Bengaluru', locality: 'Central Bengaluru', description: 'Brief',
  requirements: [{ id: 'requirement-1', category: 'catering', title: 'Lunch', description: 'Buffet', instructions: '', budget_paise: null, status: 'OPEN' }],
  attachments: [], created_at: '2026-12-09T10:00:00Z', submitted_at: '2026-12-09T10:00:00Z',
} as never

const match = {
  id: 'match-1', user_id: 'provider-1', display_name: 'Verified Catering Co', description: 'Catering',
  kind: 'MANAGER', verification_status: 'VERIFIED', categories: ['catering'],
  matching_coverage: [{ locality: 'Central Bengaluru', pin_code: '560001' }], exact_pin_match: true, already_invited: false,
} as never

function renderPage() {
  const router = createMemoryRouter([{ path: '/app/customer/requests/:eventId', element: <EventWorkspacePage initialTab="providers" /> }], { initialEntries: ['/app/customer/requests/event-1?tab=providers'] })
  return render(<ToastProvider><RouterProvider router={router} /></ToastProvider>)
}

describe('EventWorkspacePage discovery and invitation acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(eventsApi.get).mockResolvedValue(event)
    vi.mocked(eventsApi.categories).mockResolvedValue([])
    vi.mocked(marketplaceApi.listEventInvitations).mockResolvedValue([])
    vi.mocked(marketplaceApi.listEventQuotations).mockResolvedValue([])
    vi.mocked(marketplaceApi.listCommitments).mockResolvedValue([])
    vi.mocked(marketplaceApi.discover).mockResolvedValue([match])
    vi.mocked(marketplaceApi.inviteProvider).mockResolvedValue({ id: 'inv-1', provider: 'provider-1', status: 'PENDING' } as never)
  })

  it('renders eligible opportunities with the actual event context and empty state', async () => {
    renderPage()
    expect(await screen.findByText('Verified Catering Co')).toBeInTheDocument()
    expect(screen.getByText(/Central Bengaluru 560001/)).toBeInTheDocument()
    expect(marketplaceApi.discover).toHaveBeenCalledWith({ event: 'event-1' })
    vi.mocked(marketplaceApi.discover).mockResolvedValueOnce([])
    fireEvent.click(screen.getByRole('button', { name: 'Request details' }))
    fireEvent.click(screen.getByRole('button', { name: 'Suggested professionals' }))
    await waitFor(() => expect(screen.getByText('No professionals match yet')).toBeInTheDocument())
  })

  it('shows retrieval failure and retries the matching request', async () => {
    vi.mocked(marketplaceApi.discover).mockRejectedValueOnce(new Error('Matching unavailable')).mockResolvedValueOnce([match])
    renderPage()
    expect(await screen.findByText('Matching unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Verified Catering Co')).toBeInTheDocument()
    expect(marketplaceApi.discover).toHaveBeenCalledTimes(2)
  })

  it('sends the exact provider and requirement scope, then refreshes invitation state', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Invite to quote' }))
    fireEvent.change(screen.getByLabelText('Scope'), { target: { value: 'requirement-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(marketplaceApi.inviteProvider).toHaveBeenCalledWith('event-1', {
      provider_id: 'provider-1', requirement_id: 'requirement-1', message: '',
    }))
    expect(await screen.findByText(/Invitation sent to Verified Catering Co/)).toBeInTheDocument()
  })

  it('does not report a failed invitation as successful', async () => {
    vi.mocked(marketplaceApi.inviteProvider).mockRejectedValue(new Error('Invitation rejected'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Invite to quote' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invitation rejected')
    expect(screen.queryByText('Invitation sent')).not.toBeInTheDocument()
  })
})
