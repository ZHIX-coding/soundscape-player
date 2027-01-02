import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { displayCues, parseLrc } from '../src/data/lrc.js'

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
const { songs } = JSON.parse(readFileSync('public/music-library/catalog.json', 'utf8'))
const song = songs.find((row) => row.title === 'Yellow')
const lines = displayCues(parseLrc(song.lrc))
const layouts = ['perspective', 'print', 'cut', 'cinema', 'poster', 'depth', 'single', 'split', 'static']
const backgrounds = ['color', 'spectrum', 'album', 'cover', 'refraction']
const combinations = layouts.flatMap((lyrics, i) => {
  const styles = process.env.FULL_LYRIC_MATRIX === '1'
    ? backgrounds
    : [backgrounds[i % backgrounds.length]]
  return styles.map((background) => ({ lyrics, background }))
})
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  for (const { lyrics, background } of combinations) {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(6000)
    page.setDefaultNavigationTimeout(30000)
    await page.addInitScript(({ id, lyrics, background }) => {
      localStorage.setItem('soundscape.v1.player', JSON.stringify({ id, queue: [id] }))
      localStorage.setItem('soundscape.v1.appearance', JSON.stringify({ lyrics, background }))
      window.Audio = class extends Audio {
        constructor(...args) {
          super(...args)
          window.track = this
        }
      }
    }, { id: 'remote:' + song.id, lyrics, background })
    await page.goto(base + '#/player')
    await page.waitForFunction(() => window.track?.readyState >= 1)
    // Pause on the same word twice, advance a word, change line, then seek backwards.
    for (const [line, index, fraction] of [[2, 1, .25], [2, 1, .75], [2, 2, .5], [3, 1, .5], [2, 1, .5]]) {
      const word = lines[line].words[index]
      const at = word.start + (word.end - word.start) * fraction
      await page.evaluate((at) => { window.track.currentTime = at }, at)
      await page.waitForFunction(({ at, fraction, text }) => {
        const el = document.querySelector('.lyrics-panel .now:not(.lyric-shot-leave-active) .word-current')
        return !window.track.seeking && Math.abs(window.track.currentTime - at) < .01 &&
          el?.textContent.trim() === text.trim() &&
          Math.abs(parseFloat(el.style.getPropertyValue('--ink')) - fraction * 100) < 1
      }, { at, fraction, text: word.text })
    }
    assert.deepEqual(errors, [])
    console.log(lyrics, background, 'OK')
    await page.close()
  }
} finally {
  await browser.close()
}
