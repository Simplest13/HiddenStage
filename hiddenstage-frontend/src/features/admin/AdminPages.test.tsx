import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../app/providers/AppProviders'
import type { AuthState } from '../../app/auth/authTypes'
import { clearApiDataCache } from '../../shared/api/backend/useApiData'
import AdminPages from './AdminPages'

const api = vi.hoisted(() => ({
  overview: vi.fn(), listUsers: vi.fn(), listCategories: vi.fn(), listCustomers: vi.fn(), getCustomer: vi.fn(),
  listProviders: vi.fn(), listEvents: vi.fn(), listCommitments: vi.fn(), verifyProvider: vi.fn(), toggleProviderFeatured: vi.fn(),
  listCommunicationReports: vi.fn(), reviewCommunicationReport: vi.fn(), getReleaseStatus: vi.fn(),
  listBusinesses: vi.fn(), listTriage: vi.fn(), listAudit: vi.fn(),
}))

vi.mock('../../shared/api/backend/admin', () => ({ adminApi: api }))

const admin: AuthState = {
  status: 'authenticated', roles: ['CUSTOMER'], user: {
    id: 'admin-1', fullName: 'Platform Admin', email: 'admin@example.test', phone: '',
    emailVerified: true, emailVerificationRequired: false, profileCompleted: true,
    accountType: 'CUSTOMER', isStaff: true, isSuperuser: true,
  },
}

const metrics = {
  users: { total: 4, customers: 2, providers: 1, staff: 1 },
  providers: { verified: 1, pending: 0, featured: 0 },
  commitments: { active: 1, active_total_paise: 125000 },
  events: { total: 3, submitted: 2, draft: 1 },
}

const customer = {
  id: 'customer-profile-1', email: 'buyer@example.test', full_name: 'Buyer', is_active: true,
  email_verified: true, organization_name: 'Acme Events', organization_type: 'CUSTOMER_ORGANIZATION',
  organization_active: true, representative: { role: 'PRIMARY', designation: 'Procurement', department: 'Events', is_active: true },
  pin_code: '560001', locality: 'MG Road', city: 'Bengaluru', state: 'Karnataka', completed_at: '2026-01-01',
  created_at: '2026-01-01', updated_at: '2026-01-01',
}

function renderPage(page: string) {
  const router = createMemoryRouter([
    { path: '*', handle: { page }, element: <AdminPages /> },
  ], { initialEntries: ['/'] })
  return render(<AppProviders authState={admin}><RouterProvider router={router} /></AppProviders>)
}

beforeEach(() => {
  vi.clearAllMocks()
  clearApiDataCache()
  api.overview.mockResolvedValue({ metrics, recent_audit: [] })
  api.listUsers.mockResolvedValue([])
  api.listCategories.mockResolvedValue([])
  api.listCustomers.mockResolvedValue([customer])
  api.listProviders.mockResolvedValue([])
  api.listEvents.mockResolvedValue([])
  api.listCommitments.mockResolvedValue([])
  api.listCommunicationReports.mockResolvedValue([])
  api.getReleaseStatus.mockResolvedValue({ public_features: { restricted_messaging: false, automated_payments: false } })
  api.listBusinesses.mockResolvedValue([])
  api.listTriage.mockResolvedValue([])
  api.listAudit.mockResolvedValue([])
})

