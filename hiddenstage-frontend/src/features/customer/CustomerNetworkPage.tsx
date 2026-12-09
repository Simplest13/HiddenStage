import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { providerDetailPath, routes } from '../../app/routes/routePaths'
import { networkApi } from '../../shared/api/backend/ecosystem'
import { networkApi as secureNetworkApi } from '../../shared/api/backend/network'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { formatPaise, revisionStatusLabels } from '../../shared/api/backend/format'
import { subscribeToRealtime } from '../../shared/api/realtime'
import type { ApiChatMessage, ApiCommitment, ApiConversation, ApiCustomerConnection, ApiQuotation } from '../../shared/api/backend/types'
import { AvatarImage, Badge, Button, ButtonLink, Card, Spinner, useToast } from '../../shared/ui'
import { Icon } from '../../shared/ui/Icon'
import { useAuth } from '../../app/auth/useAuth'
import { releaseConfigApi } from '../../shared/api/backend/release'
import { useApiData } from '../../shared/api/backend/useApiData'
import '../network/network.css'

function getConnectionPartnerId(
  conn: ApiCustomerConnection,
  currentUserId?: string,
  isProviderRole?: boolean
): string {
  if (conn.customer_details?.id && conn.customer_details.id !== currentUserId) {
    return conn.customer_details.id
  }
  if (conn.customer && conn.customer !== currentUserId) {
    return conn.customer
  }
  if (conn.provider && conn.provider !== currentUserId) {
    return conn.provider
  }
  if (isProviderRole) {
    return conn.customer || conn.customer_details?.id || conn.provider
  }
  return conn.provider || conn.customer || ''
}

function findConversationForPartner(
  convList: ApiConversation[],
  connId: string,
  partnerId: string,
  currentUserId?: string
): ApiConversation | undefined {
  return convList.find((c) => {
    if (c.id === connId) return true
    if (partnerId && c.other_user?.id === partnerId) return true
    if (partnerId && currentUserId) {
      if (c.customer === partnerId && c.customer !== currentUserId) return true
      if (c.provider === partnerId && c.provider !== currentUserId) return true
    }
    return false
  })
}

