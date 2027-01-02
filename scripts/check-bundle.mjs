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
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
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
        JSON.stringify({ favorites: [], lists: [{ id: 'mix', name: '迁移测试', pinned: true, songIds }] }),
      ),
    songIds,
  )
  await source.goto(base + '#/my/mix')
  const [download] = await Promise.all([
    source.waitForEvent('download'),
    source.getByRole('button', { name: '下载歌单 ZIP' }).first().click(),
  ])
  const buffer = fs.readFileSync(await download.path())
  await source.goto(base + '#/local')
  await source.getByRole('button', { name: '打包与迁移' }).first().click()
  await source.getByRole('tab', { name: '导出 ZIP' }).click()
  await source.locator('.source-pill[aria-pressed="true"]').first().click()
  const [backup] = await Promise.all([
    source.waitForEvent('download'),
    source.getByRole('button', { name: '导出所选数据' }).click(),
  ])
  const backupData = fs.readFileSync(await backup.path())
  const target = await browser.newPage({ viewport: { width: 390, height: 844 } })
  target.setDefaultTimeout(8000)
  await target.goto(base + '#/local')
  const malformed = await createZipBlob([
    {
      path: 'soundscape-bundle.json',
      data: JSON.stringify({
        format: 'soundscape-bundle',
        version: 1,
        tracks: [],
        remoteEdits: [
          {
            id: songIds[0],
            lyrics: [
              {
                start: 1,
                text: 'test',
                words: [
                  { start: 2, text: 'a' },
                  { start: 1, text: 'b' },
                ],
              },
            ],
          },
        ],
      }),
    },
  ])
  await target.getByRole('button', { name: '打包与迁移' }).first().click()
  await target.getByRole('tab', { name: '导入还原' }).click()
  await target.locator('input[accept*="zip"]').setInputFiles({
    name: 'bad.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(await malformed.arrayBuffer()),
  })
  await target.getByRole('alert').filter({ hasText: '迁移包歌词格式错误' }).waitFor()
  assert.equal(await target.locator('.bundle-preview').count(), 0)
  await target.keyboard.press('Escape')
  // First restore a full backup, then merge the standalone playlist twice.
  for (const data of [backupData, buffer, buffer]) {
    await target.getByRole('button', { name: '打包与迁移' }).first().click()
    await target.getByRole('tab', { name: '导入还原' }).click()
    await target
      .locator('input[accept*="zip"]')
      .setInputFiles({ name: 'mix.zip', mimeType: 'application/zip', buffer: data })
    await target.getByRole('button', { name: '确认导入' }).click()
    await target.locator('.bundle-modal').waitFor({ state: 'hidden' })
    await target.waitForFunction(() =>
      localStorage.getItem('soundscape.v1.collection')?.includes('迁移测试'),
    )
    const lists = await target.evaluate(
      () => JSON.parse(localStorage.getItem('soundscape.v1.collection')).lists,
    )
    assert.equal(lists.find((l) => l.name === '迁移测试').pinned, true)
    assert.deepEqual(
      lists.filter((l) => l.name === '迁移测试').map((l) => l.songIds),
      [songIds],
    )
  }
  console.log('ZIP integrity, playlist order and repeated mobile restore passed')
} finally {
  await browser.close()
}
