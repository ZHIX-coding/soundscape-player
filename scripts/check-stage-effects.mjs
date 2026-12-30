import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await b.newPage()
  p.setDefaultTimeout(5500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    const id = 'remote:mp3-3e8390d563daef542a5127fc'
    localStorage.setItem(
      'soundscape.v1.player',
      JSON.stringify({ id, queue: [id], position: 58.9 }),
    )
    window.Audio = class extends Audio {
      constructor(...args) {
        super(...args)
        window.track = this
      }
    }
  })
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/player')
  const click = (s) => p.locator(s).first().click()
  const open = () => click('[aria-label="显示"]')
  const close = () => click('.display-panel [aria-label="关闭"]')
  const choose = (group, i) =>
    click('.view-options fieldset:nth-child(' + group + ') .view-grid button:nth-child(' + i + ')')
  await p.locator('.art-line.now').waitFor()
  await p.waitForFunction(() => window.track?.readyState >= 1 && !window.track.seeking)
  await p.evaluate(() => {
    window.track.currentTime = 57.61
  })
  await p.waitForFunction(
    () => !window.track.seeking && Math.abs(window.track.currentTime - 57.61) < 0.01,
  )
  const text = () =>
    p.locator('.now-playing .art-line.now:not(.lyric-shot-leave-active)').textContent()
  const original = await text()
  await open()
  await click('.sync-adjust button:last-child')
  assert.notEqual(await text(), original)
  await click('.sync-adjust button:first-of-type')
  assert.equal(await text(), original)
  await close()
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height })
    for (let i = 1; i <= 9; i++) {
      await open()
      await choose(1, i)
      if (width === 1366) {
        for (let n = 1; n <= 5; n++) {
          await choose(2, n)
          await p.waitForTimeout(65)
          const expected = [
            '.album-frame',
            '.background-spectrum .stage-field',
            '.background-color',
            '.background-cover',
            '.background-refraction',
          ][n - 1]
          await p
            .locator('.now-playing ' + expected)
            .first()
            .waitFor({ state: 'attached' })
          await p
            .locator('.view-screen ' + expected)
            .first()
            .waitFor({ state: 'attached' })
        }
      }
      await close()
      await p.waitForTimeout(450)
      const issue = await p.evaluate(() => {
        const el = document.querySelector(
          '.now-playing .now:not(.lyric-shot-leave-active) .lyric-text',
        )
        if (!el) return 'no line'
        const r = el.getBoundingClientRect(),
          d = document.querySelector('.now-dock').getBoundingClientRect()
        if (
          !r.width ||
          !r.height ||
          r.top < 0 ||
          r.left < -2 ||
          r.right > innerWidth + 2 ||
          r.bottom > d.top + 1
        )
          return [r.toJSON(), d.top]
      })
      if (issue) errors.push([width, i, issue])
    }
    console.log(width, errors)
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
