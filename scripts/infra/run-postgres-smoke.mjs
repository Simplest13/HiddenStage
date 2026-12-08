import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..', '..')
const open = await new Promise((resolve) => {
  const socket = net.createConnection({ host: '127.0.0.1', port: 5432 })
  const done = (value) => { socket.destroy(); resolve(value) }
  socket.setTimeout(1000, () => done(false))
  socket.once('connect', () => done(true))
  socket.once('error', () => done(false))
})
if (!open) {
  console.log('POSTGRES_SMOKE_BLOCKED: no loopback PostgreSQL listener on port 5432; owner must start an authorized local PostgreSQL service.')
  process.exitCode = 2
} else if (!fs.existsSync(path.join(root, 'hiddenstage-backend', 'venv', 'Scripts', 'python.exe'))) {
  console.log('POSTGRES_SMOKE_BLOCKED: backend virtualenv is unavailable.')
  process.exitCode = 2
} else if (!process.env.HIDDENSTAGE_LOCAL_DB_PASSWORD) {
  console.log('POSTGRES_SMOKE_BLOCKED: HIDDENSTAGE_LOCAL_DB_PASSWORD is not supplied out of band; no database command was attempted.')
  process.exitCode = 2
} else {
  console.log('POSTGRES_SMOKE_BLOCKED: authenticated PostgreSQL execution requires the owner-provisioned local role contract; run the documented command after provisioning.')
  process.exitCode = 2
}
