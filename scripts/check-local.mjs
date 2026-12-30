import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 780 }, deviceScaleFactor: 0.6 })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:5173/') + '#/local')
  const transfer = await p.evaluateHandle(() => {
    const data = new DataTransfer()
    data.items.add(new File(['sample'], '示例.mp3', { type: 'audio/mpeg' }))
    data.items.add(new File(['[00:00.00]歌词'], '示例.lrc'))
    return data
  })
  await p.dispatchEvent('.local-start', 'dragover', { dataTransfer: transfer })
  await p.locator('.drop-overlay').waitFor()
  await p.dispatchEvent('.local-start', 'drop', { dataTransfer: transfer })
  await p.getByText(/已匹配 LRC/).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await transfer.dispose()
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
  await p.locator('.space-song').first().waitFor()
  assert.equal(await p.locator('.space-song').count(), 1)
  assert.ok((await p.locator('.space-song img').first().getAttribute('src')).startsWith('blob:'))
  await p.locator('.space-song').click()
  await btn('列表视图')
  await p.locator('.artist-choose').waitFor()
  await btn('空间视图')
  await p.locator('.space-song').waitFor()
  await btn('返回本地音乐')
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
  const room = await p
    .locator('.wall-viewport')
    .evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)
  const [from, to] = room > 300 ? [470, 210] : [210, 470]
  await p.mouse.move(210, from)
  await p.mouse.down()
  await p.mouse.move(210, to, { steps: 12 })
  await p.mouse.up()
  console.log('scroll', before, await scroll())
  assert.ok(Math.abs((await scroll()) - before) > 240)
  await p.mouse.down()
  await p.mouse.move(210, from, { steps: 12 })
  await p.mouse.up()
  assert.ok(Math.abs((await scroll()) - before) < 2)

  // Scrolling and touch gestures keep cover sizes fixed.
  const wall = await b.newPage({ viewport: { width: 1366, height: 800 }, hasTouch: true })
  wall.on('pageerror', (e) => errors.push(e.message))
  await wall.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:5173/') + '#/queue')
  const card = wall.locator('.wall-current')
  await card.waitFor()
  const centered = () =>
    wall.waitForFunction(
      () => {
        if (document.querySelector('.wall-current[data-moving]')) return false
        const box = document.querySelector('.wall-viewport')
        const { x, y, width, height } = document
          .querySelector('.wall-current')
          .getBoundingClientRect()
        const inset = Number(getComputedStyle(box).getPropertyValue('--wall-controls-space'))
        return (
          Math.abs(x + width / 2 - innerWidth / 2) < 1 &&
          Math.abs(y + height / 2 - (innerHeight - inset) / 2) < 1
        )
      },
      null,
      { timeout: 4000 },
    )
  await centered()
  const initial = await card.boundingBox()
  await wall.mouse.move(683, 362)
  await wall.mouse.wheel(0, 150)
  await wall.waitForFunction(
    (y) => document.querySelector('.wall-current').getBoundingClientRect().y < y - 50,
    initial.y,
    { timeout: 3000 },
  )
  assert.equal((await card.boundingBox()).width, initial.width)
  await wall.mouse.wheel(0, -100)
  await wall.waitForFunction(
    (y) => document.querySelector('.wall-current').getBoundingClientRect().y > y - 80,
    initial.y,
    { timeout: 3000 },
  )
  await wall.locator('.wall-locate').click()
  await centered()
  await wall.setViewportSize({ width: 390, height: 844 })
  await centered()
  const client = await wall.context().newCDPSession(wall)
  const touch = (type, points) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    })
  const start = await card.boundingBox()
  await touch('touchStart', [[130, 430]])
  for (let i = 1; i <= 5; i++) await touch('touchMove', [[130, 430 - i * 30]])
  await touch('touchEnd', [])
  assert.ok(Math.abs((await card.boundingBox()).y - start.y + 150) < 2)
  await touch('touchStart', [
    [125, 180],
    [245, 180],
  ])
  for (let i = 1; i <= 4; i++)
    await touch('touchMove', [
      [125 - i * 10, 180],
      [245 + i * 10, 180],
    ])
  await touch('touchEnd', [])
  assert.equal((await card.boundingBox()).width, start.width)
  await wall.locator('.wall-locate').click()
  await centered()
  assert.ok(Math.abs((await card.boundingBox()).width - start.width) < 1)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
