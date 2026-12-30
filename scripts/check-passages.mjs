import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
const layouts = ['perspective', 'print', 'cut', 'cinema', 'poster', 'depth', 'single', 'split', 'static']
const samples = [
  { id: 'remote:mp3-e3fe7c6b6df5faf6014db117', position: 119, phase: 'break' },
  { id: 'remote:mp3-3e8390d563daef542a5127fc', position: 298, phase: 'outro' },
]
try {
  for (const { id, position, phase } of samples) {
    for (const lyrics of layouts) {
      const page = await browser.newPage({
        viewport: phase === 'break' ? { width: 1280, height: 780 } : { width: 390, height: 844 },
      })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.setDefaultTimeout(6500)
      await page.addInitScript(({ id, position, lyrics }) => {
        localStorage.setItem('soundscape.v1.player', JSON.stringify({ id, queue: [id], position }))
        localStorage.setItem('soundscape.v1.appearance', JSON.stringify({ lyrics }))
      }, { id, position, lyrics })
      await page.goto(base + '#/player')
      const panel = page.locator('.lyrics-panel')
      if (lyrics === 'static') {
        await panel.locator('.interlude-cue .interlude-meter').waitFor()
        assert.match(await panel.locator('.interlude-cue').innerText(), phase === 'break' ? /间奏/ : /尾奏/)
      } else {
        const cue = page.locator('[data-passage="' + phase + '"]')
        await cue.locator('small').waitFor()
        assert.equal(await panel.locator('.now').count(), 0)
        if (phase === 'break') {
          await cue.getByRole('button', { name: '跳过间奏' }).click()
          await panel.locator('.now').first().waitFor()
          await cue.waitFor({ state: 'detached' })
        } else {
          assert.equal(await cue.getByRole('button').count(), 0)
        }
      }
      assert.deepEqual(errors, [])
      await page.close()
      console.log(phase, lyrics, 'OK')
    }
  }
} finally {
  await browser.close()
}
