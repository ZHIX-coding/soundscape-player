import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await b.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(6000)
  await p.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4212/')
  const wall = p.locator('.marquee-wall')
  await wall.waitFor()
  async function ready() {
    await p.waitForFunction(() =>
      [...document.querySelectorAll('.home-cover img')].every((i) => {
        const r = i.getBoundingClientRect()
        return !r.width || r.right < 0 || r.left > innerWidth || i.naturalWidth > 0
      }),
    )
  }
  await ready()
  console.log(
    '首屏已载入图片',
    await p.evaluate(() => [...document.images].filter((i) => i.naturalWidth).length),
  )
  const c = await p.context().newCDPSession(p)
  const y = (await wall.boundingBox()).y + 55
  for (const x of [315, 265, 195, 115, 40, 0]) {
    await c.send('Input.dispatchTouchEvent', {
      type: x === 315 ? 'touchStart' : x ? 'touchMove' : 'touchEnd',
      touchPoints: x ? [{ x, y }] : [],
    })
  }
  await p.waitForTimeout(450)
  assert(await wall.isVisible())
  await ready()
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [812, 375],
    [915, 412],
    [375, 812],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(200)
    await ready()
    const dock = await p.locator('.home-dock').boundingBox()
    const r = await wall.boundingBox()
    assert(r.y + r.height <= dock.y + 1, JSON.stringify({ width, r, dock }))
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      String(width),
    )
  }
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.waitForTimeout(200)
  assert.equal(
    await p
      .locator('.home-marquee-track')
      .first()
      .evaluate((e) => e.getAnimations().length),
    0,
  )
  await ready()
  await p.setViewportSize({ width: 320, height: 568 })
  await p.locator('.home-topbar-actions [href="#/local"]').tap()
  await p.locator('.record-actions').waitFor()
  assert(
    await p
      .locator('.record-actions button')
      .evaluateAll((nodes) =>
        nodes.every((e) => e.scrollWidth <= e.clientWidth && e.offsetHeight >= 44),
      ),
  )
  const actions = await p.locator('.record-actions').boundingBox()
  assert(actions.y + actions.height < (await p.locator('.home-dock').boundingBox()).y)
  assert.deepEqual(errors, [])
  console.log('触屏拖动、旋转、首屏图片、减少动态效果、本地导入按钮通过')
} finally {
  await b.close()
}
