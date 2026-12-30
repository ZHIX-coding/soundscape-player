import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { test, after } from 'node:test'

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
const { songs } = JSON.parse(readFileSync('public/music-library/catalog.json'))
const ids = songs.slice(0, 5).map((s) => 'remote:' + s.id)
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
after(() => browser.close())
function check(name, run) {
  test(name, async () => {
    const p = await browser.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(6000)
    p.setDefaultNavigationTimeout(30000)
    await p.addInitScript((ids) => {
      if (sessionStorage.seeded) return
      sessionStorage.seeded = '1'
      localStorage['soundscape.v1.player'] = JSON.stringify({
        id: ids[0],
        queue: ids,
        position: 24,
      })
      localStorage['soundscape.v1.collection'] = JSON.stringify({
        favorites: [ids[1]],
        lists: [{ id: 'mix', name: 'mix', songIds: ids }],
      })
    }, ids)
    const state = (k) => p.evaluate((k) => JSON.parse(localStorage['soundscape.v1.' + k]), k)
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const search = async (title) => {
      const f = p.getByRole('searchbox').first()
      await f.fill(title)
      await f.press('Enter')
    }
    const insert = async (i) => {
      await search(songs[i].title)
      await btn(songs[i].title + ' 更多操作')
      await btn('下一首播放')
    }
    try {
      await run({ p, state, btn, search, insert })
      assert.deepEqual(errors, [])
    } finally {
      await p.close()
    }
  })
}
check('取消连续插播后恢复原始顺序', async ({ p, state, btn, insert }) => {
  await p.goto(base)
  await insert(2)
  await insert(3)
  await p.reload()
  await btn('队列列表')
  for (const i of [2, 3]) await btn('取消插播 ' + songs[i].title)
  assert.deepEqual((await state('player')).queue, ids)
})
check('不存在的歌单不能展示我的收藏', async ({ p }) => {
  await p.goto(base + '#/my/deleted')
  await p.locator('.home-dock').waitFor()
  assert.equal(await p.locator('.collection-gallery').count(), 0)
  await p.getByText('找不到这张歌单').waitFor()
  await p.getByRole('link', { name: '返回歌单' }).click()
  await p.locator('.record-caption').waitFor()
})
check('曲库缺失时编辑收藏后仍保留原有引用', async ({ p, state, btn, search }) => {
  await p.route('**/catalog.json', (r) =>
    r.fulfill({ json: { songs: songs.filter((_, i) => i !== 1) } }),
  )
  await p.goto(base)
  await search('Yellow')
  await btn('收藏 Yellow')
  await p.unroute('**/catalog.json')
  await p.reload()
  await p.locator('.home-dock').waitFor()
  assert.deepEqual((await state('collection')).lists[0].songIds, ids)
  assert.deepEqual((await state('collection')).favorites, [ids[1], ids[0]])
})

check('删除正在播放的本地歌曲后，下一首只播放一次', async ({ p, state, btn, insert }) => {
  await p.goto(base + '#/local')
  await btn('导入歌曲')
  await p
    .locator('dialog input[multiple]')
    .first()
    .setInputFiles('scripts/fixtures/media/orbit.mp3')
  await btn('导入并播放')
  await p.locator('.home-dock-play[aria-label=暂停]').waitFor()
  await p.goto(base + '#/library')
  await insert(2)
  await p.goto(base + '#/local')
  await btn('批量管理')
  await btn('全选')
  await btn('移除')
  await btn('移除本地歌曲')
  await p.locator('.local-start').waitFor()
  const after = await state('player')
  assert.equal(after.id, ids[2])
  assert(!after.pending.includes(after.id))
  await p.locator('.home-dock [aria-label=下一首]').click()
  assert.notEqual((await state('player')).id, after.id)
})
check('取消外部插播并保留手动排序，刷新后可继续取消', async ({ p, state, btn, insert }) => {
  await p.goto(base)
  await btn('队列列表')
  await btn('下移 ' + songs[3].title)
  await btn('关闭')
  for (const i of [3, 2, 5]) await insert(i)
  await btn('队列列表')
  await btn('取消插播 ' + songs[3].title)
  await p.reload()
  await btn('队列列表')
  await btn('取消插播 ' + songs[5].title)
  await btn('取消插播 ' + songs[2].title)
  assert.deepEqual((await state('player')).queue, [ids[0], ids[1], ids[2], ids[4], ids[3]])
})
