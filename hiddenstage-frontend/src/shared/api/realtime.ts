import { apiUrl } from './client'

export type RealtimeEvent = {
  type: string
  data: any
}

type RealtimeListener = (event: RealtimeEvent) => void

class RealtimeClient {
  private eventSource: EventSource | null = null
  private listeners = new Set<RealtimeListener>()
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null
  private isConnecting = false
  private retryCount = 0
  private visibilityHandlerAttached = false

  subscribe(listener: RealtimeListener): () => void {
    this.ensureVisibilityListener()
    this.listeners.add(listener)
    if (!this.eventSource && !this.isConnecting) {
      this.connect()
    }
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) {
        this.disconnect()
      }
    }
  }

  private ensureVisibilityListener() {
    if (this.visibilityHandlerAttached || typeof document === 'undefined') return
    this.visibilityHandlerAttached = true
    document.addEventListener('visibilitychange', () => {
      if (
        document.visibilityState === 'visible' &&
        this.listeners.size > 0 &&
        !this.eventSource &&
        !this.isConnecting
      ) {
        if (this.reconnectTimeout) {
          clearTimeout(this.reconnectTimeout)
          this.reconnectTimeout = null
        }
        this.retryCount = 0
        this.connect()
      }
    })
  }

  private connect() {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    this.isConnecting = true

    try {
      const url = apiUrl('/network/stream/') || '/api/v1/network/stream/'
      const es = new EventSource(url, { withCredentials: true })
      this.eventSource = es

      es.addEventListener('open', () => {
        this.isConnecting = false
        this.retryCount = 0
      })

      es.addEventListener('connected', () => {
        this.isConnecting = false
        this.retryCount = 0
      })

      es.addEventListener('message', (e) => {
        try {
          const payload = JSON.parse(e.data) as RealtimeEvent
          this.notify(payload)
        } catch {
          // ignore non-JSON or malformed message
        }
      })

      es.onerror = () => {
        this.disconnect()
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return
        }
        if (!this.reconnectTimeout) {
          this.retryCount++
          // Exponential backoff: 5s, 7.5s, 11s, 17s... capped at 60s
          const delay = Math.min(60000, 5000 * Math.pow(1.5, Math.min(this.retryCount, 8)))
          this.reconnectTimeout = setTimeout(() => {
            this.reconnectTimeout = null
            if (this.listeners.size > 0) {
              this.connect()
            }
          }, delay)
        }
      }
    } catch {
      this.isConnecting = false
    }
  }

  private disconnect() {
    if (this.eventSource) {
      this.eventSource.close()
      this.eventSource = null
    }
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout)
      this.reconnectTimeout = null
    }
    this.isConnecting = false
  }

  private notify(event: RealtimeEvent) {
    for (const listener of this.listeners) {
      try {
        listener(event)
      } catch (err) {
        console.error('Realtime listener error:', err)
      }
    }
  }
}

export const realtimeClient = new RealtimeClient()

export function subscribeToRealtime(listener: RealtimeListener): () => void {
  return realtimeClient.subscribe(listener)
}
