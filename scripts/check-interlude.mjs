import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 780 }, deviceScaleFactor: 0.46 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(5200)
  p.setDefaultNavigationTimeout(30000)
  await p.addInitScript(() => {
    const id = 'remote:mp3-e3fe7c6b6df5faf6014db117'
    localStorage.setItem('soundscape.v1.player', JSON.stringify({ id, queue: [id], position: 119 }))
    window.Audio = class extends Audio {
      constructor(...args) {
        super(...args)
        window.track = this
      }
    }
  })
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/player')
  await p.locator('.cinema-instrumental').waitFor()
  const snap = async (name) => {
    await p.waitForTimeout(1450)
    if (process.env.CAPTURE) await p.screenshot({ path: 'output/catalog/' + name + '.jpg' })
  }
  await snap('break11')
  await p.setViewportSize({ width: 390, height: 844 })
  await snap('phone11')
  await p.setViewportSize({ width: 1280, height: 780 })
  await p.evaluate(() => {
    window.track.currentTime = 132.5
  })
  await p.locator('.cinema[data-returning]').waitFor()
  await p.evaluate(() => {
    window.track.currentTime = 134
  })
  await p.locator('.art-line.now').waitFor()
  await snap('voice11')
  if (process.env.NATURAL) {
    await p.evaluate(async () => {
      window.track.currentTime = 110
      await window.track.play()
    })
    const result = await p.evaluate(async () => {
      const phases = []
      const frames = []
      let last = performance.now()
      const deadline = last + 34000
      const stage = document.querySelector('.cinema')
      while (window.track.currentTime < 134.3 && performance.now() < deadline) {
        const now = await new Promise(requestAnimationFrame)
        frames.push(now - last)
        last = now
        const phase = stage.dataset.returning ? 'return' : stage.dataset.phase
        if (phase !== phases.at(-1)?.phase) phases.push({ phase, time: window.track.currentTime })
      }
      const alpha = (s) => Number(getComputedStyle(document.querySelector(s)).opacity)
      return {
        phases,
        frames: frames.length,
        longFrames: frames.filter((x) => x > 50).length,
        art: alpha('.cinema-art'),
        words: alpha('.cinema-words'),
      }
    })
    console.log(result)
    assert.deepEqual(
      result.phases.map((p) => p.phase),
      ['voice', 'break', 'return', 'voice'],
    )
    assert(Math.abs(result.phases.at(-1).time - 133.15) < 0.2)
    assert(result.art < 0.05 && result.words > 0.95)
  }
  assert.deepEqual(errors, [])
  console.log('间奏、回唱预览、当前句切换通过')
} finally {
  await b.close()
}
