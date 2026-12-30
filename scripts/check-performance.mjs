import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  // Return to the same cover and lyric tree after every batch.
  const queue = JSON.parse(readFileSync('public/music-library/catalog.json', 'utf8'))
    .songs.slice(0, 6)
    .map((s) => 'remote:' + s.id)
  await p.addInitScript((queue) => {
    localStorage.setItem('soundscape.v1.player', JSON.stringify({ queue, id: queue[0] }))
    window.Audio = class extends Audio {
      constructor(...args) {
        super(...args)
        window.audio = this
      }
    }
    const query = Element.prototype.querySelector
    window.lookups = 0
    Element.prototype.querySelector = function (s) {
      if (s.includes('word-current') || s.includes('art-line.now')) window.lookups++
      return query.call(this, s)
    }
  }, queue)
  const c = await p.context().newCDPSession(p)
  async function sample() {
    await c.send('HeapProfiler.collectGarbage')
    const { usedSize } = await c.send('Runtime.getHeapUsage')
    const { nodes, jsEventListeners } = await c.send('Memory.getDOMCounters')
    return { heapMB: +(usedSize / 1048576).toFixed(2), nodes, jsEventListeners }
  }
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/player')
  await p.locator('.now-dock .play').click()
  await p.waitForFunction(() => window.audio?.currentTime > 0)
  await p.evaluate(() => {
    window.audio.currentTime = 42
  })
  await p.waitForTimeout(1000)
  const stats = await p.evaluate(
    async (ms) => {
      const frames = []
      window.lookups = 0
      let changes = 0,
        previous
      let start = performance.now(),
        last = start
      while (last - start < ms) {
        const now = await new Promise(requestAnimationFrame)
        const ink = document.querySelector(
          '.art-line.now:not(.lyric-shot-leave-active) .word-current,.art-line.now:not(.lyric-shot-leave-active) .lyric-text[style*="--phrase-progress"]',
        )?.style
        const value = ink?.getPropertyValue('--ink') || ink?.getPropertyValue('--phrase-progress')
        if (value && previous !== value) changes++
        previous = value
        frames.push(now - last)
        last = now
      }
      frames.sort((a, b) => a - b)
      return {
        changes,
        frames: frames.length,
        p95: Math.round(frames[Math.floor(frames.length * 0.95)]),
        over50: frames.filter((x) => x > 50).length,
        lookups: window.lookups,
      }
    },
    Number(process.env.SAMPLE_MS) || 10000,
  )
  console.log(stats)
  assert(stats.changes > 10, 'Highlight did not advance')
  assert(stats.lookups < stats.frames, 'Unexpected per-frame lyric lookup')
  for (let round = 0; round < (Number(process.env.ROUNDS) || 3); round++) {
    for (let i = 0; i < 6; i++) {
      await p.locator('.now-dock [aria-label="下一首"]').evaluate((el) => el.click())
      await p.waitForTimeout(300)
    }
    await p.waitForTimeout(1400)
    console.log(round, await sample())
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
