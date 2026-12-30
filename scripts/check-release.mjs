import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { parseLrc } from '../src/data/lrc.js'

const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const edition = json('src/data/edition.json')
const library = 'dist/music-library'
const { songs } = json(library + '/catalog.json')
assert.deepEqual(songs, json('public/music-library/catalog.json').songs)
assert.equal(new Set(songs.map((s) => s.id)).size, songs.length)
const assets = new Set()
function asset(name) {
  assert.equal(typeof name, 'string')
  const file = resolve(library, name)
  assert(!relative(library, file).startsWith('..'), name)
  if (assets.has(file)) return
  const stats = statSync(file)
  assert(stats.isFile() && stats.size > 0, name)
  assets.add(file)
}
for (const song of songs) {
  assert(song.id && song.title && song.artist && song.genre?.trim() && song.duration > 0, song.id)
  asset(song.audio)
  asset(song.cover)
  assert(parseLrc(song.lrc).length, song.id)
}
for (const entry of [...Object.values(edition.artists), ...Object.values(edition.releases)])
  asset('artwork/' + entry.image)
for (const file of readdirSync('dist', { recursive: true })) {
  assert(
    !/(^|[\\/])(\.env(?:\.|$)|\.local-userdata\.json|music-library\.local|\.git(?:[\\/]|$))/.test(
      file,
    ),
    file,
  )
}
const licenses = []
for (const [path, record] of Object.entries(json('package-lock.json').packages)) {
  if (!path || record.dev) continue
  if (record.optional && !existsSync(path)) continue
  assert(existsSync(join(path, 'package.json')), '缺少运行依赖 ' + path)
  const { name, version, license } = json(join(path, 'package.json'))
  assert.equal(version, record.version, name)
  const file = readdirSync(path).find((f) => /^(license|copying)(\.(txt|md))?$/i.test(f))
  licenses.push({
    path,
    name,
    version,
    license: license || record.license,
    file: file ? join(path, file) : null,
  })
}
mkdirSync('output', { recursive: true })
writeFileSync(
  'output/release-audit.json',
  JSON.stringify(
    {
      tracks: songs.map(({ id, title, artist, audio, cover }) => ({
        id,
        title,
        artist,
        audio,
        cover,
      })),
      artists: edition.artists,
      releases: edition.releases,
      licenses,
    },
    null,
    2,
  ),
)
console.log(
  '发行检查',
  songs.length,
  '首，',
  assets.size,
  '个媒体文件，',
  licenses.length,
  '个已安装运行依赖',
)
console.log(
  '需单独核对许可文件',
  licenses.filter((l) => !l.file).map((l) => l.name + '@' + l.version + ' (' + l.path + ')'),
)
console.log('清单 output/release-audit.json 仅验证文件和依赖声明，不证明素材授权。')
