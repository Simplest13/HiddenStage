import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..', '..')
const files = [
  path.join(root, 'docs', 'LOCAL_DEVELOPMENT_AND_TESTING_SETUP.md'),
  path.join(root, 'docs', 'BATCH_05B_2A_INFRASTRUCTURE_REPORT.md'),
]
const headings = ['Prerequisites', 'PostgreSQL', 'Redis', 'Playwright', 'Smoke-test matrix', 'Remaining owner actions', 'Final verdict']
for (const file of files) if (!fs.existsSync(file)) throw new Error(`Missing report: ${file}`)
const setup = fs.readFileSync(files[0], 'utf8')
const report = fs.readFileSync(files[1], 'utf8')
for (const heading of headings) if (!setup.includes(heading) && !report.includes(heading)) throw new Error(`Missing documentation section: ${heading}`)
if (!/BLOCKED|PASS|FAIL/.test(report)) throw new Error('Report must record explicit matrix statuses.')
console.log('INFRA_REPORT_PASS')
