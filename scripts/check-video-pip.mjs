import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
const origin = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 860 } })
  await context.addInitScript(() => {
    Object.defineProperty(window, 'documentPictureInPicture', { value: undefined })
  })
  const page = await context.newPage()
  const popups = []
  const errors = []
  context.setDefaultTimeout(7000)
  context.on('page', (p) => {
    popups.push(p.url())
    p.on('pageerror', (e) => errors.push(e.message))
  })
  page.on('pageerror', (e) => errors.push(e.message))

  await page.addInitScript(() => {
    window.__pipFrames = []
    window.__mediaHandlers = {}
    if (navigator.mediaSession?.setActionHandler) {
      const origSet = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession)
      navigator.mediaSession.setActionHandler = (action, fn) => {
        window.__mediaHandlers[action] = fn
        return origSet(action, fn)
      }
    }
    const origCapture = HTMLCanvasElement.prototype.captureStream
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      window.__pipCanvas = this
      const stream = origCapture.apply(this, args)
      window.__pipTrack = stream.getTracks()[0]
      return stream
    }
  })

  await page.goto(origin, { timeout: 30000 })
  const toggle = page.locator('[data-pip-toggle]').first()
  await toggle.waitFor()

  // 1. Confirm popover Escape & outside-click dismissal
  await toggle.click()
  await page.locator('.fpip-confirm-card').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.fpip-confirm-card').waitFor({ state: 'hidden' })

  await toggle.click()
  await page.locator('.fpip-confirm-card').waitFor()
  await page.mouse.click(20, 20)
  await page.locator('.fpip-confirm-card').waitFor({ state: 'hidden' })

  // 2. Check "下次直接开启" and enter borderless Video PiP (zero URL-bar popup window)
  await toggle.click()
  await page.locator('.fpip-remember input').check()
  await page.locator('.fpip-btn-ok').click()

  await page.waitForFunction(
    () =>
      document.pictureInPictureElement?.tagName === 'VIDEO' &&
      window.__pipTrack?.readyState === 'live',
  )
  assert.equal(popups.length, 0, '无边框画中画不应弹出带网址栏的独立浏览器子页面')
  await page.locator('.home-dock-pip.is-pip-live[aria-pressed="true"]').waitFor()

  const dims = await page.evaluate(() => ({
    w: window.__pipCanvas?.width,
    h: window.__pipCanvas?.height,
    metaTitle: navigator.mediaSession?.metadata?.title,
  }))
  assert.equal(dims.w, 720)
  assert.equal(dims.h, 270)
  assert.equal(dims.metaTitle, 'Yellow')

  // 3. MediaSession controls (nexttrack / previoustrack / play / pause / seekto) & live Canvas redraw
  const snapshotBefore = await page.evaluate(() => window.__pipCanvas.toDataURL())
  await page.evaluate(() => window.__mediaHandlers.nexttrack?.())
  await page.locator('.home-dock-meta').filter({ hasText: 'Fix You' }).waitFor()
  await page.waitForFunction(
    (prev) =>
      navigator.mediaSession?.metadata?.title === 'Fix You' &&
      window.__pipCanvas.toDataURL() !== prev,
    snapshotBefore,
  )

  await page.evaluate(() => window.__mediaHandlers.seekto?.({ seekTime: 28.4 }))
  await page.evaluate(() => window.__mediaHandlers.pause?.())
  await page.locator('.home-dock-play[aria-label="播放"]').waitFor()

  await page.evaluate(() => window.__mediaHandlers.previoustrack?.())
  await page.locator('.home-dock-meta').filter({ hasText: 'Yellow' }).waitFor()
  await page.evaluate(() => window.__mediaHandlers.pause?.())

  // 4. Cross-route persistence (/library -> /player) and native exitPictureInPicture cleanup
  await page.locator('.home-dock-track').click()
  await page.locator('.dock-pip-btn.is-pip-live[aria-pressed="true"]').waitFor()

  await page.evaluate(() => document.exitPictureInPicture())
  await page.locator('.dock-pip-btn[aria-pressed="false"]').waitFor()
  await page.waitForFunction(() => window.__pipTrack?.readyState === 'ended')

  // 5. Direct 1-click re-open with skipConfirm & status-bar button close
  const stageToggle = page.locator('.dock-pip-btn')
  await stageToggle.click()
  await page.waitForFunction(
    () => Boolean(document.pictureInPictureElement) && window.__pipTrack?.readyState === 'live',
  )
  await stageToggle.click()
  await page.waitForFunction(
    () => !document.pictureInPictureElement && window.__pipTrack?.readyState === 'ended',
  )

  // 6. Permission rejection (NotAllowedError) clean stream release & user toast
  const denied = await context.newPage()
  denied.on('pageerror', (e) => errors.push(e.message))
  await denied.addInitScript(() => {
    const origCapture = HTMLCanvasElement.prototype.captureStream
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      const stream = origCapture.apply(this, args)
      window.__deniedTrack = stream.getTracks()[0]
      return stream
    }
    HTMLVideoElement.prototype.requestPictureInPicture = async () => {
      throw new DOMException('Denied', 'NotAllowedError')
    }
  })
  await denied.goto(origin, { timeout: 30000 })
  await denied.locator('[data-pip-toggle]').first().click()
  await denied.locator('.toast').filter({ hasText: '权限' }).waitFor()
  await denied.waitForFunction(() => window.__deniedTrack?.readyState === 'ended')
  assert.equal(await denied.locator('.home-dock-pip.is-pip-live').count(), 0)
  await denied.close()

  // 7. Unsupported environment hides entry button cleanly
  const unsupported = await context.newPage()
  unsupported.on('pageerror', (e) => errors.push(e.message))
  await unsupported.addInitScript(() => {
    Object.defineProperty(document, 'pictureInPictureEnabled', { value: false })
  })
  await unsupported.goto(origin, { timeout: 30000 })
  await unsupported.locator('.home-dock').waitFor()
  assert.equal(await unsupported.locator('[data-pip-toggle]').count(), 0)
  await unsupported.close()

  assert.deepEqual(errors, [])
  console.log('无边框画中画悬浮窗、媒体会话控制、跨页保持、权限拒绝恢复与轨道释放全部通过')
} finally {
  await browser.close()
}
