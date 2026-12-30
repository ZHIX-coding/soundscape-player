import assert from 'node:assert/strict'
import { validBackupEntry } from '../src/backupSchema.js'
import { syncUserData, save, read } from '../src/persistence.js'

assert(!validBackupEntry('__proto__', {}))
assert(!validBackupEntry('player', []))
assert(!validBackupEntry('playlistGrid', 'false'))
assert(!validBackupEntry('collection', { lists: 1 }))
assert(!validBackupEntry('catalog.private', {}))
const storage = new Map()
const writes = []
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem(key, value) {
    if (key.endsWith('.appearance')) throw new DOMException('full', 'QuotaExceededError')
    storage.set(key, value)
  },
}
globalThis.fetch = async (url, options) => {
  assert.equal(url, '/__local_userdata')
  if (options.body) writes.push(JSON.parse(options.body))
  return {
    ok: true,
    json: async () => ({
      appearance: {},
      playlistGrid: true,
      player: { id: 'other' },
      recentTracks: 'invalid',
    }),
  }
}
save('player', { id: 'existing' })
await syncUserData()
assert.equal(read('playlistGrid', false), true)
assert.equal(read('player', {}).id, 'existing')
assert.equal(read('recentTracks', null), null)
assert.equal(save('appearance', {}), false)
save('listenCounts', {})
storage.set('soundscape.v1.listenCounts', 'bad json')
const collection = { favorites: ['track'], lists: [] }
save('collection', collection)
await new Promise((r) => setTimeout(r, 300))
assert.deepEqual(writes, [{ collection }])
console.log('备份字段校验、保留已有记录、容量不足和损坏数据隔离通过')
