import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const p = await b.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  })
  p.setDefaultTimeout(5500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
  const nav = async (s) => p.locator('.home-topbar-actions [href="#/' + s + '"]').click()
  const search = p.getByRole('searchbox', { name: '搜索曲库' })
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:5173/') + '#/artists')
  await p.locator('.artist-feature').waitFor()
  await search.fill('Coldplay')
  await btn('关注 Coldplay')
  await p.reload()
  await btn('我关注的')
  assert.deepEqual(await p.locator('.portrait-rail strong').allTextContents(), ['Coldplay'])
  await btn('歌手精选')
  await btn('已关注')
  await p.locator('.artist-directory a').first().click()
  assert.equal(await p.locator('.artist-info h1').innerText(), 'Coldplay')
  await btn('播放全部')
  await p.locator('.artist-actions button:has-text("暂停播放")').waitFor()
  await btn('查看全部')
  await p.locator('.space-song').first().waitFor()
  const count = await p.locator('.space-song').count()
  await btn('列表视图')
  assert.equal(await p.locator('.artist-song').count(), count)
  await btn('空间视图')
  await btn('队列列表')
  assert.equal(await p.locator('.queue-row').count(), count)
  await btn('关闭')
  await btn('返回歌手主页')
  await search.fill('Yellow')
  assert.equal(await p.locator('.artist-song').count(), 1)
  await p.locator('.artist-back').click()
  await btn('取消关注 Coldplay')
  await btn('查看全部歌手')
  await p.locator('.artist-heading select').selectOption({ index: 1 })
  await p.locator('.artist-directory a').last().click()
  await p.locator('.artist-back').click()
  await p.waitForFunction(() => scrollY > 20)
  await nav('library')
  await p.locator('.marquee-wall').waitFor()
  for (const width of [320, 375, 430, 768, 1024, 1366]) {
    await p.setViewportSize({ width, height: width < 400 ? 680 : 840 })
    for (const path of ['artists', 'my', 'local', 'library']) {
      await nav(path)
      await p
        .locator(
          {
            artists: '.artist-directory',
            my: '.playlist-rail',
            local: '.local-start',
            library: '.marquee-wall',
          }[path],
        )
        .waitFor()
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        path + ' ' + width,
      )
      assert.ok(
        await p.evaluate(() => {
          const nav = document.querySelector('.home-topbar-actions').getBoundingClientRect(),
            dock = document.querySelector('.home-dock').getBoundingClientRect()
          return dock.bottom <= nav.top || dock.top >= nav.bottom
        }),
        path + ' bottom bar ' + width,
      )
    }
  }
  assert.deepEqual(errors, [])
  console.log('歌手关注、整组播放、搜索、返回定位与六种宽度检查通过')
} finally {
  await b.close()
}
