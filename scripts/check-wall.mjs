import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { wallLayout } from '../src/queueTilePositions.js'

// Starting from either end must produce the same geometry after a full turn.
for (const width of [390, 1440]) {
  for (const count of [2, 3, 7, 15, 176, 10000]) {
    const layout = wallLayout(width, 900, 76, count)
    for (const index of [0, count - 1]) {
      const target = layout.nearest(index, 0)
      const view = (y) =>
        layout
          .visible(y, [[target, 1]], target)
          .map(({ index, active, style }) => ({ index, active, style }))
      if (count <= 176) {
        const entries = new Map()
        for (let y = 0; y < layout.period; y += 450) {
          for (const tile of layout.visible(y, [[target, 1]], target)) {
            if (tile.key.startsWith('0:')) entries.set(tile.key, tile.index)
          }
        }
        assert.equal(entries.size, count)
        assert.equal(new Set(entries.values()).size, count)
      }
      const initial = view(target.y)
      assert.equal(initial.find((t) => t.active).index, index)
      assert.equal(initial.filter((t) => t.active).length, 1)
      assert.ok(initial.length < 100)
      for (const turn of [-1, 1, -10, 10])
        assert.deepEqual(view(target.y + turn * layout.period), initial)
    }
  }
}
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(5000)
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/queue')
  const current = p.locator('.wall-current:not([data-moving])')
  await current.waitFor()
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await click('队列列表')
  const ids = await p
    .locator('.queue-row')
    .evaluateAll((rows) => rows.map((row) => row.dataset.trackId))
  assert.equal(await p.locator('.queue-count').innerText(), ids.length + ' 首')
  await click('关闭')
  assert.equal(await p.locator('.queue-count').count(), 0)
  const period = wallLayout(1440, 900, 76, ids.length).period
  const seen = await p.locator('.wall-viewport').evaluate(async (box, period) => {
    const start = box.scrollTop
    const seen = new Set()
    for (let y = 0; y < period; y += innerHeight / 2) {
      box.scrollTop = start + y
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      for (const tile of box.querySelectorAll('.wall-tile')) {
        const rect = tile.getBoundingClientRect()
        if (rect.bottom > 0 && rect.top < innerHeight) seen.add(tile.dataset.trackId)
      }
    }
    box.scrollTop = start
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return [...seen]
  }, period)
  assert.deepEqual(seen.sort(), ids.sort())
  await p.evaluate(() => {
    window.audit = { frames: 0, overlap: 0, holes: 0 }
    function sample() {
      const cards = Array.from(document.querySelectorAll('.wall-tile'), (el) =>
        el.getBoundingClientRect(),
      ).filter((r) => r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight)
      window.audit.frames++
      for (const [i, a] of cards.entries())
        for (const b of cards.slice(i + 1)) {
          if (
            Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
            Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1
          )
            window.audit.overlap++
        }
      for (let y = 10; y < innerHeight; y += 61)
        for (let x = 10; x < innerWidth; x += 71) {
          if (
            !cards.some(
              (r) => r.left - 8 <= x && r.right + 8 >= x && r.top - 8 <= y && r.bottom + 8 >= y,
            )
          )
            window.audit.holes++
        }
      requestAnimationFrame(sample)
    }
    sample()
  })
  const wall = p.locator('.wall-viewport')
  const initial = await current.boundingBox()
  const start = await wall.evaluate((el) => el.scrollTop)
  await p.mouse.move(370, 435)
  await p.mouse.down()
  await p.mouse.move(890, 435, { steps: 10 })
  await p.mouse.up()
  assert.deepEqual(await current.boundingBox(), initial)
  assert.equal(await wall.evaluate((el) => el.scrollLeft), 0)
  for (const dy of [-470, 470, 470, -470]) {
    const before = await current.boundingBox()
    await p.mouse.wheel(0, dy)
    await p.waitForFunction(
      (y) => Math.abs(document.querySelector('.wall-current').getBoundingClientRect().top - y) < 1,
      before.y - dy,
    )
  }
  assert.equal(await wall.evaluate((el) => el.scrollTop), start)
  await p.mouse.move(700, 435)
  for (const dy of [-460, -620, 510, 380, 710, -570, -410, 9500, -11000, 1500]) {
    await p.mouse.wheel(0, dy)
    await p.waitForTimeout(80)
  }
  for (const action of ['下一首', '下一首', '上一首', '下一首', '上一首']) {
    await click(action)
    await p.waitForTimeout(120)
  }
  await click('定位当前曲目')
  await current.waitFor()
  const sample = await p.evaluate(() => window.audit)
  console.log(sample)
  assert.ok(sample.frames > 10)
  assert.equal(sample.overlap, 0)
  assert.equal(sample.holes, 0)
  for (const [width, height] of [
    [1440, 900],
    [920, 810],
    [919, 810],
    [390, 844],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(() => {
      const r = document.querySelector('.wall-current')?.getBoundingClientRect()
      return r && Math.abs(r.left + r.width / 2 - innerWidth / 2) < 1
    })
    const r = await current.boundingBox()
    assert.equal(r.width, r.height)
    assert.ok(r.width <= width && r.height <= height)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