export function CustomerNetworkPage() {
  const auth = useAuth()
  const release = useApiData(() => releaseConfigApi.get(), [], { key: 'customer-network-release-config', ttlMs: 300_000 })
  const secureConnectionsEnabled = release.data?.public_features?.secure_customer_manager_connections === true
  const messagingEnabled = release.data?.public_features?.restricted_messaging === true
  const isProvider = auth.status === 'authenticated' && auth.roles.includes('PROVIDER') && !auth.roles.includes('CUSTOMER')
  const currentUserId = (auth as any).user?.id
  const [searchParams] = useSearchParams()

  const [connections, setConnections] = useState<ApiCustomerConnection[]>([])
  const [conversations, setConversations] = useState<ApiConversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [activeConv, setActiveConv] = useState<ApiConversation | null>(null)
  const [messages, setMessages] = useState<ApiChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [messageError, setMessageError] = useState('')
  const [conversationRetryNonce, setConversationRetryNonce] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [messageText, setMessageText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [failedDraft, setFailedDraft] = useState<{ content: string; idempotencyKey: string } | null>(null)
  const [reporting, setReporting] = useState(false)
  const [reportDraft, setReportDraft] = useState<{ messageId?: string; category: string; description: string } | null>(null)
  const [eventContext, setEventContext] = useState<{ quotation?: ApiQuotation; commitment?: ApiCommitment } | null>(null)

  // Live suggestions for left search bar
  const [liveSuggestions, setLiveSuggestions] = useState<any[]>([])
  const [searchingSuggestions, setSearchingSuggestions] = useState(false)
  const [connectingSuggestionId, setConnectingSuggestionId] = useState<string | null>(null)

  // Find & Add Specialists Modal
  const [showFindModal, setShowFindModal] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)
  const [connectingId, setConnectingId] = useState<string | null>(null)

  useEffect(() => {
    const eventId = activeConv?.event
    if (!isProvider || !eventId) { setEventContext(null); return }
    let cancelled = false
    Promise.all([marketplaceApi.listProviderQuotations(), marketplaceApi.listProviderCommitments()])
      .then(([quotations, commitments]) => {
        if (cancelled) return
        setEventContext({
          quotation: quotations.find((quotation) => quotation.event === eventId),
          commitment: commitments.find((commitment) => commitment.event === eventId),
        })
      })
      .catch(() => { if (!cancelled) setEventContext(null) })
    return () => { cancelled = true }
  }, [isProvider, activeConv?.event])

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const retryKeyRef = useRef<string | null>(null)
  const modalSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  async function loadData() {
    try {
      setLoading(true)
      setLoadError('')
      const conns = secureConnectionsEnabled
        ? await secureNetworkApi.listConnections()
        : await networkApi.listConnections()
      const convs = await networkApi.listConversations()
      setConnections(conns)
      setConversations(convs)
      if (convs.length > 0 && !activeConvId) {
        setActiveConvId(convs[0].id)
      }
    } catch {
      setLoadError('Conversations could not be loaded. Retry to try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [secureConnectionsEnabled, messagingEnabled])

  // Deep-linking: auto-select chat based on URL search query (?user= or ?convId= or ?provider= or ?conv=)
  useEffect(() => {
    const targetUserId = searchParams.get('userId') || searchParams.get('providerId') || searchParams.get('user')
    const targetConvId = searchParams.get('convId') || searchParams.get('conversation') || searchParams.get('conv')
    const targetEventId = searchParams.get('eventId') || undefined
    if (targetConvId) {
      setActiveConvId(targetConvId)
    } else if (targetUserId && conversations.length > 0) {
      const match = conversations.find(
        (c) => c.other_user?.id === targetUserId || c.customer === targetUserId || c.provider === targetUserId
      )
      if (match) {
        setActiveConvId(match.id)
      } else {
        void networkApi.startConversation(targetUserId, targetEventId).then((conv) => {
          if (conv?.id) {
            setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)])
            setActiveConvId(conv.id)
          }
        }).catch(() => { })
      }
    }
  }, [searchParams, conversations])

  // Live debounced search against platform profiles when user types in left search input
  useEffect(() => {
    const q = searchQuery.trim()
    if (!q) {
      setLiveSuggestions([])
      setSearchingSuggestions(false)
      return
    }

    setSearchingSuggestions(true)
    const timer = setTimeout(async () => {
      try {
        const data = await networkApi.searchProviders(q)
        setLiveSuggestions(data)
      } catch {
        setLiveSuggestions([])
      } finally {
        setSearchingSuggestions(false)
      }
    }, 200)

    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    if (!activeConvId) return
    let active = true
    async function fetchThread(isBackground = false) {
      try {
        if (!isBackground) setLoadingMessages(true)
        if (!isBackground) setMessageError('')
        const res = await networkApi.getConversation(activeConvId!)
        if (!active) return
        setActiveConv(res.conversation)
        const lastOrdinal = Math.max(0, ...res.messages.map((message) => (message as ApiChatMessage & { ordinal?: number }).ordinal || 0))
        if (lastOrdinal > 0) void secureNetworkApi.markConversationRead(activeConvId!, lastOrdinal).catch(() => {})
        setMessages((prev) => {
          const confirmed = new Map(res.messages.map((message) => [message.id, message]))
          const pending = prev.filter((message) => message.id.startsWith('pending-') && !confirmed.has(message.id))
          return [...res.messages, ...pending]
        })
        if (!isBackground) {
          setTimeout(() => {
            messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' })
          }, 100)
        }
      } catch {
        if (!isBackground) setMessageError('This conversation could not be loaded. Retry to try again.')
      } finally {
        if (active && !isBackground) setLoadingMessages(false)
      }
    }
    void fetchThread(false)

    // Realtime instant push for incoming messages
    const unsubscribe = subscribeToRealtime((evt) => {
      if (!active) return
      if ((evt.type === 'chat_message' || evt.type === 'message.created') && evt.data?.conversation_id === activeConvId) {
        void fetchThread(true)
      }
    })

    // Passive fallback sync
    const timer = setInterval(() => {
      void fetchThread(true)
    }, 45000)

    return () => {
      active = false
      unsubscribe()
      clearInterval(timer)
    }
  }, [activeConvId, conversationRetryNonce])

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault()
    const capability = activeConv?.capabilities
    if (!activeConvId || !capability?.can_send || !messageText.trim()) return
    const textToSend = messageText.trim()
    if ([...textToSend].length > 2000) {
      setSendError('Messages are limited to 2,000 Unicode characters.')
      return
    }
    setSendError('')
    const idempotencyKey = retryKeyRef.current || crypto.randomUUID()
    retryKeyRef.current = idempotencyKey

    const tempId = `pending-${Date.now()}`
    const currentUser = (auth as any).user
    const optimisticMsg: ApiChatMessage = {
      id: tempId,
      conversation: activeConvId,
      sender: currentUser?.id || '',
      sender_name: currentUser?.full_name || 'Me',
      sender_username: currentUser?.username || '',
      sender_avatar: currentUser?.avatar || '',
      is_me: true,
      content: textToSend,
      created_at: new Date().toISOString(),
      is_read: false,
    }

    setMessages((prev) => [...prev, optimisticMsg])
    setMessageText('')
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' })
    }, 20)

    try {
      setSending(true)
      const newMsg = await networkApi.sendMessage(activeConvId, textToSend, idempotencyKey, capability.current_request_attempt_id)
      setMessages((prev) => prev.map((m) => (m.id === tempId ? newMsg : m)))
      retryKeyRef.current = null
      setFailedDraft(null)
    } catch (caught) {
      setFailedDraft({ content: textToSend, idempotencyKey })
      setMessages((prev) => prev.map((m) => m.id === tempId ? { ...m, authorization_context: 'NOT_CONFIRMED' } : m))
      setSendError(caught instanceof Error ? caught.message : 'Message was not sent. Retry when ready.')
    } finally {
      setSending(false)
    }
  }

  async function handleReportConversation() {
    if (!activeConvId || !activeConv?.capabilities?.can_report || reporting) return
    setReportDraft({ category: 'OTHER', description: '' })
  }

  async function submitReport() {
    if (!activeConvId || !activeConv?.capabilities?.can_report || !reportDraft || reporting) return
    setReporting(true)
    try {
      await networkApi.reportConversation(activeConvId, reportDraft.category, reportDraft.description, reportDraft.messageId)
      setSendError('Report submitted for review.')
      setReportDraft(null)
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : 'Report could not be submitted.')
    } finally {
      setReporting(false)
    }
  }

  async function handleBlockConversation(action: 'block' | 'unblock') {
    if (!activeConv || !activeConv.capabilities?.pair_action_id) return
    if (action === 'block' && !window.confirm('Block this contact? Existing authorized history remains available.')) return
    try {
      await networkApi.conversationAction(activeConv.id, action)
      setSendError(action === 'block' ? 'Contact blocked. This conversation is now read-only.' : 'Contact unblocked. Authorization remains subject to the current relationship or invitation.')
      const refreshed = await networkApi.getConversation(activeConv.id)
      setActiveConv(refreshed.conversation)
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : `Contact could not be ${action}ed.`)
    }
  }

  function handleSearchDirectory(q: string) {
    setFindQuery(q)
    if (modalSearchTimerRef.current) clearTimeout(modalSearchTimerRef.current)
    if (!q.trim()) {
      setSearchResults([])
      setSearching(false)
      return
    }
    modalSearchTimerRef.current = setTimeout(async () => {
      try {
        setSearching(true)
        const res = await networkApi.searchProviders(q.trim())
        setSearchResults(res)
      } catch {
        // ignore
      } finally {
        setSearching(false)
      }
    }, 250)
  }

  async function handleConnect(provider: any) {
    try {
      setConnectingId(provider.id)
      // Parallel execution: connect and open conversation concurrently in one round-trip
      const [, conv] = await Promise.all([
        networkApi.connect(provider.id, provider.username, 'Connected from Directory'),
        networkApi.startConversation(provider.id),
      ])
      if (conv?.id) {
        setActiveConvId(conv.id)
      }
      setShowFindModal(false)
      void loadData()
    } catch {
      // ignore
    } finally {
      setConnectingId(null)
    }
  }

  async function handleAddSuggestionToNetwork(profile: any) {
    try {
      setConnectingSuggestionId(profile.id)
      // Parallel execution: connect and open conversation concurrently
      const [, conv] = await Promise.all([
        networkApi.connect(profile.id, profile.username || undefined, 'Added from Network search'),
        networkApi.startConversation(profile.id),
      ])
      if (conv?.id) {
        setActiveConvId(conv.id)
      }
      setLiveSuggestions((prev) => prev.filter((p) => p.id !== profile.id))
      void loadData()
    } catch (err: any) {
      alert(err?.message || 'Failed to add to network')
    } finally {
      setConnectingSuggestionId(null)
    }
  }

  async function handleDisconnect(partnerId: string) {
    if (!window.confirm(isProvider ? 'Remove this client from your network?' : 'Remove this specialist from your network?')) return
    try {
      await networkApi.disconnect(partnerId)
      setConnections((prev) => prev.filter((c) => {
        const pid = getConnectionPartnerId(c, currentUserId, isProvider)
        return pid !== partnerId
      }))
    } catch {
      // ignore
    }
  }

  async function handleSelectConnection(conn: ApiCustomerConnection) {
    const partnerId = getConnectionPartnerId(conn, currentUserId, isProvider)
    const existing = findConversationForPartner(conversations, conn.id, partnerId, currentUserId)

    if (existing) {
      setActiveConvId(existing.id)
    } else if (partnerId) {
      try {
        setLoadingMessages(true)
        const conv = await networkApi.startConversation(partnerId)
        setConversations((prev) => {
          const next = prev.filter((c) => c.id !== conv.id)
          return [conv, ...next]
        })
        setActiveConvId(conv.id)
      } catch (err) {
        console.error('Failed to start conversation:', err)
      } finally {
        setLoadingMessages(false)
      }
    }
  }

  // Merged list of contacts from connections and conversations, cleanly deduplicated by partner ID
  const allContacts = useMemo(() => {
    const list: ApiCustomerConnection[] = [...connections]
    const seenPartnerIds = new Set<string>()

    for (const c of connections) {
      const pid = getConnectionPartnerId(c, currentUserId, isProvider)
      if (pid) seenPartnerIds.add(pid)
    }

    for (const conv of conversations) {
      const partnerId = conv.other_user?.id
      if (!partnerId || seenPartnerIds.has(partnerId)) {
        continue
      }
      seenPartnerIds.add(partnerId)
      list.push({
        id: conv.id,
        customer: conv.customer,
        provider: conv.provider,
        provider_name: conv.other_user.name,
        provider_username: conv.other_user.username,
        provider_avatar: conv.other_user.avatar,
        business_name: conv.other_user.business_name || conv.other_user.name,
        category: isProvider ? 'Customer' : 'Specialist',
        city: 'Direct Client',
        notes: '',
        has_active_booking: false,
        unread_messages_count: conv.unread_count || 0,
        created_at: conv.created_at,
      })
    }
    return list
  }, [connections, conversations, currentUserId, isProvider])

  // Filtered connections
  const filteredConnections = allContacts.filter((c) => {
    const q = searchQuery.toLowerCase().replace(/^@/, '').trim()
    const matchesQ =
      !q ||
      c.provider_name.toLowerCase().includes(q) ||
      (c.provider_username && c.provider_username.toLowerCase().includes(q)) ||
      c.business_name.toLowerCase().includes(q)
    const matchesCat = categoryFilter === 'ALL' || c.category.toUpperCase().includes(categoryFilter)
    return matchesQ && matchesCat
  })

  // Set of connected user IDs (both provider and customer sides)
  const connectedUserIds = useMemo(() => {
    const ids = new Set<string>()
    for (const c of allContacts) {
      const pid = getConnectionPartnerId(c, currentUserId, isProvider)
      if (pid) ids.add(pid)
      if (c.provider) ids.add(c.provider)
      if (c.customer) ids.add(c.customer)
      if (c.id) ids.add(c.id)
    }
    return ids
  }, [allContacts, currentUserId, isProvider])

  // Filter out suggestions that are already in active network
  const unaddedSuggestions = useMemo(() => {
    return liveSuggestions.filter((p) => !connectedUserIds.has(p.id))
  }, [liveSuggestions, connectedUserIds])

  function renderConnectionItem(conn: ApiCustomerConnection) {
    const partnerId = getConnectionPartnerId(conn, currentUserId, isProvider)
    const conv = findConversationForPartner(conversations, conn.id, partnerId, currentUserId)
    const isSelected = activeConvId
      ? (conv && conv.id === activeConvId) ||
      conn.id === activeConvId ||
      (activeConv && activeConv.other_user?.id === partnerId)
      : false

    return (
      <li key={conn.id}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => void handleSelectConnection(conn)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              void handleSelectConnection(conn)
            }
          }}
          style={{
            padding: '0.85rem 1rem',
            borderBottom: '1px solid var(--color-line)',
            background: isSelected ? 'var(--color-orange-soft)' : 'transparent',
            borderLeft: isSelected ? '4px solid var(--color-orange)' : '4px solid transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            transition: 'background 0.12s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: 1 }}>
            <AvatarImage name={conn.provider_name} src={conn.provider_avatar} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <strong
                  style={{
                    fontSize: '0.88rem',
                    color: 'var(--color-ink)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {conn.business_name || conn.provider_name}
                </strong>
                {conn.has_active_booking && (
                  <span
                    style={{
                      fontSize: '0.6rem',
                      fontWeight: 800,
                      padding: '0.1rem 0.35rem',
                      borderRadius: 'var(--radius-pill)',
                      background: 'var(--color-success-soft)',
                      color: 'var(--color-success)',
                    }}
                  >
                    BOOKED
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.74rem', color: 'var(--color-muted)', display: 'block' }}>
                {conn.provider_username ? (
                  <Link
                    to={providerDetailPath(conn.provider_username)}
                    onClick={(e) => e.stopPropagation()}
                    className="network-username-link"
                    title={`View @${conn.provider_username}'s portfolio`}
                  >
                    @{conn.provider_username}
                  </Link>
                ) : (
                  isProvider ? 'Client' : 'Specialist'
                )}{' '}
                • {conn.category}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.3rem', flexShrink: 0 }}>
            <button
              type="button"
              title={isProvider ? 'Disconnect client' : 'Disconnect specialist'}
              onClick={(e) => {
                e.stopPropagation()
                const pid = getConnectionPartnerId(conn, currentUserId, isProvider)
                void handleDisconnect(pid)
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--color-muted)',
                cursor: 'pointer',
                padding: '0.2rem',
              }}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>
      </li>
    )
  }

  if (secureConnectionsEnabled && !messagingEnabled) {
    return <SecureConnectionPage connections={connections} isProvider={isProvider} loading={loading} onReload={loadData} />
  }

  return (
    <div className="customer-page" style={{ height: 'calc(100vh - 9rem)', display: 'flex', flexDirection: 'column' }}>
      <div className="customer-page__heading" style={{ flexShrink: 0 }}>
        <div>
          <span className="eyebrow eyebrow--accent">
            {isProvider ? 'CUSTOMER NETWORK' : 'RELATIONSHIP NETWORK'}
          </span>
          <h1>{isProvider ? 'Customer Network & Messages' : 'My Network & Messages'}</h1>
          <p>
            {isProvider
              ? 'Communicate directly with clients and hosts who connected with your services.'
              : 'Connect directly with trusted event specialists and coordinate requirements in real time.'}
          </p>
        </div>
        {!isProvider && <Button onClick={() => setShowFindModal(true)}>+ Find Specialists by @username</Button>}
      </div>

      {/* Main 2-Panel Chat & Network Layout */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'minmax(280px, 360px) 1fr',
          gap: '1rem',
          minHeight: 0,
          marginTop: '0.75rem',
        }}
      >
        {/* Left Panel: Specialist Network Roster */}
        <Card
          style={{
            display: 'flex',
            flexDirection: 'column',
            padding: 0,
            overflow: 'hidden',
            background: 'var(--color-paper-bright)',
            border: '1px solid var(--color-line)',
            borderRadius: 'var(--radius-lg)',
          }}
        >
          {/* Search & Filter Header */}
          <div style={{ padding: '0.85rem 1rem', borderBottom: '1px solid var(--color-line)' }}>
            <div style={{ position: 'relative' }}>
              <input
                className="control"
                placeholder="Search @username, specialist…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ height: '2.4rem', fontSize: '0.82rem', paddingLeft: '1.8rem' }}
              />
              <span style={{ position: 'absolute', left: '0.6rem', top: '0.55rem', fontSize: '0.85rem', color: 'var(--color-muted)' }}>
                <Icon name="search" size={15} />
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.65rem', overflowX: 'auto', paddingBottom: '0.15rem' }}>
              {['ALL', 'CATERING', 'PHOTO', 'SOUND'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  style={{
                    padding: '0.2rem 0.55rem',
                    borderRadius: 'var(--radius-pill)',
                    border: 'none',
                    background: categoryFilter === cat ? 'var(--color-orange)' : 'var(--color-tint)',
                    color: categoryFilter === cat ? '#fff' : 'var(--color-ink)',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {cat === 'ALL' ? 'All' : cat}
                </button>
              ))}
            </div>
          </div>

          {/* Connections & Suggestions List */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loading ? (
              <div style={{ padding: '2rem', textAlign: 'center' }}>
                <Spinner label="Loading network…" />
              </div>
            ) : loadError ? (
              <div role="alert" style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--color-danger)' }}>
                <p>{loadError}</p>
                <Button size="sm" variant="secondary" onClick={() => void loadData()}>Retry</Button>
              </div>
            ) : !searchQuery.trim() ? (
              filteredConnections.length === 0 ? (
                <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--color-muted)' }}>
                  <span style={{ display: 'block', marginBottom: '0.4rem' }}><Icon name="users" size={29} /></span>
                  <p style={{ margin: 0, fontSize: '0.85rem' }}>
                    {isProvider ? 'No customers connected yet.' : 'Your network is empty.'}
                  </p>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                    Type an @username in the search box above to find contacts.
                  </p>
                  {!isProvider && (
                    <Button
                      size="sm"
                      variant="quiet"
                      style={{ marginTop: '0.75rem' }}
                      onClick={() => setShowFindModal(true)}
                    >
                      Browse Directory
                    </Button>
                  )}
                </div>
              ) : (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {filteredConnections.map((conn) => renderConnectionItem(conn))}
                </ul>
              )
            ) : (
              /* Search query active */
              <div>
                {/* 1. Existing Network Connections matching search */}
                {filteredConnections.length > 0 && (
                  <div>
                    <div
                      style={{
                        padding: '0.45rem 1rem',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        color: 'var(--color-muted)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        background: 'var(--color-tint)',
                        borderBottom: '1px solid var(--color-line)',
                      }}
                    >
                      In Your Network ({filteredConnections.length})
                    </div>
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                      {filteredConnections.map((conn) => renderConnectionItem(conn))}
                    </ul>
                  </div>
                )}

                {/* 2. Searching Spinner */}
                {searchingSuggestions && (
                  <div style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                    <Spinner label="Searching platform profiles…" />
                  </div>
                )}

                {/* 3. Platform Profiles / Known Contacts Suggestions */}
                {unaddedSuggestions.length > 0 && (
                  <div style={{ borderTop: filteredConnections.length > 0 ? '2px solid var(--color-line)' : 'none' }}>
                    <div
                      style={{
                        padding: '0.5rem 1rem',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        color: 'var(--color-orange)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        background: 'var(--color-orange-soft)',
                        borderBottom: '1px solid var(--color-line)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>Suggested Profiles ({unaddedSuggestions.length})</span>
                      <span style={{ fontSize: '0.65rem', textTransform: 'none', fontWeight: 500 }}>
                        Click to add to feed
                      </span>
                    </div>

                    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                      {unaddedSuggestions.map((p) => {
                        const isConnecting = connectingSuggestionId === p.id
                        return (
                          <li
                            key={p.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => void handleAddSuggestionToNetwork(p)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                void handleAddSuggestionToNetwork(p)
                              }
                            }}
                            style={{
                              padding: '0.85rem 1rem',
                              borderBottom: '1px solid var(--color-line)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.75rem',
                              background: 'var(--color-paper-bright)',
                              cursor: 'pointer',
                              transition: 'background 0.15s ease',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: 1 }}>
                              <AvatarImage name={p.name} src={p.avatar} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                  <strong
                                    style={{
                                      fontSize: '0.88rem',
                                      color: 'var(--color-ink)',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                  >
                                    {p.business_name || p.name}
                                  </strong>
                                  {p.username && (
                                    <Link
                                      to={providerDetailPath(p.username)}
                                      onClick={(e) => e.stopPropagation()}
                                      className="network-username-link"
                                      style={{
                                        fontSize: '0.7rem',
                                        background: 'var(--color-tint)',
                                        padding: '0.05rem 0.35rem',
                                        borderRadius: 'var(--radius-pill)',
                                      }}
                                      title={`View @${p.username}'s portfolio`}
                                    >
                                      @{p.username}
                                    </Link>
                                  )}
                                </div>
                                <span style={{ fontSize: '0.74rem', color: 'var(--color-muted)', display: 'block' }}>
                                  {p.category} • <Icon name="mapPin" size={12} /> {p.city}
                                </span>
                              </div>
                            </div>

                            <Button
                              size="sm"
                              disabled={isConnecting}
                              onClick={(e) => {
                                e.stopPropagation()
                                void handleAddSuggestionToNetwork(p)
                              }}
                              style={{
                                flexShrink: 0,
                                fontSize: '0.75rem',
                                padding: '0.35rem 0.75rem',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {isConnecting ? 'Adding…' : '+ Add to my network'}
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}

                {/* 4. Empty State if nothing matches */}
                {filteredConnections.length === 0 && unaddedSuggestions.length === 0 && !searchingSuggestions && (
                  <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--color-muted)' }}>
                    <span style={{ display: 'block', marginBottom: '0.4rem' }}><Icon name="search" size={29} /></span>
                    <p style={{ margin: 0, fontSize: '0.85rem' }}>
                      No profiles found matching "{searchQuery}".
                    </p>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                      Try typing the exact @username or specialist name.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* Right Panel: Active Chat Thread */}
        <Card
          style={{
            display: 'flex',
            flexDirection: 'column',
            padding: 0,
            overflow: 'hidden',
            background: 'var(--color-paper-bright)',
            border: '1px solid var(--color-line)',
            borderRadius: 'var(--radius-lg)',
          }}
        >
          {activeConv ? (
            <>
              {/* Chat Thread Header */}
              <div
                style={{
                  padding: '0.85rem 1.25rem',
                  borderBottom: '1px solid var(--color-line)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--color-paper-bright)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  {activeConv.other_user.username || activeConv.other_user.id ? (
                    <Link
                      to={providerDetailPath(activeConv.other_user.username || activeConv.other_user.id)}
                      style={{ display: 'inline-flex', flexShrink: 0, textDecoration: 'none' }}
                      title={`View ${activeConv.other_user.name}'s portfolio`}
                    >
                      <AvatarImage name={activeConv.other_user.name} src={activeConv.other_user.avatar} />
                    </Link>
                  ) : (
                    <AvatarImage name={activeConv.other_user.name} src={activeConv.other_user.avatar} />
                  )}
                  <div>
                    {activeConv.other_user.username || activeConv.other_user.id ? (
                      <Link
                        to={providerDetailPath(activeConv.other_user.username || activeConv.other_user.id)}
                        className="network-chat-name-link"
                        title={`View ${activeConv.other_user.name}'s portfolio`}
                      >
                        <strong style={{ fontSize: '1rem', color: 'var(--color-ink)', display: 'block', cursor: 'pointer' }}>
                          {activeConv.other_user.business_name || activeConv.other_user.name}
                        </strong>
                      </Link>
                    ) : (
                      <strong style={{ fontSize: '1rem', color: 'var(--color-ink)', display: 'block' }}>
                        {activeConv.other_user.business_name || activeConv.other_user.name}
                      </strong>
                    )}
                    <span style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                      {activeConv.other_user.username ? (
                        <Link
                          to={providerDetailPath(activeConv.other_user.username)}
                          className="network-username-link"
                          title={`View @${activeConv.other_user.username}'s portfolio`}
                        >
                          @{activeConv.other_user.username}
                        </Link>
                      ) : (
                        'Specialist'
                      )}{' '}
                      • Verified Partner
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {(activeConv.other_user.username || activeConv.other_user.id) && (
                    <ButtonLink
                      size="sm"
                      variant="secondary"
                      to={providerDetailPath(activeConv.other_user.username || activeConv.other_user.id)}
                      title={`View @${activeConv.other_user.username || activeConv.other_user.name}'s portfolio`}
                    >
                      <Icon name="user" size={14} /> View Portfolio
                    </ButtonLink>
                  )}
                  {activeConv.capabilities?.can_report && (
                    <Button size="sm" variant="secondary" disabled={reporting} onClick={() => void handleReportConversation()}>
                      <Icon name="circleAlert" size={14} /> {reporting ? 'Reporting…' : 'Report'}
                    </Button>
                  )}
                  {activeConv.capabilities?.can_block && <Button size="sm" variant="secondary" onClick={() => void handleBlockConversation('block')}>Block</Button>}
                  {activeConv.capabilities?.can_unblock && <Button size="sm" variant="secondary" onClick={() => void handleBlockConversation('unblock')}>Unblock</Button>}
                </div>
              </div>

              {isProvider && activeConv.event && eventContext && (eventContext.quotation || eventContext.commitment) && (
                <div className="network-context-strip">
                  <div>
                    <span className="network-context-strip__label">Related event</span>
                    <strong>{eventContext.quotation?.event_name ?? eventContext.commitment?.event_name ?? 'Linked event'}</strong>
                  </div>
                  {eventContext.quotation && (() => {
                    const latest = [...eventContext.quotation.revisions].sort((a, b) => b.revision_number - a.revision_number)[0]
                    if (!latest) return null
                    return <div>
                      <span className="network-context-strip__label">Quotation</span>
                      <strong>{formatPaise(latest.total_paise)}</strong>
                      <Badge tone={latest.status === 'SUBMITTED' ? 'accent' : 'neutral'}>{revisionStatusLabels[latest.status]}</Badge>
                    </div>
                  })()}
                  {eventContext.commitment && <div>
                    <span className="network-context-strip__label">Confirmed booking</span>
                    <strong>{formatPaise(eventContext.commitment.total_paise)}</strong>
                    <Badge tone="success">Confirmed</Badge>
                    <small>{eventContext.commitment.lines.length} service{eventContext.commitment.lines.length === 1 ? '' : 's'}</small>
                  </div>}
                  <div className="network-context-strip__links">
                    <Link to={routes.provider.quotes}>Quotations</Link>
                    <Link to={routes.provider.commitments}>Bookings</Link>
                  </div>
                </div>
              )}

              {/* Chat Messages Body */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem',
                  background: 'var(--color-canvas)',
                }}
              >
                {messageError ? (
                  <div role="alert" style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-danger)' }}>
                    <p>{messageError}</p>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setConversationRetryNonce((value) => value + 1)}>Retry</Button>
                  </div>
                ) : loadingMessages && messages.length === 0 ? (
                  <div style={{ padding: '3rem', textAlign: 'center' }}>
                    <Spinner label="Loading conversation…" />
                  </div>
                ) : messages.length === 0 ? (
                  <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-muted)' }}>
                    <span style={{ display: 'block', marginBottom: '0.4rem' }}><Icon name="message" size={32} /></span>
                    <p style={{ margin: 0, fontSize: '0.9rem' }}>Send a message to coordinate your event requirements.</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.is_me
                    return (
                      <div
                        key={msg.id}
                        style={{
                          display: 'flex',
                          justifyContent: isMe ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            maxWidth: '75%',
                            padding: '0.75rem 1rem',
                            borderRadius: isMe ? '16px 16px 3px 16px' : '16px 16px 16px 3px',
                            background: isMe ? 'var(--color-orange)' : 'var(--color-paper-bright)',
                            color: isMe ? '#ffffff' : 'var(--color-ink)',
                            border: isMe ? 'none' : '1px solid var(--color-line)',
                            boxShadow: 'var(--shadow-soft)',
                          }}
                        >
                          <div style={{ fontSize: '0.9rem', lineHeight: 1.5, wordBreak: 'break-word' }}>
                            {msg.content}
                          </div>
                          {msg.authorization_context === 'NOT_CONFIRMED' && (
                            <div style={{ marginTop: '0.35rem', fontSize: '0.7rem' }}>Not confirmed</div>
                          )}
                          <div
                            style={{
                              fontSize: '0.65rem',
                              textAlign: 'right',
                              marginTop: '0.25rem',
                              color: isMe ? 'rgba(255,255,255,0.75)' : 'var(--color-muted)',
                            }}
                          >
                            {new Date(msg.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          {!isMe && activeConv.capabilities?.can_report && (
                            <button type="button" onClick={() => setReportDraft({ messageId: msg.id, category: 'OTHER', description: '' })} style={{ marginTop: '0.35rem', border: 0, background: 'transparent', color: 'inherit', fontSize: '0.68rem', textDecoration: 'underline', cursor: 'pointer' }}>
                              Report message
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {!activeConv.capabilities?.can_send && <p role="status" style={{ margin: 0, padding: '0.65rem 1.25rem', color: 'var(--color-muted)', background: 'var(--color-tint)', fontSize: '0.82rem' }}>
                {activeConv.capabilities?.communication_state === 'PENDING_GENERAL'
                  ? `Your connection request is pending. You have ${activeConv.capabilities.remaining_pre_acceptance_messages ?? 0} follow-up messages remaining.`
                  : 'This conversation is read-only until the required authorization is active.'}
              </p>}
              {sendError && <p role="alert" style={{ margin: 0, padding: '0.55rem 1.25rem', color: 'var(--color-danger)' }}>{sendError}</p>}
              {failedDraft && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', padding: '0.55rem 1.25rem', background: 'var(--color-orange-soft)', fontSize: '0.8rem' }}>
                  <span>Message not confirmed. Retry with the same text to safely reuse its request key.</span>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setMessageText(failedDraft.content)}>Retry</Button>
                </div>
              )}
              {reportDraft && (
                <div role="dialog" aria-label="Report conversation" style={{ padding: '0.85rem 1.25rem', borderTop: '1px solid var(--color-line)', background: 'var(--color-paper-bright)' }}>
                  <strong>{reportDraft.messageId ? 'Report this message' : 'Report this conversation'}</strong>
                  <select aria-label="Report category" value={reportDraft.category} onChange={(event) => setReportDraft({ ...reportDraft, category: event.target.value })} style={{ display: 'block', width: '100%', marginTop: '0.5rem' }}>
                    <option value="HARASSMENT">Harassment</option>
                    <option value="CONTACT_SHARING">Contact sharing</option>
                    <option value="SPAM">Spam</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <textarea aria-label="Report description" maxLength={2000} value={reportDraft.description} onChange={(event) => setReportDraft({ ...reportDraft, description: event.target.value })} placeholder="Describe the concern (optional)" rows={3} style={{ display: 'block', width: '100%', marginTop: '0.5rem' }} />
                  <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                    <Button type="button" size="sm" variant="quiet" onClick={() => setReportDraft(null)} disabled={reporting}>Cancel</Button>
                    <Button type="button" size="sm" onClick={() => void submitReport()} disabled={reporting}>{reporting ? 'Submitting…' : 'Submit report'}</Button>
                  </div>
                </div>
              )}
              {/* Chat Input Bar */}
              <form
                onSubmit={handleSendMessage}
                style={{
                  padding: '0.85rem 1.25rem',
                  borderTop: '1px solid var(--color-line)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  background: 'var(--color-paper-bright)',
                }}
              >
                <div style={{ flex: 1, position: 'relative' }}>
                  <input
                    className="control"
                    maxLength={2000}
                    disabled={!activeConv.capabilities?.can_send || sending}
                    placeholder="Type a message or proposal inquiry…"
                    value={messageText}
                    onChange={(e) => {
                      const next = e.target.value
                      if (failedDraft && next !== failedDraft.content) {
                        retryKeyRef.current = null
                        setFailedDraft(null)
                      }
                      setMessageText(next)
                    }}
                    style={{ height: '2.6rem', fontSize: '0.9rem' }}
                  />
                  <span style={{ position: 'absolute', right: '0.6rem', top: '0.55rem', fontSize: '0.68rem', color: 'var(--color-muted)' }}>{[...messageText].length}/2000</span>
                </div>

                <Button type="submit" disabled={sending || !activeConv.capabilities?.can_send || !messageText.trim()}>
                  {sending ? '…' : 'Send'}
                </Button>
              </form>
            </>
          ) : (
            <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '2rem', textAlign: 'center' }}>
              <div role={messageError ? 'alert' : undefined}>
                {messageError && <>
                  <p>{messageError}</p>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setConversationRetryNonce((value) => value + 1)}>Retry</Button>
                </>}
                {!messageError && <>
                <span style={{ display: 'block', marginBottom: '0.5rem' }}><Icon name="message" size={40} /></span>
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Select a specialist to start messaging</h3>
                <p style={{ color: 'var(--color-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                  Coordinate quotes, schedules, and event details directly.
                </p>
                </>}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Find Specialists Directory Modal */}
      {showFindModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            zIndex: 10000,
            display: 'grid',
            placeItems: 'center',
            padding: '1.5rem',
          }}
          onClick={() => setShowFindModal(false)}
        >
          <div
            style={{
              width: 'min(36rem, 100%)',
              maxHeight: '80vh',
              overflowY: 'auto',
              background: 'var(--color-paper-bright)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.5rem',
              boxShadow: 'var(--shadow-lift)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span className="eyebrow eyebrow--accent">DIRECTORY SEARCH</span>
                <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.3rem' }}>Find Specialists by @username</h2>
              </div>
              <Button size="sm" variant="quiet" onClick={() => setShowFindModal(false)}>
                <Icon name="close" size={14} /> Close
              </Button>
            </div>

            <div style={{ position: 'relative', marginBottom: '1rem' }}>
              <input
                className="control"
                placeholder="Search by @royal_heritage, @lens_craft, name or city…"
                value={findQuery}
                onChange={(e) => void handleSearchDirectory(e.target.value)}
                autoFocus
              />
            </div>

            {searching ? (
              <div style={{ padding: '2rem', textAlign: 'center' }}>
                <Spinner label="Searching directory…" />
              </div>
            ) : searchResults.length === 0 && findQuery ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-muted)' }}>
                No specialists found matching "{findQuery}".
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                {searchResults.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.75rem 1rem',
                      background: 'var(--color-tint)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--color-line)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <AvatarImage name={p.name} src={p.avatar} />
                      <div>
                        <strong style={{ fontSize: '0.92rem', color: 'var(--color-ink)' }}>{p.business_name || p.name}</strong>
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-muted)', display: 'block' }}>
                          {p.username ? (
                            <Link
                              to={providerDetailPath(p.username)}
                              className="network-username-link"
                              title={`View @${p.username}'s portfolio`}
                            >
                              @{p.username}
                            </Link>
                          ) : (
                            ''
                          )}{' '}
                          • {p.category} • <Icon name="mapPin" size={12} /> {p.city}
                        </span>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      disabled={p.is_connected || connectingId === p.id}
                      onClick={() => void handleConnect(p)}
                    >
                      {p.is_connected ? 'Connected' : connectingId === p.id ? 'Connecting…' : '+ Connect'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function SecureConnectionPage({
  connections,
  isProvider,
  loading,
  onReload,
}: {
  connections: ApiCustomerConnection[]
  isProvider: boolean
  loading: boolean
  onReload: () => Promise<void>
}) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState<string>('')
  const visible = connections.filter((connection) => connection.status !== 'LEGACY_ACTIVE' || connection.is_restricted)

  async function act(connection: ApiCustomerConnection, action: 'accept' | 'decline' | 'withdraw' | 'disconnect' | 'block' | 'unblock') {
    setBusy(`${connection.id}:${action}`)
    try {
      await secureNetworkApi.connectionAction(connection.id, action, connection.request_attempt_id)
      showToast(action === 'accept' ? 'Connection accepted.' : action === 'decline' ? 'Request declined.' : 'Connection updated.', 'success')
      await onReload()
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update the connection.', 'error')
    } finally {
      setBusy('')
    }
  }

  return <section className="customer-page">
    <div className="customer-page__heading">
      <div><span className="eyebrow eyebrow--accent">CONNECTIONS</span><h1>{isProvider ? 'Agency connection requests' : 'My agency connections'}</h1><p>Consent-based relationships only. Messaging and quotation actions remain separately disabled.</p></div>
    </div>
    {loading ? <Card><p className="muted-note">Loading connection requests…</p></Card> : visible.length === 0 ? <Card><h2>No connection relationships yet</h2><p className="muted-note">Connection requests from eligible corporate customers will appear here.</p></Card> : <div className="network-list">{visible.map((connection) => {
      const title = isProvider ? connection.customer_details?.full_name || 'Corporate customer' : connection.business_name || connection.provider_name
      const state = connection.is_restricted ? 'Unavailable' : connection.status || 'Unknown'
      return <Card className="network-card" key={connection.id}>
        <div className="network-card__head"><div><h2>{title}</h2><p>{isProvider ? 'Customer connection request' : `${connection.category} · ${connection.city}`}</p></div><Badge tone={state === 'ACCEPTED' ? 'success' : 'accent'}>{state}</Badge></div>
        {connection.notes && <blockquote className="network-message">“{connection.notes}”</blockquote>}
        <p className="network-meta">Requested {connection.request_created_at ? new Date(connection.request_created_at).toLocaleDateString() : 'Previously'}</p>
        <div className="network-actions">
          {isProvider && connection.status === 'PENDING' && <><Button type="button" disabled={busy !== ''} onClick={() => void act(connection, 'accept')}>Accept</Button><Button type="button" variant="secondary" disabled={busy !== ''} onClick={() => void act(connection, 'decline')}>Decline</Button></>}
          {!isProvider && connection.status === 'PENDING' && <Button type="button" variant="secondary" disabled={busy !== ''} onClick={() => void act(connection, 'withdraw')}>Withdraw request</Button>}
          {connection.status === 'ACCEPTED' && <><Button type="button" variant="secondary" disabled={busy !== ''} onClick={() => void act(connection, 'disconnect')}>Disconnect</Button><Button type="button" variant="quiet" disabled={busy !== ''} onClick={() => void act(connection, 'block')}>Block</Button></>}
          {connection.is_restricted && <Button type="button" variant="secondary" disabled={busy !== ''} onClick={() => void act(connection, 'unblock')}>Remove my restriction</Button>}
        </div>
      </Card>
    })}</div>}
  </section>
}

export default CustomerNetworkPage

