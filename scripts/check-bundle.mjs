import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright-core'
import { createZipBlob, readZipEntries } from '../src/data/zipArchive.js'

const sample = await createZipBlob([{ path: '中文.lrc', data: 'test' }])
const bytes = new Uint8Array(await sample.arrayBuffer())
bytes[41] ^= 1
const damaged = await readZipEntries(new Blob([bytes]))
await assert.rejects(damaged.get('中文.lrc').extractText(), /损坏/)
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const source = await browser.newPage()
  source.setDefaultTimeout(9000)
  const songIds = JSON.parse(fs.readFileSync('public/music-library/catalog.json'))
    .songs.slice(0, 2)
    .reverse()
    .map((s) => 'remote:' + s.id)
  await source.addInitScript(
    (songIds) =>
      localStorage.setItem(
        'soundscape.v1.collection',
        JSON.stringify({ favorites: [], lists: [{ id: 'mix', name: '迁移测试', songIds }] }),
      ),
    songIds,
  )
  await source.goto(base + '#/my/mix')
  const [download] = await Promise.all([
    source.waitForEvent('download'),
    source.getByRole('button', { name: '下载歌单 ZIP' }).first().click(),
  ])
  const buffer = fs.readFileSync(await download.path())
  const target = await browser.newPage({ viewport: { width: 390, height: 844 } })
  target.setDefaultTimeout(8000)
  await target.goto(base + '#/local')
  for (let i = 0; i < 2; i++) {
    await target.getByRole('button', { name: '打包与迁移' }).first().click()
    await target.getByRole('tab', { name: '导入还原' }).click()
    await target
      .locator('input[accept*="zip"]')
      .setInputFiles({ name: 'mix.zip', mimeType: 'application/zip', buffer })
    await target.getByRole('button', { name: '确认导入' }).click()
    await target.locator('.bundle-modal').waitFor({ state: 'hidden' })
    await target.waitForFunction(() =>
      localStorage.getItem('soundscape.v1.collection')?.includes('迁移测试'),
    )
    const lists = await target.evaluate(
      () => JSON.parse(localStorage.getItem('soundscape.v1.collection')).lists,
    )
    assert.deepEqual(
      lists.filter((l) => l.name === '迁移测试').map((l) => l.songIds),
      [songIds],
    )
  }
  console.log('ZIP integrity, playlist order and repeated mobile restore passed')
} finally {
  await browser.close()
}
