import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const report = readFileSync(resolve(root, 'docs/BATCH_05B_2B_FINAL_CLOSURE_REPORT.md'), 'utf8')
const required = ['## 2. Requirement traceability matrix', '## 4. Validation evidence', '## 5. Vitest root-cause investigation', '## 8. Final verdict', 'C — FRONTEND FUNCTIONALLY INCOMPLETE OR AUTOMATED VALIDATION UNVERIFIED']
if (required.some((heading) => !report.includes(heading))) {
  console.error('05B2B_REPORT_FAIL')
  process.exit(1)
}
console.log('05B2B_REPORT_PASS')
