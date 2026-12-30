import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.55 })
  p.setDefaultTimeout(4500)
  const ids = JSON.parse(readFileSync('public/music-library/catalog.json'))
    .songs.slice(0, 12)
    .map((s) => 'remote:' + s.id)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript((ids) => {
    localStorage['soundscape.v1.collection'] ??= JSON.stringify({
      favorites: [],
      lists: ['公路', '日落', '夜航', '城市漫步', '爵士', '旅行', '傍晚'].map((name, i) => ({
        id: 'l' + i,
        name,
        songIds: ids.slice(i, i + 3),
      })),
    })
    localStorage['soundscape.v1.player'] ??= JSON.stringify({ id: ids[2], queue: ids.slice(2, 6) })
  }, ids)
  const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
  const list = () => p.evaluate(() => JSON.parse(localStorage['soundscape.v1.collection']).lists)
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/my')
  await p.locator('.playlist-rail').waitFor()
  await btn('歌单网格')
  await p.waitForTimeout(480)
  if (process.env.CAPTURE) await p.screenshot({ path: 'output/catalog/g10.jpg' })
  const item = (name) => p.locator('.cover-library article').filter({ hasText: name })
  await item('日落').locator('[aria-label="置顶歌单"]').click()
  assert.equal(await p.locator('.open-cover strong').nth(1).textContent(), '日落')
  await btn('整理歌单')
  const grips = p.locator('.order-row .sort-grip')
  await grips.first().waitFor()
  await p.waitForTimeout(300)
  const a = await grips.nth(1).boundingBox()
  const z = await grips.nth(2).boundingBox()
  await p.mouse.move(a.x + 10, a.y + 15)
  await p.mouse.down()
  await p.mouse.move(z.x + 10, z.y + 15, { steps: 8 })
  await p.mouse.up()
  assert.match(await p.locator('.order-row').nth(1).innerText(), /夜航/)
  await btn('上移 公路')
  await btn('下移 公路')
  await btn('关闭')
  await p.reload()
  await p.locator('.cover-library').waitFor()
  assert.equal(await p.locator('.open-cover strong').nth(2).textContent(), '夜航')
  await item('公路').locator('[aria-label="合并歌单"]').click()
  await p.locator('.source-list').filter({ hasText: '日落' }).click()
  assert.match(await p.locator('.picker-footer').innerText(), /新增 1 首.*重复 2 首/)
  await btn('确认合并')
  assert.deepEqual((await list()).find((l) => l.id === 'l0').songIds, ids.slice(0, 4))
  assert.equal((await list()).length, 7)
  await item('公路').locator('[aria-label="合并歌单"]').click()
  await p.locator('dialog select').selectOption('')
  await p.locator('[aria-label="新歌单名称"]').fill('新合辑')
  await p.locator('.source-list').filter({ hasText: '旅行' }).click()
  await btn('确认合并')
  assert.equal((await list()).at(-1).songIds.length, 7)
  await p.setViewportSize({ width: 320, height: 650 })
  await btn('队列列表')
  await btn('保存队列为歌单')
  if (process.env.CAPTURE) await p.screenshot({ path: 'output/catalog/q10.jpg' })
  assert.deepEqual((await list()).at(-1).songIds, ids.slice(2, 6))
  await btn('关闭')
  if (process.env.CAPTURE) await p.screenshot({ path: 'output/catalog/m10.jpg' })
  await btn('空间画廊')
  await p.locator('.playlist-rail').waitFor()
  assert.deepEqual(errors, [])
  console.log('画廊、网格、置顶、移动、刷新、合并去重、保存队列通过')
} finally {
  await b.close()
}
