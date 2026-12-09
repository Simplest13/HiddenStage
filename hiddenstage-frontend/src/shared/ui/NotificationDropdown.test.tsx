import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NotificationDropdown } from './NotificationDropdown'
import { sessionApi } from '../api/backend/session'

vi.mock('../api/backend/session', () => ({ sessionApi: { getNotifications: vi.fn(), markNotificationsRead: vi.fn() } }))
vi.mock('../api/realtime', () => ({ subscribeToRealtime: vi.fn(() => vi.fn()) }))
vi.mock('../../app/auth/useAuth', () => ({ useAuth: () => ({ status: 'authenticated', roles: ['PROVIDER'] }) }))

const invitation = {
  id: 'notification-1', title: 'New event invitation', message: 'You have been invited to respond.',
  notification_type: 'INVITATION', action_url: '/app/provider/invitations/inv-1', is_read: false,
  created_at: '2026-12-09T10:00:00Z', event: 'event-1',
} as never

describe('NotificationDropdown procurement notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(sessionApi.getNotifications).mockResolvedValue({ unread_count: 1, results: [invitation] })
    vi.mocked(sessionApi.markNotificationsRead).mockResolvedValue({ marked_read: 1 })
  })

  it('retrieves invitation notifications, shows unread count, marks read, and routes to the existing action', async () => {
    render(<MemoryRouter><NotificationDropdown /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }))
    fireEvent.click(await screen.findByText('New event invitation'))
    await waitFor(() => expect(sessionApi.markNotificationsRead).toHaveBeenCalledWith(['notification-1']))
  })

  it('handles retrieval failure without claiming an unread notification', async () => {
    vi.mocked(sessionApi.getNotifications).mockRejectedValue(new Error('notifications unavailable'))
    render(<MemoryRouter><NotificationDropdown /></MemoryRouter>)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications, 0 unread' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Notifications, 0 unread' }))
    expect(await screen.findByText('No notifications right now')).toBeInTheDocument()
  })
})
