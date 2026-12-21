import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseLrc, isLyricCredit } from '../src/data/lrc.js'

const catalog = JSON.parse(
  readFileSync(new URL('../public/music-library/catalog.json', import.meta.url)),
).songs
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  for (const title of ['起风了', 'Yellow']) {
    const track = catalog.find((row) => row.title === title)
    const lines = parseLrc(track.lrc).filter((line) => !isLyricCredit(line))
    const p = await browser.newPage({ viewport: { width: 1024, height: 680 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.addInitScript((id) => {
      localStorage.setItem('soundscape.v1.player', JSON.stringify({ id, queue: [id] }))
      window.Audio = class extends Audio {
        constructor(...args) {
          super(...args)
          window.track = this
        }
      }
    }, 'remote:' + track.id)
    await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/player')
    await p.locator('.now-dock .play').click()
    await p.evaluate(() => {
      window.track.playbackRate = 4
    })
    const sample = await p.evaluate(async (lines) => {
      const audio = window.track
      let last = -1
      const changes = [],
        late = [],
        missed = []
      const started = performance.now()
      while (!audio.ended && last < lines.length - 1 && performance.now() - started < 110000) {
        await new Promise(requestAnimationFrame)
        const t = audio.currentTime
        const i = lines.findLastIndex((l) => l.start <= t)
        if (i < 0) continue
        const line = lines[i]
        const live = document.querySelector('.art-line.now:not(.lyric-shot-leave-active)')
        if (!live || live.textContent.trim() !== line.text.trim()) continue
        if (i !== last) {
          if (i > last + 1) missed.push([last, i])
          last = i
          changes.push(t - line.start)
        }
        const word = line.words?.findLast((w) => w.start <= t)
        if (
          word &&
          t - word.start > 0.25 &&
          word.text.trim() !== live.querySelector('.word-current')?.textContent.trim()
        )
          late.push(t)
      }
      return {
        seen: changes.length,
        total: lines.length,
        missed,
        late: late.slice(0, 4),
        max: Math.max(...changes),
        last: changes.at(-1),
      }
    }, lines)
    console.log(title, sample, errors)
    assert.deepEqual(errors, [])
    assert.equal(sample.seen, lines.length)
    assert.deepEqual(sample.late, [])
    assert.ok(sample.max < 0.5)
    await p.close()
  }
} finally {
  await browser.close()
}
