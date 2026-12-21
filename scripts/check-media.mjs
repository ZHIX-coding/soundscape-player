import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4212/')
  await page.locator('.marquee-wall').waitFor()
  const press = (key) => page.keyboard.press(key)
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  await press('?')
  await page.locator('dialog.shortcut-panel').waitFor()
  await press('?')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await press('m')
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('soundscape.v1.player'))?.volume === 0,
  )
  await press('m')
  await press('Space')
  await page.locator('.home-dock-play[aria-label="暂停"]').waitFor()
  await page.waitForFunction(
    () =>
      navigator.mediaSession.metadata?.title && navigator.mediaSession.playbackState === 'playing',
  )
  const title = await page.evaluate(() => navigator.mediaSession.metadata.title)
  await page.waitForFunction(
    () =>
      Object.values(
        JSON.parse(localStorage.getItem('soundscape.v1.listenCounts') || '{}'),
      ).includes(1),
    null,
    { timeout: 22000 },
  )
  await press('Space')
  await button('最近播放').click()
  await page.getByRole('tab', { name: /常听排行/ }).click()
  await page.locator('.stats-list').getByText(title, { exact: true }).first().waitFor()
  await button('关闭').click()
  await page.locator('.home-topbar-actions [href="#/artists"]').click()
  const bar = page.locator('.rail-scrollbar')
  const rect = await bar.boundingBox()
  await page.mouse.move(rect.x + 5, rect.y + 10)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.7, rect.y + 10, { steps: 10 })
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('.portrait-rail').scrollLeft > 50)
  assert.deepEqual(errors, [])
  console.log('快捷键、系统媒体信息、有效收听、排行与歌手拖动通过')
} finally {
  await browser.close()
}
