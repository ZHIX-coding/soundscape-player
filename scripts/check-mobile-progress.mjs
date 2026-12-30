import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--mute-audio'] })
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
try {
  for (const [lyrics, position, width, height] of [
    ['perspective', 4, 320, 568],
    ['single', 4, 390, 844],
    ['cinema', 119, 844, 390],
    ['static', 119, 768, 1024],
    ['poster', 298, 390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true })
    page.setDefaultTimeout(6000)
    await page.addInitScript(({ lyrics, position }) => {
      const id = position === 298 ? 'remote:mp3-3e8390d563daef542a5127fc' : 'remote:mp3-e3fe7c6b6df5faf6014db117'
      localStorage.setItem('soundscape.v1.player', JSON.stringify({ id, queue: [id], position }))
      localStorage.setItem('soundscape.v1.appearance', JSON.stringify({ lyrics }))
    }, { lyrics, position })
    await page.goto(base + '#/player')
    const meter = page.locator('[data-passage] circle:last-child, .interlude-meter i').first()
    await meter.waitFor()
    await page.waitForTimeout(500)
    await page.locator('.now-dock .play').tap()
    const steps = (ms) => meter.evaluate(async (el, duration) => {
      const changes = new Set()
      const deadline = performance.now() + duration
      while (performance.now() < deadline) {
        await new Promise(requestAnimationFrame)
        changes.add(el.style.strokeDashoffset || el.style.transform)
      }
      return changes.size
    }, ms)
    const count = await steps(1000)
    console.log(lyrics, width, height, count)
    assert(count > 12, 'Progress should update more frequently than timeupdate')
    await page.locator('.now-dock .play').tap()
    await page.waitForTimeout(250)
    assert.equal(await steps(250), 1)
    await page.close()
  }
} finally {
  await browser.close()
}
