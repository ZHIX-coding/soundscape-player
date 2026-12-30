import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const origin = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
const catalog = JSON.parse(readFileSync('public/music-library/catalog.json')).songs
assert.equal(new Set(catalog.map((s) => s.id)).size, catalog.length)
assert(catalog.every((s) => s.genre?.trim() && s.genre !== '未分类' && s.duration > 0))
const styles = [...new Set(catalog.map((s) => s.genre))]
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  for (const width of [1366, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } })
    page.setDefaultTimeout(7000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const btn = (name) => page.getByRole('button', { name, exact: true })
    const search = async (q) => {
      const input = page.locator('input[type=search]').first()
      await input.fill(q)
      await input.press('Enter')
    }
    const panel = btn('筛选与排序')
    const genres = page.getByRole('group', { name: '风格', exact: true })
    const rows = page.locator('.index-title')
    const loaded = page.waitForResponse((res) =>
      new URL(res.url()).pathname.endsWith('/catalog.json'),
    )
    await page.goto(origin, { timeout: 30000 })
    const keys = (songs) => songs.map(({ id, genre }) => [id, genre])
    assert.deepEqual(keys((await (await loaded).json()).songs), keys(catalog))
    await search('Coldplay')
    await panel.click()
    assert.deepEqual(await genres.locator('button').allTextContents(), ['全部', ...styles])
    await btn('摇滚').click()
    await btn('时长').click()
    const expected = catalog
      .filter((s) => s.artist === 'Coldplay' && s.genre === '摇滚')
      .sort((a, b) => a.duration - b.duration)
      .map((s) => s.title)
    assert(expected.length > 1)
    assert.deepEqual(await rows.allTextContents(), expected)
    await panel.click()
    await search('zzz-no-match-000')
    await btn('清除关键词').click()
    assert(await panel.evaluate((el) => el.classList.contains('active')))
    await search('zzz-no-match-000')
    await btn('清空全部条件').click()
    await page.locator('.marquee-wall').waitFor()
    assert(!(await panel.evaluate((el) => el.classList.contains('active'))))
    assert.equal(await page.locator('input[type=search]').first().inputValue(), '')

    // Keep all fault injection inside this isolated browser context.
    let offline = false
    await page.route('**/catalog.json', (route) => {
      if (offline) return route.abort()
      const a = { ...catalog[0], genre: '  ', duration: '123.5', title: 'Fixture A' }
      const b = { ...catalog[1], genre: null, duration: 200, title: 'Fixture B' }
      return route.fulfill({
        json: {
          songs: [b, null, a, a, { id: 'bad', audio: 'data:,bad', title: 'Fixture Invalid' }],
        },
      })
    })
    for (offline of [false, true]) {
      await page.reload({ timeout: 30000 })
      await search('Fixture')
      await panel.click()
      assert.equal(await genres.count(), 0)
      await btn('时长').click()
      assert.deepEqual(await rows.allTextContents(), ['Fixture A', 'Fixture B'])
      assert.match(await page.locator('.home-result').first().textContent(), /2:03/)
    }
    assert.deepEqual(errors, [])
    await page.close()
    console.log(width, '曲风、组合排序、两种清除方式、异常数据与离线缓存通过')
  }
} finally {
  await browser.close()
}
