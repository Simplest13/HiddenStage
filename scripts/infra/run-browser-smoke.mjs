import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..', '..')
const spec = path.join(root, 'hiddenstage-frontend', 'e2e', 'infrastructure-context-isolation.spec.ts')
if (!fs.existsSync(spec)) throw new Error('Browser isolation spec is missing.')
const required = ['HS_E2E_CUSTOMER_EMAIL', 'HS_E2E_CUSTOMER_PASSWORD', 'HS_E2E_MANAGER_EMAIL', 'HS_E2E_MANAGER_PASSWORD']
if (required.some((name) => !process.env[name])) {
  console.log('BROWSER_CONTEXT_SMOKE_BLOCKED: synthetic local account variables are not supplied; no browser session was created.')
  process.exitCode = 2
} else {
  console.log('BROWSER_CONTEXT_SMOKE_BLOCKED: browser smoke requires local Django and Vite health checks before execution.')
  process.exitCode = 2
}
