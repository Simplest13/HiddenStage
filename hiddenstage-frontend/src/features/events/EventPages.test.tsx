import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import EventPages from './EventPages'
import { eventsApi } from '../../shared/api/backend/events'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { ToastProvider } from '../../shared/ui/Toast'

vi.mock('../../shared/api/backend/events', () => ({
  eventsApi: {
    categories: vi.fn(),
    eventCategories: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    submit: vi.fn(),
  },
}))

vi.mock('../../shared/api/backend/marketplace', () => ({
  marketplaceApi: {
    listEventInvitations: vi.fn(),
    inviteProvider: vi.fn(),
  },
}))

vi.mock('../../shared/api/backend/locations', () => ({
  locationsApi: {
    getStates: vi.fn().mockResolvedValue({ states: [] }),
    getCities: vi.fn().mockResolvedValue({ cities: [] }),
    lookupPincode: vi.fn().mockRejectedValue(new Error('local test lookup unavailable')),
  },
}))

vi.mock('../../shared/ui/LocationSelector', () => ({
  LocationSelector: ({ value, onChange }: { value: { pinCode: string; locality: string; city: string; state: string }; onChange: (next: typeof value) => void }) => (
    <div>
      <label>PIN code<input aria-label="PIN code" value={value.pinCode} onChange={(event) => onChange({ ...value, pinCode: event.target.value })} /></label>
      <label>Locality or Area<input aria-label="Locality or Area" value={value.locality} onChange={(event) => onChange({ ...value, locality: event.target.value })} /></label>
      <label>City<input aria-label="City" value={value.city} onChange={(event) => onChange({ ...value, city: event.target.value })} /></label>
      <label>State / Union Territory<input aria-label="State / Union Territory" value={value.state} onChange={(event) => onChange({ ...value, state: event.target.value })} /></label>
    </div>
  ),
}))

describe('EventPages - backend-authoritative event taxonomy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(eventsApi.categories).mockResolvedValue([
      { id: 'cat-1', code: 'catering', name: 'Food & Drink', description: '', sort_order: 1 },
    ])
    vi.mocked(eventsApi.eventCategories).mockResolvedValue([
      { code: 'CONFERENCE', name: 'Conference', description: '', experience_key: 'EXECUTIVE', display_order: 1, market: 'CORPORATE' },
    ])
    vi.mocked(marketplaceApi.listEventInvitations).mockResolvedValue([])
  })

  function renderPage() {
    return render(
      <ToastProvider>
        <MemoryRouter>
          <EventPages />
        </MemoryRouter>
      </ToastProvider>
    )
  }

  it('renders only enabled corporate event categories', async () => {
    renderPage()

    const select = await screen.findByLabelText(/corporate event category/i) as HTMLSelectElement
    expect(await screen.findByRole('option', { name: 'Conference' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Other/i })).not.toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'CONFERENCE' } })
    expect(select.value).toBe('CONFERENCE')
  })

  it('does not render a free-text event category override', () => {
    renderPage()

    expect(screen.queryByLabelText(/other type of event/i)).not.toBeInTheDocument()
  })

  it('keeps the category selector empty until a backend category is chosen', async () => {
    renderPage()

    const select = await screen.findByLabelText(/corporate event category/i) as HTMLSelectElement
    expect(select.value).toBe('')
  })

  function fillBasicDetails() {
    fireEvent.change(screen.getByLabelText('Request name'), { target: { value: 'Leadership summit' } })
    fireEvent.change(screen.getByLabelText(/corporate event category/i), { target: { value: 'CONFERENCE' } })
    fireEvent.change(screen.getByLabelText('Guest count'), { target: { value: '80' } })
    fireEvent.change(screen.getByLabelText('Event start date'), { target: { value: '2027-02-10' } })
    fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '10:00' } })
    fireEvent.change(screen.getByLabelText('End time'), { target: { value: '18:00' } })
  }

  function fillLocation() {
    fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '560001' } })
    fireEvent.change(screen.getByLabelText('Locality or Area'), { target: { value: 'Central Bengaluru' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Bengaluru' } })
    fireEvent.change(screen.getByLabelText('State / Union Territory'), { target: { value: 'Karnataka' } })
  }

  async function addService(category = 'catering', title = 'Executive lunch', description = 'Vegetarian buffet for the summit.') {
    fireEvent.change(await screen.findByLabelText('Service category'), { target: { value: category } })
    fireEvent.change(screen.getByLabelText('Short title'), { target: { value: title } })
    fireEvent.change(screen.getByLabelText('What do you need?'), { target: { value: description } })
    fireEvent.click(screen.getByRole('button', { name: 'Add service' }))
  }

  it('reports required fields before advancing from basic details', () => {
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Check the highlighted details before continuing.')
    expect(screen.getByText('Give your request a name of at least 3 characters.')).toBeInTheDocument()
  })

  it('rejects an end date before the event date', () => {
    renderPage()
    fillBasicDetails()
    fireEvent.change(screen.getByLabelText('Event end date'), { target: { value: '2027-02-09' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByText('The end date cannot be before the start date.')).toBeInTheDocument()
  })

  it('creates a multi-service event, edits one requirement, removes another, and publishes exact requirements', async () => {
    vi.mocked(eventsApi.create).mockResolvedValue({ id: 'event-1' } as never)
    vi.mocked(eventsApi.submit).mockResolvedValue({} as never)
    renderPage()
    fillBasicDetails()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fillLocation()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await addService('catering', 'Executive lunch', 'Vegetarian buffet for the summit.')
    await addService('catering', 'Evening snacks', 'Light snacks for the networking hour.')
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0])
    fireEvent.change(screen.getByLabelText('Short title'), { target: { value: 'Updated executive lunch' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save service' }))
    expect(screen.getByText('Updated executive lunch')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1])
    expect(screen.queryByText('Evening snacks')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish request' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Publish request' })[1])

    await waitFor(() => expect(eventsApi.submit).toHaveBeenCalledWith('event-1'))
    expect(eventsApi.create).toHaveBeenCalledWith(expect.objectContaining({
      event_date: '2027-02-10',
      end_date: '2027-02-10',
      requirements: [expect.objectContaining({ category: 'catering', title: 'Updated executive lunch', description: 'Vegetarian buffet for the summit.' })],
    }))
  })

  it('prevents duplicate publish requests while pending and reports create failure', async () => {
    let rejectCreate: ((reason?: unknown) => void) | undefined
    vi.mocked(eventsApi.create).mockImplementation(() => new Promise((_resolve, reject) => { rejectCreate = reject }) as never)
    renderPage()
    fillBasicDetails()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fillLocation()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await addService()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish request' }))
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish request' })
    fireEvent.click(confirm)
    const pendingPublish = await screen.findByRole('button', { name: /Publishing/ })
    expect(pendingPublish).toBeDisabled()
    expect(eventsApi.create).toHaveBeenCalledTimes(1)
    rejectCreate?.(new Error('The request could not be saved.'))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The request could not be saved.'))
  })

  it('reports backend create failure after the pending operation settles', async () => {
    vi.mocked(eventsApi.create).mockRejectedValue(new Error('The request could not be saved.'))
    renderPage()
    fillBasicDetails()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fillLocation()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await addService()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish request' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Publish request' })[1])

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The request could not be saved.'))
  })
})
