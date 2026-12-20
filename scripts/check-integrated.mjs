import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  p.setDefaultTimeout(4500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const click = async (selector) => p.locator(selector).first().click()
  await p.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:5173/')
  await p.locator('.marquee-wall').waitFor()

  const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
  const tracks = p.locator('.home-marquee-track')
  assert.equal(await tracks.count(), 3)
  const directions = await tracks.evaluateAll((nodes) =>
    nodes.map((n) => getComputedStyle(n).animationDirection),
  )
  assert.deepEqual(directions, ['reverse', 'normal', 'reverse'])
  await btn('暂停轮播')
  assert.equal(
    await tracks.first().evaluate((n) => getComputedStyle(n).animationPlayState),
    'paused',
  )
  await btn('继续轮播')
  await btn('全部曲目')
  await p.locator('.space-field').waitFor()
  assert.equal(await p.locator('.home-results-heading').count(), 0)
  assert.ok(
    await p.locator('.home-topbar').evaluate((el) => el.getBoundingClientRect().bottom <= 0),
  )
  await btn('列表视图')
  await p.locator('.song-index').waitFor()
  await btn('返回展厅')
  await p.locator('.marquee-wall').waitFor()
  await p.locator('[aria-label="搜索曲库"]').fill('Coldplay')
  await btn('列表视图')
  await click('.home-result')
  await click('.home-dock-track')
  await p.waitForFunction(
    () => Number(document.querySelector('[aria-label="播放进度"]')?.value) > 0,
    null,
    { timeout: 10000 },
  )
  await click('summary.now-tool')
  await btn('跳到人声')
  await p.locator('.lyrics .now').waitFor()
  await p.locator('[aria-label="播放进度"]').hover()
  await p.locator('.seek-tip').waitFor()
  await btn('暂停')
  await p.getByRole('link', { name: '返回' }).click()
  assert.equal(await p.locator('[aria-label="搜索曲库"]').inputValue(), 'Coldplay')
  await btn('返回展厅')
  await click('[href="#/my"]')
  await btn('新建歌单')
  await p.locator('dialog input').first().fill('夜读')
  await btn('创建歌单')
  await click('.collection-focus button:has-text("添加曲目")')
  await click('.collection-picker-item')
  await p.locator('.collection-picker-item').nth(1).click()
  await p.locator('[aria-label="搜索要添加的曲目"]').fill('Coldplay')
  await btn('完成')
  await btn('列表视图')
  const titles = () => p.locator('.collection-track-meta strong').allTextContents()
  const before = await titles()
  assert.equal(before.length, 2)
  await btn('歌单操作')
  await btn('管理曲目')
  await click('.order-row [aria-label^="下移"]')
  await btn('保存')
  const reorderedCover = await p.locator('.collection-track img').first().getAttribute('src')
  await btn('返回歌单')
  assert.equal(
    await p.locator('.playlist-rail [data-depth="0"] img').getAttribute('src'),
    reorderedCover,
  )
  await click('.playlist-rail [data-depth="0"]')
  await p.reload()
  await btn('列表视图')
  await p.locator('.collection-track').first().waitFor()
  assert.deepEqual(await titles(), [...before].reverse())
  await btn('歌单操作')
  await btn('管理曲目')
  await click('.order-row [aria-label^="移除"]')
  await btn('取消')
  assert.equal((await titles()).length, 2)
  await btn('歌单操作')
  await btn('管理曲目')
  await click('.order-row [aria-label^="移除"]')
  await btn('保存')
  await click('.collection-track-play')
  await btn('暂停')
  await p.locator('.collection-track').first().waitFor()
  const expectedCover = await p.locator('.collection-track img').first().getAttribute('src')
  await btn('返回歌单')
  assert.equal(
    await p.locator('.playlist-rail [data-depth="0"] img').getAttribute('src'),
    expectedCover,
  )
  await click('[href="#/artists"]')
  await click('[href="#/my"]')
  await click('.playlist-rail [data-depth="0"]')
  assert.equal(await p.locator('.collection-focus h1').textContent(), '夜读')
  assert.equal(await p.locator('.collection-track').count(), 1)
  await btn('队列列表')
  assert.equal(await p.locator('.queue-row').count(), 1)
  await btn('关闭')
  await p.locator('.home-dock [aria-label="队列拼贴"]').click()
  await p.locator('.wall-current').waitFor()
  await p.getByRole('link', { name: '返回' }).click()
  await btn('返回歌单')
  await p.setViewportSize({ width: 320, height: 660 })
  await click('[href="#/local"]')
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await btn('导入歌曲')
  await p.locator('dialog').waitFor()
  assert.deepEqual(errors, [])
  console.log('浏览、播放、歌单、队列和本地导入入口检查通过')
} finally {
  await browser.close()
}
