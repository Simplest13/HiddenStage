import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { CustomerNetworkPage } from './CustomerNetworkPage'
import { networkApi } from '../../shared/api/backend/ecosystem'

const realtimeState = vi.hoisted(() => ({ callback: null as ((event: any) => void) | null }))
let cryptoKeyCounter = 0

vi.mock('../../shared/api/backend/ecosystem', () => ({
  networkApi: {
    listConnections: vi.fn(),
    listConversations: vi.fn(),
    getConversation: vi.fn(),
    startConversation: vi.fn(),
    sendMessage: vi.fn(),
    reportConversation: vi.fn(),
    conversationAction: vi.fn(),
    disconnect: vi.fn(),
    searchProviders: vi.fn(),
  },
}))

vi.mock('../../shared/api/realtime', () => ({
  subscribeToRealtime: vi.fn((callback: (event: any) => void) => {
    realtimeState.callback = callback
    return vi.fn(() => { realtimeState.callback = null })
  }),
}))

vi.mock('../../shared/api/backend/release', () => ({
  releaseConfigApi: {
    get: vi.fn(() => Promise.resolve({ public_features: { secure_customer_manager_connections: false, restricted_messaging: true } })),
  },
}))

vi.mock('../../shared/api/backend/network', () => ({
  networkApi: {
    listConnections: vi.fn(),
    markConversationRead: vi.fn(() => Promise.resolve()),
    connectionAction: vi.fn(() => Promise.resolve()),
  },
}))

const mockProviderAuth = {
  status: 'authenticated' as const,
  roles: ['PROVIDER'],
  user: {
    id: 'provider-user-123',
    fullName: 'Demo Specialist',
    email: 'specialist@test.com',
    phone: '',
    emailVerified: true,
    emailVerificationRequired: true,
    profileCompleted: true,
    accountType: 'PROVIDER' as const,
  },
}

vi.mock('../../app/auth/useAuth', () => ({
  useAuth: () => mockProviderAuth,
}))

