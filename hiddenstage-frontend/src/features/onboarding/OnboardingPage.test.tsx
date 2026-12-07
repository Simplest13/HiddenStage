import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../app/providers/AppProviders'
import OnboardingPage from './OnboardingPage'
import { profilesApi } from '../../shared/api/backend/profiles'

vi.mock('../../shared/api/backend/profiles', () => ({
  profilesApi: {
    getCustomerProfile: vi.fn(),
    patchCustomerProfile: vi.fn(),
  },
}))

const authState = {
  status: 'authenticated' as const,
  roles: ['CUSTOMER' as const],
  user: { id: 'customer-1', fullName: 'Demo Customer', email: 'customer@example.test', phone: '9812345678', emailVerified: true, emailVerificationRequired: false, profileCompleted: false, accountType: 'CUSTOMER' as const },
}

describe('customer onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(profilesApi.getCustomerProfile).mockResolvedValue(null)
    vi.mocked(profilesApi.patchCustomerProfile).mockResolvedValue({} as never)
  })

  it('persists each wizard section using the current step payload', async () => {
    const user = userEvent.setup()
    render(<AppProviders authState={authState}><MemoryRouter><OnboardingPage /></MemoryRouter></AppProviders>)

    await user.type(await screen.findByRole('textbox', { name: 'Company name' }), 'Acme Technologies')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Industry' }), 'Technology and IT')
    await user.click(screen.getByRole('button', { name: /^Save and continue$/ }))
    expect(profilesApi.patchCustomerProfile).toHaveBeenCalledWith(expect.objectContaining({ organization: expect.objectContaining({ name: 'Acme Technologies' }) }))

    await user.type(await screen.findByRole('textbox', { name: 'Designation' }), 'People Operations Lead')
    await user.type(screen.getByRole('textbox', { name: 'Department' }), 'Human Resources')
    await user.click(screen.getByRole('button', { name: /^Save and continue$/ }))
    expect(profilesApi.patchCustomerProfile).toHaveBeenLastCalledWith({ representative: { designation: 'People Operations Lead', department: 'Human Resources' } })
    expect(await screen.findByRole('textbox', { name: 'PIN code' })).toBeInTheDocument()
  })
})
