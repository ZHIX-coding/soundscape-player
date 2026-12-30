import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { localUserDataPlugin } from '../vite.config.js'

const dir = await mkdtemp(join(tmpdir(), 'soundscape-check-'))
const file = join(dir, 'backup.json')
const server = createServer()
try {
  localUserDataPlugin(file).configureServer({
    middlewares: {
      use(path, handler) {
        assert.equal(path, '/__local_userdata')
        server.on('request', handler)
      },
    },
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/__local_userdata'
  const send = (body) =>
    fetch(url, {
      method: body == null ? 'GET' : 'POST',
      headers: { 'X-Soundscape': 'backup' },
      body,
    })
  assert.equal((await fetch(url)).status, 403)
  assert.deepEqual(await (await send()).json(), {})
  const update = JSON.stringify({ playlistGrid: true })
  for (const invalid of ['{broken', 'null', '[]']) {
    await writeFile(file, invalid)
    assert.equal((await send()).status, 409)
    assert.equal((await send(update)).status, 409)
    assert.equal(await readFile(file, 'utf8'), invalid)
  }
  await writeFile(file, '{}')
  for (const invalid of ['{', '[]', '{"player":false}', '{"unknown":0}']) {
    assert.equal((await send(invalid)).status, 400)
  }
  const results = await Promise.all([send(update), send('{"pipSkipConfirm":true}')])
  assert.deepEqual(
    results.map((res) => res.status),
    [200, 200],
  )
  assert.deepEqual(await (await send()).json(), { playlistGrid: true, pipSkipConfirm: true })
  console.log('Backup isolation, rejected writes, recovery and concurrent updates OK')
} finally {
  server.close()
  await rm(dir, { recursive: true, force: true })
}
