import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
const ids = JSON.parse(readFileSync('public/music-library/catalog.json'))
  .songs.slice(0, 5)
  .map((s) => 'remote:' + s.id)
try {
  for (const queue of [[], ids]) {
    const p = await b.newPage()
    p.setDefaultTimeout(6500)
    await p.addInitScript((queue) => {
      localStorage['soundscape.v1.player'] ??= JSON.stringify({
        queue,
        id: queue.at(-1),
        mode: '列表循环',
        position: 18,
        source: '测试歌单',
      })
      window.Audio = class extends Audio {
        constructor(...args) {
          super(...args)
          window.audio = this
        }
      }
    }, queue)
    const state = () => p.evaluate(() => JSON.parse(localStorage['soundscape.v1.player']))
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
    async function search() {
      const f = p.locator('input[type=search]')
      await f.fill('王菲')
      await f.press('Enter')
      await p.locator('.home-result').first().waitFor()
    }
    async function finish() {
      await p.waitForFunction(() => window.audio?.readyState >= 1 && !window.audio.seeking)
      await p.evaluate(async () => {
        await window.audio.play()
        window.audio.currentTime = window.audio.duration - 0.15
      })
    }
    await p.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4212/')
    await search()
    await p.locator('.home-result').first().click()
    await p.locator('.home-dock-play[aria-label="暂停"]').waitFor()
    assert.equal((await state()).queue.length, queue.length + 1)
    if (queue.length) {
      await p.reload()
      await finish()
      await p.waitForFunction(
        (id) => JSON.parse(localStorage['soundscape.v1.player']).id === id,
        queue.at(-1),
      )
      assert.deepEqual((await state()).queue, queue)
      await p.waitForFunction(() => window.audio.currentTime >= 18 && window.audio.currentTime < 21)
      await finish()
      await p.waitForFunction(
        (id) => JSON.parse(localStorage['soundscape.v1.player']).id === id,
        queue[0],
      )
      await search()
      await p.locator('.index-more').first().click()
      await btn('下一首播放')
      const pending = (await state()).pending
      assert.equal(pending.length, 1)
      await btn('队列列表')
      await p.locator('.queue-row').nth(4).locator('[aria-label^="下移"]').click()
      assert.deepEqual((await state()).pending, pending)
      await p.reload()
      await btn('队列列表')
      await p.locator('.pending-cancel').click()
      assert.equal((await state()).pending.length, 0)
      assert.equal((await state()).queue.length, queue.length)
      await btn('关闭')
      await search()
    }
    const count = await p.locator('.home-result').count()
    await btn('播放全部结果')
    assert.equal((await state()).queue.length, count)
    assert.equal((await state()).source, '搜索 · 王菲')
    await p.close()
  }
  console.log('搜索单曲、全部结果、刷新后续听、列表循环、排序保留插播与取消通过')
} finally {
  await b.close()
}
