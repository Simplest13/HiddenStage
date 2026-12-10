import { render, screen, fireEvent } from '@testing-library/react'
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
    expect(screen.queryByRole('option', { name: 'Conference' })).toBeInTheDocument()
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
})
