import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ManagerProcurementWorkspacePage } from './ProviderOperationsPages'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { ToastProvider } from '../../shared/ui/Toast'

vi.mock('../../shared/api/backend/marketplace', () => ({ marketplaceApi: { getManagerEventWorkspace: vi.fn() } }))

const invitation = {
  id: 'inv-1', event: 'event-1', event_name: 'Leadership summit', provider: 'manager-1', provider_display_name: 'Manager',
  requirement: 'requirement-1', requirement_title: 'Executive lunch', message: 'Review this scope.', status: 'ACCEPTED',
  expires_at: '2027-01-10T10:00:00Z', responded_at: '2026-12-10T10:00:00Z', created_at: '2026-12-09T10:00:00Z',
  event_detail: { id: 'event-1', name: 'Leadership summit', event_type: 'Conference', description: 'Brief', event_date: '2027-02-10', end_date: '2027-02-10', start_time: '10:00', end_time: '18:00', guest_count: 80, city: 'Bengaluru', locality: 'Central Bengaluru', state: 'Karnataka', pin_code: '560001', status: 'SUBMITTED', requirements: [{ id: 'requirement-1', title: 'Executive lunch', category: 'catering', category_name: 'Food & Drink', description: 'Vegetarian buffet', instructions: '', budget_paise: 250000, status: 'OPEN' }] },
}

const pendingInvitation = {
  ...invitation,
  id: 'inv-2',
  status: 'PENDING',
  requirement: 'requirement-2',
  requirement_title: 'Stage management',
  event_detail: {
    ...invitation.event_detail,
    requirements: [{ ...invitation.event_detail.requirements[0], id: 'requirement-2', title: 'Stage management' }],
  },
}

function renderPage() {
  return render(<ToastProvider><MemoryRouter initialEntries={['/app/provider/procurement/event-1']}><Routes><Route path="/app/provider/procurement/:eventId" element={<ManagerProcurementWorkspacePage />} /></Routes></MemoryRouter></ToastProvider>)
}

describe('ManagerProcurementWorkspacePage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders authorized event and exact invitation requirement scope', async () => {
    vi.mocked(marketplaceApi.getManagerEventWorkspace).mockResolvedValue([invitation] as never)
    renderPage()
    expect(await screen.findByText('Leadership summit')).toBeInTheDocument()
    expect(screen.getByText('Executive lunch')).toBeInTheDocument()
    expect(screen.getByText(/Requirement ID: requirement-1/)).toBeInTheDocument()
  })

  it('withholds the workspace when the scoped invitation is absent', async () => {
    vi.mocked(marketplaceApi.getManagerEventWorkspace).mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('No authorized workspace')).toBeInTheDocument()
  })

  it('reports server failure with retry affordance', async () => {
    vi.mocked(marketplaceApi.getManagerEventWorkspace).mockRejectedValue(new Error('workspace unavailable'))
    renderPage()
    expect(await screen.findByText('workspace unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('does not hand a pending invitation to quotation preparation', async () => {
    vi.mocked(marketplaceApi.getManagerEventWorkspace).mockResolvedValue([{ ...invitation, status: 'PENDING' }] as never)
    renderPage()
    expect(await screen.findByText('Invitation scope')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Prepare quotation' })).not.toBeInTheDocument()
  })

  it('renders every invitation scope and keeps historical records read-only', async () => {
    vi.mocked(marketplaceApi.getManagerEventWorkspace).mockResolvedValue([
      invitation,
      pendingInvitation,
      { ...pendingInvitation, id: 'inv-3', status: 'DECLINED', historical: true, event_detail: { id: 'event-1', name: 'Leadership summit', status: 'SUBMITTED' } },
    ] as never)
    renderPage()
    expect(await screen.findByText('Invitation ID: inv-1')).toBeInTheDocument()
    expect(screen.getByText('Invitation ID: inv-2')).toBeInTheDocument()
    expect(screen.getByText('Invitation ID: inv-3')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Prepare quotation' })).toHaveLength(1)
    expect(screen.getByText(/Historical participation is read-only/)).toBeInTheDocument()
  })
})