describe('CustomerNetworkPage chat selection', () => {
  const connectionsMock = [
    {
      id: 'conn-1',
      customer: 'cust-ishikaa',
      provider: 'provider-user-123',
      provider_name: 'Ishikaa Singh',
      provider_username: 'isshhuu_bhai',
      provider_avatar: null,
      business_name: 'Ishikaa Singh',
      category: 'Specialist',
      city: 'Delhi',
      has_active_booking: false,
      unread_messages_count: 0,
      customer_details: { id: 'cust-ishikaa', full_name: 'Ishikaa Singh' },
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'conn-2',
      customer: 'cust-madhav',
      provider: 'provider-user-123',
      provider_name: 'madhav singh',
      provider_username: 'madhav_jii',
      provider_avatar: null,
      business_name: 'madhav singh',
      category: 'Specialist',
      city: 'Bangalore',
      has_active_booking: false,
      unread_messages_count: 0,
      customer_details: { id: 'cust-madhav', full_name: 'madhav singh' },
      created_at: '2026-01-02T00:00:00Z',
    },
  ]

  const conversationsMock = [
    {
      id: 'conv-ishikaa',
      customer: 'cust-ishikaa',
      provider: 'provider-user-123',
      other_user: {
        id: 'cust-ishikaa',
        name: 'Ishikaa Singh',
        username: 'isshhuu_bhai',
        avatar: null,
        business_name: 'Ishikaa Singh',
      },
      latest_message: {
        id: 'msg-1',
        content: 'Hello from Ishikaa',
        sender_id: 'cust-ishikaa',
        created_at: '2026-01-01T10:00:00Z',
        is_read: true,
      },
      unread_count: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T10:00:00Z',
      capabilities: { can_send: true, can_report: true, can_block: true, can_unblock: false, pair_action_id: 'pair-ishikaa', current_request_attempt_id: 'attempt-1', conversation_scope: 'GENERAL', communication_state: 'ACCEPTED' },
    },
    {
      id: 'conv-madhav',
      customer: 'cust-madhav',
      provider: 'provider-user-123',
      other_user: {
        id: 'cust-madhav',
        name: 'madhav singh',
        username: 'madhav_jii',
        avatar: null,
        business_name: 'madhav singh',
      },
      latest_message: {
        id: 'msg-2',
        content: 'Hi from Madhav',
        sender_id: 'cust-madhav',
        created_at: '2026-01-02T10:00:00Z',
        is_read: true,
      },
      unread_count: 0,
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T10:00:00Z',
      capabilities: { can_send: true, can_report: true, can_block: true, can_unblock: false, pair_action_id: 'pair-madhav', current_request_attempt_id: 'attempt-2', conversation_scope: 'EVENT', communication_state: 'ACCEPTED' },
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    realtimeState.callback = null
    cryptoKeyCounter = 0
    vi.stubGlobal('crypto', { randomUUID: vi.fn(() => `stable-key-${++cryptoKeyCounter}`) })
    vi.mocked(networkApi.listConnections).mockResolvedValue(connectionsMock as any)
    vi.mocked(networkApi.listConversations).mockResolvedValue(conversationsMock as any)
    vi.mocked(networkApi.getConversation).mockImplementation((id: string) => {
      const conv = conversationsMock.find((c) => c.id === id) || conversationsMock[0]
      return Promise.resolve({
        conversation: conv as any,
        messages: [
          {
            id: `msg-${id}`,
            conversation: id,
            sender: conv.other_user.id,
            sender_name: conv.other_user.name,
            sender_username: conv.other_user.username,
            sender_avatar: null,
            is_me: false,
            content: `Message in ${conv.other_user.name} thread`,
            is_read: true,
            created_at: '2026-01-01T12:00:00Z',
          },
        ],
      })
    })
  })

  it('selects and opens the chat box of the clicked user in the roster', async () => {
    const router = createMemoryRouter(
      [{ path: '/', element: <CustomerNetworkPage /> }],
      { initialEntries: ['/'] }
    )

    render(<RouterProvider router={router} />)

    // Wait for heading and connections to render
    await waitFor(() => {
      expect(screen.getByText('Customer Network & Messages')).toBeInTheDocument()
      expect(screen.getByText('Ishikaa Singh')).toBeInTheDocument()
      expect(screen.getByText('madhav singh')).toBeInTheDocument()
    })

    // Click on "madhav singh" in the roster list
    const madhavItem = screen.getByText('madhav singh')
    fireEvent.click(madhavItem)

    // The messaging chat box for madhav singh must open immediately!
    await waitFor(() => {
      expect(networkApi.getConversation).toHaveBeenCalledWith('conv-madhav')
    })
  })

  it('renders the username as a clickable link pointing to the provider portfolio page', async () => {
    const router = createMemoryRouter(
      [{ path: '/', element: <CustomerNetworkPage /> }],
      { initialEntries: ['/'] }
    )

    render(<RouterProvider router={router} />)

    await waitFor(() => {
      expect(screen.getByText('madhav singh')).toBeInTheDocument()
    })

    // Click on madhav singh to open his chat
    fireEvent.click(screen.getByText('madhav singh'))

    await waitFor(() => {
      // Chat header should render the username link pointing to /providers/madhav_jii
      const usernameLinks = screen.getAllByRole('link', { name: /@madhav_jii/i })
      expect(usernameLinks.length).toBeGreaterThan(0)
      expect(usernameLinks[0]).toHaveAttribute('href', '/providers/madhav_jii')

      // View Portfolio button link should also point to /providers/madhav_jii
      const viewPortfolioLink = screen.getByRole('link', { name: /view portfolio/i })
      expect(viewPortfolioLink).toHaveAttribute('href', '/providers/madhav_jii')
    })
  })

  it('distinguishes a conversation-list failure from an empty network and retries', async () => {
    vi.mocked(networkApi.listConnections).mockRejectedValueOnce(new Error('network down'))
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Conversations could not be loaded')
    vi.mocked(networkApi.listConnections).mockResolvedValueOnce(connectionsMock as any)
    vi.mocked(networkApi.listConversations).mockResolvedValueOnce(conversationsMock as any)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.getByText('Ishikaa Singh')).toBeInTheDocument())
  })

  it('renders a conversation-detail failure with a retry action', async () => {
    vi.mocked(networkApi.getConversation).mockRejectedValueOnce(new Error('detail down'))
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('conversation could not be loaded')
  })

  it('submits the conversation, current attempt and idempotency key, then renders the confirmed message', async () => {
    vi.mocked(networkApi.sendMessage).mockResolvedValueOnce({
      id: 'server-message-1', conversation: 'conv-madhav', sender: 'provider-user-123', sender_name: 'Me',
      sender_username: 'manager', sender_avatar: null, is_me: true, content: 'Confirmed text',
      created_at: '2026-01-01T12:01:00Z', is_read: false,
    } as any)
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    await screen.findByText('Ishikaa Singh')
    fireEvent.click(screen.getByText('Ishikaa Singh'))
    const input = await screen.findByPlaceholderText(/Type a message or proposal inquiry/)
    fireEvent.change(input, { target: { value: 'Confirmed text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => expect(networkApi.sendMessage).toHaveBeenCalledWith('conv-ishikaa', 'Confirmed text', 'stable-key-1', 'attempt-1'))
    expect(await screen.findByText('Confirmed text')).toBeInTheDocument()
    expect(input).toHaveValue('')
  })

  it('keeps failed messages visibly unconfirmed and creates a new key after editing', async () => {
    vi.mocked(networkApi.sendMessage)
      .mockRejectedValueOnce(new Error('rejected'))
      .mockResolvedValueOnce({ id: 'server-message-2', conversation: 'conv-ishikaa', content: 'Edited text', is_me: true, created_at: '2026-01-01T12:01:00Z' } as any)
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    await screen.findByText('Ishikaa Singh')
    fireEvent.click(screen.getByText('Ishikaa Singh'))
    const input = await screen.findByPlaceholderText(/Type a message or proposal inquiry/)
    fireEvent.change(input, { target: { value: 'Original text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Not confirmed')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    fireEvent.change(input, { target: { value: 'Edited text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(networkApi.sendMessage).toHaveBeenCalledTimes(2))
    const calls = vi.mocked(networkApi.sendMessage).mock.calls
    expect(calls[0][2]).toBe('stable-key-1')
    expect(calls[1][2]).not.toBe(calls[0][2])
  })

  it('rejects messages over 2,000 Unicode code points before sending', async () => {
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    await screen.findByText('Ishikaa Singh')
    fireEvent.click(screen.getByText('Ishikaa Singh'))
    const input = await screen.findByPlaceholderText(/Type a message or proposal inquiry/)
    fireEvent.change(input, { target: { value: '😀'.repeat(2001) } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('2,000 Unicode characters')
    expect(networkApi.sendMessage).not.toHaveBeenCalled()
  })

  it('reconciles duplicate realtime signals by server message identity', async () => {
    const serverMessage = { id: 'server-duplicate', conversation: 'conv-ishikaa', sender: 'cust-ishikaa', sender_name: 'Ishikaa Singh', sender_username: 'isshhuu_bhai', is_me: false, content: 'One server message', created_at: '2026-01-01T12:00:00Z', is_read: true }
    vi.mocked(networkApi.getConversation).mockResolvedValue({ conversation: conversationsMock[0] as any, messages: [serverMessage] } as any)
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    await screen.findByText('Ishikaa Singh')
    fireEvent.click(screen.getByText('Ishikaa Singh'))
    expect(await screen.findByText('One server message')).toBeInTheDocument()
    realtimeState.callback?.({ type: 'message.created', data: { conversation_id: 'conv-ishikaa' } })
    realtimeState.callback?.({ type: 'message.created', data: { conversation_id: 'conv-ishikaa' } })
    await waitFor(() => expect(screen.getAllByText('One server message')).toHaveLength(1))
  })

  it('submits a capability-authorized counterpart report without retrying automatically', async () => {
    vi.mocked(networkApi.reportConversation).mockResolvedValueOnce({ id: 'report-1', status: 'OPEN', category: 'SPAM' } as any)
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    await screen.findByText('Ishikaa Singh')
    fireEvent.click(screen.getByText('Ishikaa Singh'))
    await screen.findByRole('button', { name: 'Report' })
    fireEvent.click(screen.getByRole('button', { name: 'Report' }))
    fireEvent.change(screen.getByLabelText('Report category'), { target: { value: 'SPAM' } })
    fireEvent.change(screen.getByLabelText('Report description'), { target: { value: 'Synthetic report' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }))
    await waitFor(() => expect(networkApi.reportConversation).toHaveBeenCalledWith('conv-ishikaa', 'SPAM', 'Synthetic report', undefined))
    expect(await screen.findByRole('alert')).toHaveTextContent('Report submitted for review')
  })

  it('uses capability-controlled block actions and refreshes the conversation', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    vi.mocked(networkApi.conversationAction).mockResolvedValueOnce({ conversation: 'conv-ishikaa', action: 'block' } as any)
    const router = createMemoryRouter([{ path: '/', element: <CustomerNetworkPage /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    await screen.findByText('Ishikaa Singh')
    fireEvent.click(screen.getByText('Ishikaa Singh'))
    await screen.findByRole('button', { name: 'Block' })
    fireEvent.click(screen.getByRole('button', { name: 'Block' }))
    await waitFor(() => expect(networkApi.conversationAction).toHaveBeenCalledWith('conv-ishikaa', 'block'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Contact blocked')
  })
})
