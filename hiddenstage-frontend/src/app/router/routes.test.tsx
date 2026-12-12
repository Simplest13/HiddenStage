import { configure, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { routeConfig } from './router'
import { AppProviders } from '../providers/AppProviders'
import type { AuthState } from '../auth/authTypes'

configure({ asyncUtilTimeout: 10000 })

const customer: AuthState = {
  status: 'authenticated',
  roles: ['CUSTOMER'],
  user: { id: 'customer-1', fullName: 'Demo Customer', email: 'customer@example.test', phone: '', emailVerified: true, emailVerificationRequired: true, profileCompleted: true, accountType: 'CUSTOMER' },
}

function renderRoute(path: string, authState?: AuthState) {
  const router = createMemoryRouter(routeConfig, { initialEntries: [path] })
  return render(<AppProviders authState={authState}><RouterProvider router={router} /></AppProviders>)
}

describe('application routes', () => {
  it('renders the public homepage', async () => {
    renderRoute('/')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/Extraordinary events/)
  })

  it('protects the internal vibe preview from anonymous public access', async () => {
    renderRoute('/theme-preview')
    expect(await screen.findByRole('heading', { name: 'Sign in to HiddenStage' })).toBeInTheDocument()
  })

  it('redirects an anonymous visitor away from a protected workspace', async () => {
    renderRoute('/app')
    expect(await screen.findByRole('heading', { name: 'Sign in to HiddenStage' })).toBeInTheDocument()
  })

  it('requires email verification before customer onboarding', async () => {
    renderRoute('/app', {
      status: 'authenticated',
      roles: ['CUSTOMER'],
      user: { id: 'customer-1', fullName: 'Demo Customer', email: 'customer@example.test', phone: '', emailVerified: false, emailVerificationRequired: true, profileCompleted: false, accountType: 'CUSTOMER' },
    })
    expect(await screen.findByRole('heading', { name: 'Verify your email address' })).toBeInTheDocument()
  })

  it('sends a verified customer without a profile to onboarding', async () => {
    renderRoute('/app', {
      status: 'authenticated',
      roles: ['CUSTOMER'],
      user: { id: 'customer-1', fullName: 'Demo Customer', email: 'customer@example.test', phone: '', emailVerified: true, emailVerificationRequired: true, profileCompleted: false, accountType: 'CUSTOMER' },
    })
    expect(await screen.findByRole('heading', { name: 'Make your organization easy to brief.' })).toBeInTheDocument()
  })

  it('keeps a provider out of the organiser workspace', async () => {
    renderRoute('/app', {
      status: 'authenticated',
      roles: ['PROVIDER'],
      user: { id: 'provider-1', fullName: 'Demo Provider', email: 'provider@example.test', phone: '', emailVerified: true, emailVerificationRequired: true, profileCompleted: true, accountType: 'PROVIDER' },
    })
    expect(await screen.findByText('This space is for an approved administrator.')).toBeInTheDocument()
  })

  it('renders the customer dashboard for a completed organiser', async () => {
    renderRoute('/app', customer)
    expect(await screen.findByRole('heading', { name: /Welcome back/ })).toBeInTheDocument()
  })

  it('admits an unverified customer when the deployment does not require verification', async () => {
    renderRoute('/app', {
      status: 'authenticated',
      roles: ['CUSTOMER'],
      user: { id: 'customer-2', fullName: 'Demo Customer', email: 'customer@example.test', phone: '', emailVerified: false, emailVerificationRequired: false, profileCompleted: false, accountType: 'CUSTOMER' },
    })
    expect(await screen.findByRole('heading', { name: 'Make your organization easy to brief.' })).toBeInTheDocument()
  })

  it('reserves the administration URL without exposing demo data', async () => {
    renderRoute('/app/admin', customer)
    expect(await screen.findByText('This space is for an approved administrator.')).toBeInTheDocument()
  })

  it('renders the administration workspace for a staff administrator', async () => {
    renderRoute('/app/admin', {
      status: 'authenticated',
      roles: ['CUSTOMER'],
      user: {
        id: 'admin-1',
        fullName: 'Platform Admin',
        email: 'admin@example.com',
        phone: '',
        emailVerified: true,
        emailVerificationRequired: false,
        profileCompleted: true,
        accountType: 'CUSTOMER',
        isStaff: true,
        isSuperuser: true,
      },
    })
    expect(await screen.findByRole('heading', { name: 'Platform Operations' })).toBeInTheDocument()
  })

  it('renders the support triage inbox for a staff administrator', async () => {
    renderRoute('/app/admin/triage', {
      status: 'authenticated',
      roles: ['CUSTOMER'],
      user: {
        id: 'admin-1',
        fullName: 'Platform Admin',
        email: 'admin@example.com',
        phone: '',
        emailVerified: true,
        emailVerificationRequired: false,
        profileCompleted: true,
        accountType: 'CUSTOMER',
        isStaff: true,
        isSuperuser: true,
      },
    })
    expect(await screen.findByRole('heading', { name: 'Support Triage Inbox' })).toBeInTheDocument()
  })

  it('renders corporate CRM, report review and release status for staff only', async () => {
    const admin = {
      status: 'authenticated' as const,
      roles: ['CUSTOMER'] as const,
      user: {
        id: 'admin-1',
        fullName: 'Platform Admin',
        email: 'admin@example.com',
        phone: '',
        emailVerified: true,
        emailVerificationRequired: false,
        profileCompleted: true,
        accountType: 'CUSTOMER' as const,
        isStaff: true,
        isSuperuser: true,
      },
    }
    renderRoute('/app/admin/customers', admin)
    expect(await screen.findByRole('heading', { name: 'Corporate Customers' })).toBeInTheDocument()

    renderRoute('/app/admin/reports', admin)
    expect(await screen.findByRole('heading', { name: 'Communication Reports' })).toBeInTheDocument()

    renderRoute('/app/admin/release-status', admin)
    expect(await screen.findByRole('heading', { name: 'Release Status' })).toBeInTheDocument()
  })

  it('keeps a non-staff customer out of the support triage inbox', async () => {
    renderRoute('/app/admin/triage', customer)
    expect(await screen.findByText('This space is for an approved administrator.')).toBeInTheDocument()
  })

  it('renders provider onboarding and specialty dynamic category flow', async () => {
    renderRoute('/onboarding/provider', {
      status: 'authenticated',
      roles: ['PROVIDER'],
      user: {
        id: 'provider-1',
        fullName: 'Demo Provider',
        email: 'provider@example.test',
        phone: '',
        emailVerified: true,
        emailVerificationRequired: true,
        profileCompleted: false,
        accountType: 'PROVIDER',
      },
    })
    expect(await screen.findByRole('heading', { name: 'Build your HiddenStage profile.' })).toBeInTheDocument()
  })
})
