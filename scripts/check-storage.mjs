import assert from 'node:assert/strict'
import { validBackupEntry } from '../src/backupSchema.js'
import { createId, isRecord, read, save, syncUserData } from '../src/persistence.js'
import { decodeText } from '../src/data/lrc.js'
import { createZipBlob, readZipEntries } from '../src/data/zipArchive.js'

assert(!isRecord(null))
assert(!isRecord([]))
assert(isRecord({ a: 1 }))
assert(createId('local-').startsWith('local-'))
assert.notEqual(createId('local-'), createId('local-'))

assert(!validBackupEntry('__proto__', {}))
assert(!validBackupEntry('player', []))
assert(!validBackupEntry('playlistGrid', 'false'))
assert(!validBackupEntry('pipSkipConfirm', 'true'))
assert(validBackupEntry('pipSkipConfirm', true))
assert(!validBackupEntry('collection', { lists: 1 }))
assert(!validBackupEntry('catalog.private', {}))

// UTF-8 and GB18030 fallback decoding
assert.equal(decodeText(new TextEncoder().encode('声境 · 茉莉花')), '声境 · 茉莉花')
assert.equal(decodeText(new Uint8Array([0xc9, 0xf9, 0xbe, 0xb3])), '声境')

// Corrupt deflate ZIP entry yields clean user-facing error instead of raw stream TypeError
{
  const validZip = await createZipBlob([
    { path: 'bad.txt', data: new Uint8Array([1, 2, 3, 4, 5, 6]) },
  ])
  const buf = new Uint8Array(await validZip.arrayBuffer())
  const view = new DataView(buf.buffer)
  // Flip local header & central directory compression method from STORE (0) to DEFLATE (8)
  view.setUint16(8, 8, true)
  for (let i = 0; i < buf.length - 4; i++) {
    if (view.getUint32(i, true) === 0x02014b50) {
      view.setUint16(i + 10, 8, true)
      break
    }
  }
  const entries = await readZipEntries(new Blob([buf]))
  await assert.rejects(
    () => entries.get('bad.txt').extractText(),
    (err) => err instanceof Error && /ZIP 压缩数据已损坏|压缩包内文件损坏/.test(err.message),
  )
}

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
      pipSkipConfirm: true,
      player: { id: 'other' },
      recentTracks: 'invalid',
    }),
  }
}
save('player', { id: 'existing' })
await syncUserData()
assert.equal(read('playlistGrid', false), true)
assert.equal(read('pipSkipConfirm', false), true)
assert.equal(read('player', {}).id, 'existing')
assert.equal(read('recentTracks', null), null)
assert.equal(save('appearance', {}), false)
save('listenCounts', {})
storage.set('soundscape.v1.listenCounts', 'bad json')
const collection = { favorites: ['track'], lists: [] }
save('collection', collection)
await new Promise((r) => setTimeout(r, 300))
assert.deepEqual(writes, [{ collection }])
console.log('备份字段校验、文本解码、损坏压缩流隔离、容量不足与已有记录保护全部通过')
