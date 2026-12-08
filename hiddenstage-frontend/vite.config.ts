import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5200,
    // Same-origin API calls keep the Django session cookie and CSRF token intact.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        configure: (proxy) => {
          process.nextTick(() => {
            proxy.removeAllListeners('error')
            proxy.on('error', (_err, _req, res) => {
              if (res && 'writeHead' in res && typeof res.writeHead === 'function' && !res.headersSent) {
                res.writeHead(503, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify({ detail: 'Backend server is offline on 127.0.0.1:8000' }))
              }
            })
          })
        },
      },
      '/private-media': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        configure: (proxy) => {
          process.nextTick(() => {
            proxy.removeAllListeners('error')
            proxy.on('error', (_err, _req, res) => {
              if (res && 'writeHead' in res && typeof res.writeHead === 'function' && !res.headersSent) {
                res.writeHead(503, { 'Content-Type': 'application/json' })
                res.end(JSON.stringify({ detail: 'Backend server is offline on 127.0.0.1:8000' }))
              }
            })
          })
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 15000,
    maxWorkers: 1,
    restoreMocks: true,
    clearMocks: true,
  },
})
