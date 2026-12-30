import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { displayCues, parseLrc } from '../src/data/lrc.js'
const raw = parseLrc('[00:01]one\n[00:01]一\n[00:01]一\n[00:04]two')
const cues = displayCues(raw)
assert.equal(cues.length, 2)
assert.deepEqual(cues[0].captions, ['一'])
assert.equal(raw.length, 4)
const queue = JSON.parse(readFileSync('public/music-library/catalog.json'))
  .songs.slice(0, 7)
  .map((s) => 'remote:' + s.id)
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(8000)
  await p.addInitScript((queue) => {
    localStorage['soundscape.v1.player'] ??= JSON.stringify({
      queue,
      id: queue[0],
      position: 25.25,
      mode: '随机播放',
    })
    window.Audio = class extends Audio {
      constructor(...args) {
        super(...args)
        window.audio = this
      }
    }
  }, queue)
  await p.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4212/')
  await p.waitForFunction(() => window.audio?.currentTime > 25)
  await p.evaluate(() => {
    window.audio.currentTime = 42.75
    window.dispatchEvent(new Event('pagehide'))
  })
  await p.reload()
  await p.waitForFunction(() => Math.abs(window.audio?.currentTime - 42.75) < 0.1)
  const move = async (label) => {
    await p.locator('.home-dock [aria-label="' + label + '"]').click()
    return p.evaluate(() => JSON.parse(localStorage['soundscape.v1.player']).id)
  }
  const seen = [queue[0]]
  for (let i = 1; i < queue.length; i++) {
    if (i === 3) await p.reload()
    seen.push(await move('下一首'))
  }
  assert.equal(new Set(seen).size, queue.length)
  assert.equal(await move('上一首'), seen.at(-2))
  await p.reload()
  assert.equal(await move('下一首'), seen.at(-1))
  assert.notEqual(await move('下一首'), seen.at(-1))
  console.log('双语合并、刷新续听、跨刷新随机不重播、回退前进通过')
} finally {
  await browser.close()
}
