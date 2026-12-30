import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  for (const mobile of [false, true]) {
    const p = await b.newPage({
      isMobile: mobile,
      hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    })
    p.setDefaultTimeout(5000)
    const cd = await p.context().newCDPSession(p)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/player')
    await p.locator('.cinema').waitFor()
    async function move(distance) {
      if (mobile) {
        const touch = (type, y) =>
          cd.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 192, y }] : [] })
        await touch('touchStart', 460)
        for (let step = 1; step <= 5; step++) await touch('touchMove', 460 - (distance * step) / 5)
        await touch('touchEnd')
      } else {
        await p.mouse.move(640, 360)
        await p.mouse.wheel(0, distance)
      }
      await p.locator('.is-browsing .lyric-time').first().waitFor()
      await p.waitForTimeout(420)
      return p.locator('.is-browsing .lyrics').evaluate((el) => el.scrollTop)
    }
    const small = await move(80)
    await p.locator('.resume-lyrics').click()
    await p.waitForTimeout(650)
    const large = await move(200)
    console.log({ mobile, small, large, errors })
    assert.deepEqual(errors, [])
    assert(Math.abs(large - small - 120) < 5)
    await p.close()
  }
} finally {
  await b.close()
}
