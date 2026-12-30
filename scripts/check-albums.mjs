import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright-core'

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
const read = (name) => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url)))
const edition = read('src/data/edition.json')
const sources = read('public/music-library/artwork/sources.json')
const catalog = read('public/music-library/catalog.json').songs
for (const row of catalog) {
  assert.ok(edition.artists[row.artist]?.note, row.artist)
  assert.ok(edition.releases[edition.tracks[row.id]], row.title)
}
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(6000)
  await p.goto(base + '#/artists/Coldplay')
  await p.locator('.release-grid a').filter({ hasText: 'A Rush of Blood' }).click()
  await p.locator('.release-hero').waitFor()
  await p.reload()
  assert.equal(await p.locator('.release-hero h1').textContent(), 'A Rush of Blood to the Head')
  const rows = p.locator('.album-page .artist-song')
  assert.equal(await rows.count(), 2)
  await p.locator('.release-hero button').first().click()
  await p.locator('.home-dock-play[aria-label="暂停"]').waitFor()
  await p.locator('.release-hero button').last().click()
  const q = p.locator('input[placeholder]').first()
  await q.fill('Clocks')
  await q.press('Enter')
  await p.waitForFunction(() => document.querySelectorAll('.album-page .artist-song').length === 1)
  await rows.locator('.artist-choose').click()
  await p.locator('.home-dock-track').filter({ hasText: 'Clocks' }).waitFor()
  await p.locator('.album-page .artist-back').click()
  await p.locator('.artist-hero').waitFor()
  await p.goto(base + '#/library')
  await q.fill('Parachutes')
  await q.press('Enter')
  await p.locator('.query-links a').filter({ hasText: 'Parachutes' }).click()
  await p.locator('.release-hero').waitFor()
  for (const width of [1366, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  for (const item of [...Object.values(edition.artists), ...Object.values(edition.releases)]) {
    assert.ok(sources[item.image])
    const size = await p.evaluate(async (file) => {
      const img = new Image()
      img.src = './music-library/artwork/' + file
      await img.decode()
      return img.naturalWidth
    }, item.image)
    assert.ok(size >= 400, item.image)
  }
  assert.deepEqual(errors, [])
  console.log('歌手与专辑素材、刷新直达、专辑播放与搜索、返回和四档宽度通过')
} finally {
  await b.close()
}
