import net from 'node:net'

const open = await new Promise((resolve) => {
  const socket = net.createConnection({ host: '127.0.0.1', port: 6379 })
  const done = (value) => { socket.destroy(); resolve(value) }
  socket.setTimeout(1000, () => done(false))
  socket.once('connect', () => done(true))
  socket.once('error', () => done(false))
})
if (!open) {
  console.log('REDIS_SMOKE_BLOCKED: no loopback Redis listener on port 6379; owner must start an authorized local Redis service.')
  process.exitCode = 2
} else {
  console.log('REDIS_SMOKE_BLOCKED: Python redis client and cross-process smoke execution remain pending local service provisioning.')
  process.exitCode = 2
}