describe('administration workspace', () => {
  it('renders authoritative dashboard values and labels commitment value as agreed total', async () => {
    renderPage('adminOverview')
    expect(await screen.findByText('Platform Operations')).toBeInTheDocument()
    expect(await screen.findByText(/₹1,250/)).toBeInTheDocument()
    expect(screen.getByText(/agreed total/)).toBeInTheDocument()
    expect(screen.queryByText(/revenue/i)).not.toBeInTheDocument()
  })

  it('covers loading, failure, retry and empty customer states', async () => {
    let resolveOverview!: (value: unknown) => void
    api.overview.mockImplementationOnce(() => new Promise((resolve) => { resolveOverview = resolve }))
    renderPage('adminOverview')
    expect(await screen.findByText('Loading platform metrics')).toBeInTheDocument()
    await act(async () => { resolveOverview({ metrics, recent_audit: [] }) })
    expect(await screen.findByText('Platform Operations')).toBeInTheDocument()

    api.listCustomers.mockResolvedValueOnce([])
    renderPage('adminCustomers')
    expect(await screen.findByText('No corporate customers')).toBeInTheDocument()
  })

  it('retries a failed dashboard request', async () => {
    api.overview.mockRejectedValueOnce(new Error('metrics unavailable')).mockResolvedValueOnce({ metrics, recent_audit: [] })
    renderPage('adminOverview')
    expect(await screen.findByText('metrics unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Platform Operations')).toBeInTheDocument()
  })

  it('searches and filters customers, then opens detail without stale response overwrite', async () => {
    const first: typeof customer = { ...customer, id: 'customer-1', organization_name: 'First Org' }
    const second: typeof customer = { ...customer, id: 'customer-2', organization_name: 'Second Org' }
    api.listCustomers.mockImplementation((params?: { q?: string }) => Promise.resolve(
      params?.q === 'First' ? [first] : params?.q === 'Second' ? [second] : [first, second]
    ))
    let resolveFirst!: (value: unknown) => void
    let resolveSecond!: (value: unknown) => void
    api.getCustomer.mockImplementation((id: string) => new Promise((resolve) => {
      if (id === 'customer-1') resolveFirst = resolve
      else resolveSecond = resolve
    }))
    renderPage('adminCustomers')
    expect(await screen.findByText('First Org')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search corporate customers'), { target: { value: 'First' } })
    await waitFor(() => expect(api.listCustomers).toHaveBeenCalledWith(expect.objectContaining({ q: 'First' })))
    fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0])
    fireEvent.change(screen.getByLabelText('Search corporate customers'), { target: { value: 'Second' } })
    await waitFor(() => expect(api.listCustomers).toHaveBeenCalledWith(expect.objectContaining({ q: 'Second' })))
    fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0])
    await act(async () => { resolveSecond({ ...second, procurement: { event_count: 2, submitted_event_count: 1, commitment_count: 1, active_commitment_count: 1 } }) })
    await act(async () => { resolveFirst({ ...first, procurement: { event_count: 1, submitted_event_count: 1, commitment_count: 0, active_commitment_count: 0 } }) })
    expect(await screen.findByRole('heading', { name: 'Second Org' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'First Org' })).not.toBeInTheDocument()
  })

  it('renders release controls and keeps messaging and payments disabled', async () => {
    renderPage('adminReleaseStatus')
    expect(await screen.findByText('Release Status')).toBeInTheDocument()
    expect(screen.getByText('restricted_messaging')).toBeInTheDocument()
    expect(screen.getByText('automated_payments')).toBeInTheDocument()
    expect(screen.getAllByText('Disabled')).toHaveLength(2)
  })

  it('handles provider verification failure and prevents duplicate featured mutations', async () => {
    const provider = { id: 'provider-1', user_id: 'user-1', user_email: 'manager@example.test', user_full_name: 'Manager', user_is_active: true, display_name: 'Studio', kind: 'MANAGER', contact: '', description: '', business_name: 'Studio', verification_status: 'PENDING', is_featured: false, completed_at: null, services: [], coverage: [], created_at: '2026-01-01', updated_at: '2026-01-01' }
    api.listProviders.mockResolvedValue([provider])
    api.verifyProvider.mockRejectedValue(new Error('verification denied'))
    let resolveFeatured!: (value: unknown) => void
    api.toggleProviderFeatured.mockImplementation(() => new Promise((resolve) => { resolveFeatured = resolve }))
    renderPage('adminReviews')
    expect(await screen.findByText('Studio')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Verify / Review' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit Decision' }))
    expect(await screen.findByText('verification denied')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '☆ Set as Featured' }))
    fireEvent.click(screen.getByRole('button', { name: 'Updating...' }))
    expect(api.toggleProviderFeatured).toHaveBeenCalledTimes(1)
    await act(async () => { resolveFeatured(provider) })
  })

  it('reviews reports, refreshes after success and surfaces permission failure', async () => {
    const report = { id: 'report-1', category: 'SPAM', status: 'OPEN', description: 'Report', reporter_id: 'a', reported_user_id: 'b', conversation_id: null, message_id: null, reviewer_id: null, review_outcome: '', reviewed_at: null, created_at: '2026-01-01' }
    api.listCommunicationReports.mockResolvedValue([report])
    api.reviewCommunicationReport.mockResolvedValue({ ...report, status: 'RESOLVED' })
    renderPage('adminReports')
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }))
    fireEvent.change(screen.getByLabelText('Review outcome'), { target: { value: 'Resolved' } })
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    await waitFor(() => expect(api.reviewCommunicationReport).toHaveBeenCalledWith('report-1', { status: 'RESOLVED', outcome: 'Resolved' }))
    await waitFor(() => expect(api.listCommunicationReports).toHaveBeenCalledTimes(2))

    api.reviewCommunicationReport.mockRejectedValueOnce(new Error('permission denied'))
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }))
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    expect(await screen.findByText('permission denied')).toBeInTheDocument()
  })
})
