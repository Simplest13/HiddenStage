import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AcceptQuoteDialog } from './MarketplaceUI'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { ToastProvider } from '../../shared/ui'

vi.mock('../../shared/api/backend/marketplace', () => ({
  marketplaceApi: {
    acceptQuotation: vi.fn(),
  },
}))

describe('commercial award handover', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requires explicit confirmation and sends exact revision and requirement identity', async () => {
    const quotation = {
      id: 'quotation-1',
      event: 'event-1',
      event_name: 'Leadership summit',
      provider: 'provider-1',
      provider_display_name: 'Executive Studio',
      provider_profile_id: 'profile-1',
      status: 'OPEN',
      current_revision: 'revision-1',
      created_at: '2026-12-10T10:00:00Z',
      updated_at: '2026-12-10T10:00:00Z',
      revisions: [],
    } as never
    const revision = {
      id: 'revision-1',
      revision_number: 1,
      status: 'SUBMITTED',
      notes: '',
      valid_until: '2027-01-31',
      total_paise: 250000,
      submitted_at: '2026-12-10T10:00:00Z',
      created_at: '2026-12-10T10:00:00Z',
      is_acceptance_eligible: true,
      items: [
        {
          id: 'item-1',
          requirement: 'requirement-1',
          requirement_title: 'Executive lunch',
          kind: 'LINE',
          package_key: '',
          title: 'Executive lunch',
          description: '',
          amount_paise: 250000,
          position: 0,
        },
      ],
    } as never

    vi.mocked(marketplaceApi.acceptQuotation).mockResolvedValue({ id: 'commitment-1' } as never)
    const onAccepted = vi.fn()
    const onClose = vi.fn()

    render(
      <ToastProvider>
        <MemoryRouter>
          <AcceptQuoteDialog
            quotation={quotation}
            revision={revision}
            event={null}
            onClose={onClose}
            onAccepted={onAccepted}
          />
        </MemoryRouter>
      </ToastProvider>,
    )

    expect(marketplaceApi.acceptQuotation).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: /Executive lunch/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm selection' }))

    await waitFor(() => expect(marketplaceApi.acceptQuotation).toHaveBeenCalledTimes(1))
    expect(marketplaceApi.acceptQuotation).toHaveBeenCalledWith('quotation-1', {
      revision_id: 'revision-1',
      package_keys: [],
      requirement_ids: ['requirement-1'],
    })
    expect(onAccepted).toHaveBeenCalledTimes(1)
  })
})
