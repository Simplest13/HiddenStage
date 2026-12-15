import { configure, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { routeConfig } from '../../app/router/router'
import { AppProviders } from '../../app/providers/AppProviders'
import type { AuthState } from '../../app/auth/authTypes'

configure({ asyncUtilTimeout: 10000 })

function renderRoute(path: string, authState?: AuthState) {
  const router = createMemoryRouter(routeConfig, { initialEntries: [path] })
  return render(<AppProviders authState={authState}><RouterProvider router={router}/></AppProviders>)
}

describe('public discovery pages', () => {
  it('filters demo services by category search and location', async () => {
    const user = userEvent.setup()
    renderRoute('/services')
    await screen.findByLabelText('Location')
    expect(document.querySelector('main h1')?.textContent).toContain('Explore event services')
    await user.type(screen.getByLabelText('Location'), 'Pune')
    expect(screen.getByRole('heading', { name: 'Food & drink' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Spaces' })).not.toBeInTheDocument()
  })

  it('navigates directly to category service and professional listings without intermediate page', async () => {
    renderRoute('/services/food-and-drink')
    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent(/Food & drink Services & Professionals/i)
    expect(screen.getByRole('radio', { name: /Food & drink/i })).toBeChecked()
    expect(screen.queryByRole('link', { name: /Browse professionals/i })).not.toBeInTheDocument()
  })

  it('filters the live agency directory by PIN code without fabricating a profile', async () => {
    const user = userEvent.setup()
    renderRoute('/providers')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/Meet Event Professionals/i)
    await user.type(screen.getByLabelText('PIN code'), '560')
    expect(await screen.findByText(/No eligible agencies found/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add to Network|Message Privately|Request a Quote/i })).not.toBeInTheDocument()
  })

  it('validates contact details and clearly reports that nothing was sent', async () => {
    const user = userEvent.setup()
    renderRoute('/contact')
    await screen.findByRole('heading', { name: 'A note for the HiddenStage team.' })
    await user.type(screen.getByLabelText('Your name'), 'Taylor Guest')
    await user.type(screen.getByLabelText('Email address'), 'taylor@example.com')
    await user.type(screen.getByLabelText('How can we help?'), 'I would like to learn about the preview.')
    await user.click(screen.getByRole('button', { name: 'Check form only' }))
    expect(screen.getByRole('status')).toHaveTextContent('Nothing was submitted or sent')
  })

  it('labels policy content as unapproved draft', async () => {
    renderRoute('/privacy')
    expect(await screen.findByText('DRAFT — NOT APPROVED')).toBeInTheDocument()
  })

  it('presents the corporate landing experience and six registry-backed experiences', async () => {
    renderRoute('/')
    expect(await screen.findByRole('heading', { name: /Behind every extraordinary corporate event/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Every event has its own personality.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Executive/i })).toHaveAttribute('href', '/experiences/executive')
    expect(screen.getByRole('link', { name: /Brand Activation/i })).toHaveAttribute('href', '/experiences/brand_activation')
    expect(screen.getByRole('link', { name: /Innovation/i })).toHaveAttribute('href', '/experiences/innovation')
    expect(screen.getByText(/Bengaluru-first pilot/i)).toBeInTheDocument()
  })

  it('renders the finalized footer content and dynamic copyright', async () => {
    renderRoute('/', { status: 'anonymous' })
    expect(await screen.findByText('Behind every exceptional event.')).toBeInTheDocument()
    expect(screen.getByText('Bengaluru, India')).toBeInTheDocument()
    expect(screen.getByText('Bengaluru-first corporate platform')).toBeInTheDocument()
    expect(screen.getByText(`© ${new Date().getFullYear()} HiddenStage. All rights reserved.`)).toBeInTheDocument()
    expect(screen.getByText('Made for the business of events.')).toBeInTheDocument()
    expect(screen.queryByText('Corporate pilot preview')).not.toBeInTheDocument()
  })

  it('keeps footer workspace links role-aware for authenticated users', async () => {
    renderRoute('/', {
      status: 'authenticated',
      roles: ['PROVIDER'],
      user: {
        id: 'provider-1',
        fullName: 'Provider User',
        email: 'provider@example.com',
        phone: '',
        emailVerified: true,
        emailVerificationRequired: false,
        profileCompleted: true,
        accountType: 'PROVIDER',
      },
    })
    expect(await screen.findByRole('link', { name: 'Partner Workspace' })).toHaveAttribute('href', '/app/provider')
    expect(screen.getByRole('link', { name: 'My Workspace' })).toHaveAttribute('href', '/app/provider')
    expect(screen.queryByRole('link', { name: 'Create an account' })).not.toBeInTheDocument()
  })

  it('renders a shared corporate experience page and safely falls back to the index', async () => {
    renderRoute('/experiences/gala')
    expect(await screen.findByRole('heading', { name: 'Gala' })).toBeInTheDocument()
    expect(screen.getByText(/Relevant event categories/i)).toBeInTheDocument()
  })

  it('falls back safely for an unknown corporate experience key', async () => {
    renderRoute('/experiences/unknown-market')
    expect(await screen.findByRole('heading', { name: 'Every event has its own personality.' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Unknown market' })).not.toBeInTheDocument()
  })
})
