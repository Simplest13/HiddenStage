import { apiRequest, ensureCsrfToken, jsonBody } from '../client'
import type {
  ApiBooking,
  ApiChatMessage,
  ApiConversation,
  ApiCustomerConnection,
  ApiInvoice,
  ApiPaymentTransaction,
  ApiPublicFeedEvent,
} from './types'

export const bookingsApi = {
  list(status?: string) {
    const q = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : ''
    return apiRequest<ApiBooking[]>(`/events/bookings/${q}`)
  },
  get(id: string) {
    return apiRequest<ApiBooking>(`/events/bookings/${id}/`)
  },
  /** Marks the booking complete; a rating becomes a published review per specialist. */
  complete(id: string, feedback = '', rating?: number) {
    return apiRequest<ApiBooking>(`/events/${id}/complete/`, {
      method: 'POST',
      body: JSON.stringify(rating ? { feedback, rating } : { feedback }),
    })
  },
}

export const publicFeedApi = {
  getFeed() {
    return apiRequest<ApiPublicFeedEvent[]>('/events/feed/')
  },
}

export const networkApi = {
  listConnections() {
    return apiRequest<ApiCustomerConnection[]>('/network/connections/')
  },
  connect(providerId?: string, username?: string, notes = '') {
    return apiRequest<ApiCustomerConnection>('/network/connections/connect/', {
      method: 'POST',
      ...jsonBody({ provider_id: providerId, username, notes }),
    })
  },
  disconnect(providerId: string) {
    return apiRequest<void>(`/network/connections/${providerId}/`, {
      method: 'DELETE',
    })
  },
  searchProviders(q: string, category?: string) {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (category && category !== 'all') params.set('category', category)
    return apiRequest<
      Array<{
        id: string
        name: string
        username: string | null
        avatar: string | null
        business_name: string
        category: string
        city: string
        is_connected: boolean
      }>
    >(`/network/search-providers/?${params.toString()}`)
  },
  listConversations() {
    return apiRequest<ApiConversation[]>('/network/conversations/')
  },
  startConversation(targetId: string, eventId?: string) {
    return apiRequest<ApiConversation>('/network/conversations/', {
      method: 'POST',
      ...jsonBody({ provider_id: targetId, event_id: eventId }),
    })
  },
  getConversation(id: string) {
    return apiRequest<{ conversation: ApiConversation; messages: ApiChatMessage[] }>(
      `/network/conversations/${id}/`
    )
  },
  async sendMessage(convId: string, content: string, idempotencyKey: string = crypto.randomUUID(), requestAttemptId?: string | null) {
    await ensureCsrfToken()
    return apiRequest<ApiChatMessage>(`/network/conversations/${convId}/messages/`, {
      method: 'POST',
      ...jsonBody({ content, idempotency_key: idempotencyKey, ...(requestAttemptId ? { request_attempt_id: requestAttemptId } : {}) }),
    })
  },
  reportConversation(conversationId: string, category: string, description = '', messageId?: string) {
    return apiRequest<{ id: string; status: string; category: string }>(`/network/conversations/${conversationId}/reports/`, {
      method: 'POST',
      ...jsonBody({ category, description, ...(messageId ? { message_id: messageId } : {}) }),
    })
  },
  conversationAction(conversationId: string, action: 'block' | 'unblock') {
    return apiRequest<{ conversation: string; action: string }>(`/network/conversations/${conversationId}/${action}/`, {
      method: 'POST',
      ...jsonBody({}),
    })
  },
}

export const paymentsApi = {
  getSummary() {
    return apiRequest<{
      total_booked_paise: number
      total_paid_paise: number
      advance_pending_paise: number
      final_pending_paise: number
      event_breakdown: Array<{
        event_id: string
        event_name: string
        event_date: string | null
        total_booked_paise: number
        total_paid_paise: number
        invoices_count: number
        status: string
      }>
    }>('/payments/summary/')
  },
  listInvoices(status?: string, eventId?: string) {
    const params = new URLSearchParams()
    if (status && status !== 'ALL') params.set('status', status)
    if (eventId) params.set('event_id', eventId)
    const q = params.size ? `?${params.toString()}` : ''
    return apiRequest<ApiInvoice[]>(`/payments/invoices/${q}`)
  },
  getInvoice(id: string) {
    return apiRequest<ApiInvoice>(`/payments/invoices/${id}/`)
  },
  listTransactions() {
    return apiRequest<ApiPaymentTransaction[]>('/payments/transactions/')
  },
}
