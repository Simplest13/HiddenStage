import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const required = [
  'hiddenstage-frontend/src/features/customer/CustomerNetworkPage.tsx',
  'hiddenstage-frontend/src/shared/api/backend/ecosystem.ts',
  'hiddenstage-frontend/src/shared/api/backend/types.ts',
  'docs/MESSAGING_API_CONTRACT.md',
  'docs/BATCH_05B_2B_FINAL_CLOSURE_REPORT.md',
]
const missing = required.filter((file) => !existsSync(resolve(root, file)))
const page = readFileSync(resolve(root, required[0]), 'utf8')
if (missing.length || page.includes('View Attachment') || !page.includes('Unicode characters')) {
  console.error('05B2B_ARTIFACTS_FAIL', { missing })
  process.exit(1)
}
console.log('05B2B_ARTIFACTS_PASS')
