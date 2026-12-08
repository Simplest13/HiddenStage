import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..', '..')
const required = [
  ['hiddenstage-backend/config/settings.py', /HIDDENSTAGE_LOCAL_RUNTIME.*!= "1"[\s\S]*load_dotenv|only permits a loopback Redis target/],
  ['scripts/start-local.ps1', /DJANGO_ENV_FILE = ''/],
  ['hiddenstage-frontend/e2e/infrastructure-context-isolation.spec.ts', /browser\.newContext/],
  ['hiddenstage-backend/requirements.txt', /redis==5\.2\.1/],
]
for (const [relative, pattern] of required) {
  const file = path.join(root, relative)
  if (!fs.existsSync(file) || !pattern.test(fs.readFileSync(file, 'utf8'))) throw new Error(`Missing infrastructure artifact: ${relative}`)
}
console.log('INFRA_ARTIFACTS_PASS')
