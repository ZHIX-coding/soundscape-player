import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
const origin = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
try {
  const context = await browser.newContext()
  const page = await context.newPage()
  const errors = []
  page.context().setDefaultTimeout(7000)
  page.context().on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(origin, { timeout: 30000 })
  const toggle = page.locator('[data-pip-toggle]').first()
  await toggle.click()
  await page.keyboard.press('Escape')
  await page.locator('.fpip-confirm-card').waitFor({ state: 'hidden' })
  await toggle.click()
  await page.locator('.fpip-remember input').check()
  const open = async (trigger) => {
    const ready = page.context().waitForEvent('page')
    await trigger.click()
    const win = await ready
    await win.setViewportSize({ width: 348, height: 132 })
    await win.locator('.fpip-shell').waitFor()
    assert(
      await win.evaluate(
        () => document.body.scrollWidth <= innerWidth && document.body.scrollHeight <= innerHeight,
      ),
    )
    return win
  }
  const pip = await open(page.locator('.fpip-btn-ok'))
  const title = pip.locator('.fpip-song-title')
  assert.equal(await title.innerText(), 'Yellow')
  await pip.locator('[aria-label="下一首"]').click()
  await page.locator('.home-dock-meta').filter({ hasText: 'Fix You' }).waitFor()
  await page.locator('.home-dock [aria-label="上一首"]').click()
  await title.filter({ hasText: 'Yellow' }).waitFor()
  await page.locator('.home-dock-play[aria-label="暂停"]').click()
  await pip.locator('[aria-label="喜欢"]').click()
  await pip.locator('[aria-label="取消喜欢"]').waitFor()
  await pip.locator('.fball-sub').click()
  await pip.setViewportSize({ width: 356, height: 456 })
  assert.equal(await pip.locator('.fball-list-row').count(), 176)
  await pip.locator('.fball-volume button').click()
  assert.equal(await pip.locator('.fball-range').inputValue(), '0')
  await pip.locator('.fball-volume button').click()
  assert.equal(await pip.locator('.fball-range').inputValue(), '0.7')
  await pip.locator('.fpip-seek').hover()
  await pip.locator('.fpip-seek output').waitFor()
  await pip.getByRole('tab', { name: '歌词' }).click()
  const line = pip.locator('.fball-list-row').nth(4)
  await line.click()
  await pip.locator('.fball-list-row.is-current').waitFor()
  assert.equal(await line.innerText(), await pip.locator('.fpip-lyric-line').innerText())
  await pip.locator('.fball-lyric-list').hover()
  await pip.mouse.wheel(0, 140)
  await pip.locator('.pip-follow').click()
  await pip.locator('.pip-follow').waitFor({ state: 'hidden' })
  await pip.waitForFunction(() => {
    const list = document.querySelector('.fball-lyric-list').getBoundingClientRect()
    const row = document.querySelector('.fball-lyric-list .is-current').getBoundingClientRect()
    return Math.abs(row.top + row.height / 2 - list.top - list.height / 2) < 3
  })
  await page.locator('.home-dock-track').click()
  await page.locator('.dock-pip-btn[aria-pressed=true]').waitFor()
  await pip.close()
  await page.locator('.dock-pip-btn[aria-pressed=false]').waitFor()
  const again = await open(toggle)
  await again.locator('.fpip-recall-btn').evaluate((btn) => btn.click())
  await page.locator('.dock-pip-btn[aria-pressed=false]').waitFor()
  const fallback = await page.context().newPage()
  await fallback.addInitScript(() => {
    Object.defineProperty(window, 'documentPictureInPicture', { value: undefined })
    const capture = HTMLCanvasElement.prototype.captureStream
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      const stream = capture.apply(this, args)
      window.testVideoTrack = stream.getTracks()[0]
      return stream
    }
  })
  await fallback.goto(origin, { timeout: 30000 })
  const videoToggle = fallback.locator('[data-pip-toggle]').first()
  await videoToggle.click()
  await fallback.waitForFunction(
    () => document.pictureInPictureElement && window.testVideoTrack?.readyState === 'live',
  )
  await videoToggle.click()
  await fallback.waitForFunction(
    () => !document.pictureInPictureElement && window.testVideoTrack?.readyState === 'ended',
  )
  await fallback.addInitScript(() =>
    Object.defineProperty(document, 'pictureInPictureEnabled', { value: false }),
  )
  await fallback.reload()
  await fallback.locator('.home-dock').waitFor()
  assert.equal(await videoToggle.count(), 0)
  console.log('视频兼容模式、关闭释放轨道和不支持时隐藏入口通过')
  assert.deepEqual(errors, [])
  console.log('独立小窗、双向切歌、收藏、队列、歌词跳转、跨页与两次关闭通过')
} finally {
  await browser.close()
}
