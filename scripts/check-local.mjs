import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 780 }, deviceScaleFactor: 0.6 })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:5173/') + '#/local')
  await btn('导入歌曲')
  const files = p.locator('dialog input[multiple]').first()
  const audioDir = 'public/music-library/audio/'
  const audio = fs.readdirSync(audioDir).find((name) => name.endsWith('.mp3'))
  const song = {
    name: 'demo.mp3',
    mimeType: 'audio/mpeg',
    buffer: fs.readFileSync(audioDir + audio),
  }
  await files.setInputFiles([
    song,
    song,
    { ...song, name: 'invalid.mp3', buffer: Buffer.from('bad') },
    { name: 'demo.lrc', mimeType: 'text/plain', buffer: Buffer.from('[00:00.00]试唱') },
    {
      name: 'demo.png',
      mimeType: 'image/png',
      buffer: fs.readFileSync('src/assets/soundscape-icon.png'),
    },
  ])
  await btn('确认导入')
  await p.getByRole('button', { name: '完成' }).waitFor()
  const result = await p.locator('.batch-review p').innerText()
  console.log(result)
  assert.match(result, /已导入 1 首，跳过重复 1 首，失败 1 首/)

  await btn('完成')
  await p.reload()
  await p.locator('.cover-open').first().waitFor()
  assert.equal(await p.locator('.cover-open').count(), 1)
  assert.ok((await p.locator('.cover-open img').first().getAttribute('src')).startsWith('blob:'))
  await p.locator('.cover-open').first().click()
  await p.locator('.home-dock-track').first().click()
  await p.locator('.lyrics .now').first().waitFor()
  assert.equal(await p.locator('.lyrics .now').first().innerText(), '试唱')
  await p.locator('[aria-label="返回"]').click()
  await btn('导入歌曲')
  await files.setInputFiles([song])
  await p.getByText('重复文件', { exact: true }).waitFor()
  await btn('完成')
  // A single local song has no neighbouring tracks. Test dragging with the full library.
  await p.locator('[href="#/library"]').first().click()
  await p.getByRole('button', { name: '暂停轮播' }).click()
  const row = await p.locator('.home-marquee-row').first().boundingBox()
  await p.mouse.click(row.x + row.width / 2, row.y + row.height / 2)
  await p.locator('[aria-label="返回"]').click()
  await p.locator('.home-nav-icon').click()
  await p.locator('.wall-tile').nth(1).waitFor()
  await p.locator('.wall-current').waitFor()
  const scroll = () => p.locator('.wall-viewport').evaluate((el) => el.scrollTop)

  const before = await scroll()
  await p.mouse.move(210, 470)
  await p.mouse.down()
  await p.mouse.move(210, 210, { steps: 12 })
  await p.mouse.up()
  console.log('scroll', before, await scroll())
  assert.ok((await scroll()) > before)
  await p.mouse.down()
  await p.mouse.move(210, 470, { steps: 12 })
  await p.mouse.up()
  assert.ok(Math.abs((await scroll()) - before) < 2)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
