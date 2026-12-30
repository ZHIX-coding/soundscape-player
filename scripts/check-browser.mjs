import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { test, before, after } from 'node:test'

const shots = process.env.SCREENSHOT_DIR || 'output/playwright/regression'
let server,
  browser,
  origin = process.env.PREVIEW_URL
before(async () => {
  await mkdir(shots, { recursive: true })
  if (!origin) {
    server = await createServer({
      mode: 'browser-test',
      server: { host: '127.0.0.1', port: 4188, open: false, hmr: false },
    })
    await server.listen()
    origin = server.resolvedUrls.local[0]
  }
  origin = origin.replace(/\/$/, '')
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--mute-audio'],
  })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

function scenario(name, run) {
  test(name, async () => {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(5000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const btn = (n) => p.getByRole('button', { name: n, exact: true }).first()
    const click = (n) => btn(n).click()
    const link = (n) => p.getByRole('link', { name: n, exact: true }).first().click()
    const q = (s) => p.locator(s).first()
    const seek = q('.now-dock [aria-label="播放进度"]')
    const search = async (text) => {
      const field = p.getByRole('searchbox').first()
      await field.fill(text)
      await field.press('Enter')
    }
    const state = (key) =>
      p.evaluate((k) => JSON.parse(localStorage.getItem('soundscape.v1.' + k)), key)
    const shot = async (label) => {
      await p.locator('.toast').waitFor({ state: 'hidden' })
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await p.screenshot({ path: shots + '/' + label + '.png' })
    }
    const go = async (path) => {
      await p.goto(origin + '/#/' + path, { timeout: 20000 })
      await p.waitForSelector('#app main')
    }
    const mobile = () => p.setViewportSize({ width: 390, height: 844 })
    try {
      await go('library')
      await q('.home-cover').waitFor()
      assert(
        await p.locator('.home-cover[aria-label$="茉莉花"]').count(),
        '需要 browser-test 固定曲库，请取消 PREVIEW_URL 或指定测试构建',
      )
      await run({ p, btn, click, link, q, seek, search, state, shot, go, mobile })
      assert.deepEqual(errors, [])
    } catch (error) {
      console.log(p.url(), (await p.locator('body').innerText()).slice(-230))
      throw error
    } finally {
      await p.close()
    }
  })
}

scenario(
  '发现、键盘与拖动、搜索和组合筛选',
  async ({ p, click, q, search, shot, mobile, state, link }) => {
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await shot('曲库-桌面')
    const cover = q('.home-cover')
    await cover.focus()
    await p.keyboard.press('Tab')
    assert(
      await p
        .locator('.home-cover:not([aria-hidden])')
        .nth(1)
        .evaluate((el) => el === document.activeElement),
    )
    await cover.focus()
    assert(await cover.evaluate((el) => el === document.activeElement))
    const row = q('.home-marquee-row')
    const before = await row.locator('.home-cover').first().boundingBox()
    await row.hover()
    await p.mouse.down()
    await p.mouse.move(370, before.y + 60, { steps: 12 })
    await p.mouse.up()
    assert(Math.abs((await cover.boundingBox()).x - before.x) > 80)
    assert(!(await q('.home-dock-play').evaluate((el) => el.getAttribute('aria-label') === '暂停')))
    await cover.press('Enter')
    await click('暂停')
    await link('返回')
    const queue = (await state('player')).queue
    await search('Golden')
    await q('.home-result').waitFor()
    assert.equal(await p.locator('.home-result').count(), 1)
    await search('茉莉花')
    await q('.home-result').click()
    await q('.home-dock-play[aria-label=暂停]').click()
    assert.deepEqual((await state('player')).queue, queue)
    await search('无匹配测试')
    await click('清除关键词')
    await search('Golden')
    await click('清除搜索')
    assert(
      await p
        .getByRole('searchbox')
        .first()
        .evaluate((el) => el === document.activeElement),
    )
    await click('筛选与排序')
    await click('电子')
    await click('时长')
    await click('筛选与排序')
    await click('列表视图')
    assert.deepEqual(await p.locator('.index-title').allTextContents(), ['远星回声', '蓝调末班车'])
    await click('返回展厅')
    await mobile()
    await shot('曲库-手机')
  },
)

scenario(
  '逐字歌词、布局切换、全屏与刷新恢复',
  async ({ p, q, go, click, seek, shot, mobile, state }) => {
    await go('player')
    await click('显示')
    await click('双栏')
    await click('取色')
    await click('关闭')
    await seek.fill('16.2')
    await q('.lyrics .word-current').waitFor()
    assert.equal(await q('.lyrics .word-current').innerText(), '满')
    await p.waitForFunction(
      () =>
        parseFloat(
          document.querySelector('.lyrics .word-current')?.style.getPropertyValue('--ink'),
        ) > 35,
    )
    await click('显示')
    await click('环绕')
    await click('折射')
    await click('关闭')
    await q('.orbit-line.now .word-current').waitFor()
    assert(Math.abs(Number(await seek.inputValue()) - 16.2) < 0.15)
    await q('.orbit-lyrics').hover()
    await p.mouse.wheel(0, 150)
    await click('回到当前句')
    await click('显示')
    await click('静态')
    await click('封面')
    await p.getByRole('switch', { name: '减少动效' }).check()
    await click('关闭')
    await click('全屏')
    await q('[aria-label=退出全屏]').waitFor()
    await shot('茉莉花-全屏')
    await click('退出全屏')
    await seek.fill('31')
    await p.reload()
    await seek.waitFor()
    await p.waitForFunction(() => Number(document.querySelector('.timeline input')?.value) > 30)
    assert.equal((await state('appearance')).reduceMotion, true)
    await q('.now-playing.photo-background.reduce-motion.layout-static').waitFor()
    await mobile()
    const last = p.locator('.lyrics button[aria-label]').last()
    await last.click()
    await p.locator('.lyrics button[aria-current=true]').waitFor()
    assert.equal(await last.getAttribute('aria-current'), 'true')
    await shot('舞台-手机')
    await seek.press('Home')
    await p.waitForFunction(() => Number(document.querySelector('.timeline input').value) === 0)
  },
)

scenario(
  '收藏、校验、歌单增删改、结束切歌与单曲循环',
  async ({ p, q, click, link, search, state, seek, shot }) => {
    await search('Golden')
    await click('收藏 Golden Sunrise')
    await click('Golden Sunrise 更多操作')
    await click('新建歌单并添加')
    await click('创建歌单')
    await p.getByText('请输入歌单名称').waitFor()
    const name = q('dialog form input')
    await name.fill('  夜读  ')
    await click('创建歌单')
    await click('返回展厅')
    await q('[href="#/my"]').click()
    await q('.record-caption').filter({ hasText: '夜读' }).waitFor()
    await q('.playlist-rail [data-depth="0"]').click()
    await click('歌单操作')
    await click('添加曲目')
    await p.locator('.collection-picker-item').filter({ hasText: 'Crazy Glue' }).click()
    await click('完成')
    await click('播放全部')
    await q('.home-dock-play[aria-label=暂停]').waitFor()
    await q('.home-dock-track').click()
    await click('暂停')
    await click('显示')
    await click('双栏')
    await click('关闭')
    await seek.fill('24.2')
    await q('.now-meta h1').filter({ hasText: 'Golden Sunrise' }).waitFor()
    await shot('播放舞台')
    await click('播放')
    await seek.press('End')
    await p.getByRole('heading', { name: 'Crazy Glue' }).waitFor()
    await click('顺序播放')
    await click('随机播放')
    await p.waitForFunction(() => Number(document.querySelector('.timeline input')?.max) > 100)
    await seek.press('End')
    await p.waitForFunction(() => Number(document.querySelector('.timeline input')?.value) < 2)
    assert.equal(await q('.now-meta h1').innerText(), 'Crazy Glue')
    await click('暂停')
    await link('返回')
    await click('歌单操作')
    await click('管理曲目')
    await click('移除 Golden Sunrise')
    await click('保存')
    assert.equal((await state('collection')).lists[0].songIds.length, 1)
    await click('歌单操作')
    await click('编辑歌单')
    await name.fill('午后')
    await click('保存更改')
    await click('歌单操作')
    await click('删除歌单')
    await click('确认删除')
    await q('.record-caption').waitFor()
    assert.equal((await state('collection')).lists.length, 0)
    assert.equal((await state('collection')).favorites.length, 1)
  },
)

scenario(
  '坏存储、无效路由、移出和追加、播放失败后重试',
  async ({ p, q, click, link, go, search, state }) => {
    await go('playlist/missing')
    await p.getByText('找不到这张歌单', { exact: false }).waitFor()
    await p.evaluate(() => localStorage.setItem('soundscape.v1.collection', '{'))
    await go('my')
    await p.reload()
    await p
      .getByText(/我喜欢/)
      .first()
      .waitFor()
    await go('library')
    await click('队列列表')
    await p
      .locator('.queue-row')
      .filter({ hasText: '远星回声' })
      .getByRole('button', { name: '移出队列' })
      .click()
    await click('关闭')
    await search('远星回声')
    await click('远星回声 更多操作')
    await click('加入播放队列')
    assert.equal((await state('player')).queue.at(-1), 'orbit')
    await q('.home-result').click()
    await q('.home-dock-track').click()
    await p.getByText('纯音乐').waitFor()
    await link('返回')
    const media = /\/golden-sunrise[^/]*\.mp3$/
    await p.route(media, (r) => r.abort())
    await search('Golden')
    await q('.home-result').click()
    await p
      .getByRole('status')
      .filter({ hasText: /未成功|无法读取/ })
      .waitFor()
    await p.unroute(media)
    await q('.home-dock-play').click()
    await q('.home-dock-play[aria-label=暂停]').waitFor()
  },
)

scenario(
  '窄屏导入、增强 LRC、播放设置、拼贴及队列重排',
  async ({ p, q, btn, click, link, go, seek, shot, state }) => {
    await p.setViewportSize({ width: 320, height: 660 })
    await go('local')
    await click('导入歌曲')
    await q('dialog input[multiple]').setInputFiles([
      {
        name: '中文试听.mp3',
        mimeType: 'audio/mpeg',
        buffer: await readFile('scripts/fixtures/media/orbit.mp3'),
      },
      {
        name: '中文试听.lrc',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          '[00:01.00]第一句\n[00:03.20]<00:03.20>第<00:04.20>二<00:05.20>句<00:06.20>',
        ),
      },
    ])
    await q('.import-form').waitFor()
    await p.getByLabel('歌名', { exact: true }).fill('中文试听')
    await click('导入并播放')
    await q('.home-dock-play[aria-label=暂停]').click()
    await q('.home-dock-track').click()
    await click('显示')
    await click('双栏')
    await click('关闭')
    await click('第二句')
    await p.reload()
    await seek.fill('4.6')
    await q('.word-current').filter({ hasText: '二' }).waitFor()
    await click('播放设置')
    const dialog = p.getByRole('dialog')
    await dialog.getByLabel('调节音量').fill('0.31')
    await dialog.getByLabel('播放模式').selectOption('单曲循环')
    await p.keyboard.press('Escape')
    assert(await btn('播放设置').evaluate((el) => el === document.activeElement))
    await click('播放设置')
    assert.equal(await dialog.getByLabel('调节音量').inputValue(), '0.31')
    assert.equal(await dialog.getByLabel('播放模式').inputValue(), '单曲循环')
    await click('关闭')
    await click('全屏')
    await shot('本地全屏')
    await click('退出全屏')
    await link('队列拼贴')
    const queueUrl = p.url()
    await link('打开播放详情')
    assert(Math.abs(Number(await seek.inputValue()) - 4.6) < 0.15)
    await link('返回')
    await q('.wall-current').waitFor()
    assert.equal(p.url(), queueUrl)
    assert.equal(await q('.wall-current h2').innerText(), '中文试听')
    await p.waitForFunction(() => {
      const rail = document.querySelector('.wall-viewport')
      const card = document.querySelector('.wall-current').getBoundingClientRect()
      return (
        Math.abs(
          card.top +
            card.height / 2 -
            rail.getBoundingClientRect().top -
            (rail.clientHeight -
              parseFloat(getComputedStyle(rail).getPropertyValue('--wall-controls-space'))) /
              2,
        ) < 2
      )
    })
    const progress = p.getByRole('slider', { name: '当前曲目进度' })
    await progress.fill('5')
    await progress.press('ArrowRight')
    assert(Number(await progress.inputValue()) > 5)
    await click('收藏当前曲目')
    assert.equal(await btn('取消收藏当前曲目').getAttribute('aria-pressed'), 'true')
    await click('更多操作')
    assert(await btn('已在播放队列').isDisabled())
    await click('关闭')
    await click('队列列表')
    const order = () => p.locator('.queue-row .track b').allTextContents()
    const old = await order()
    assert(old.length > 1)
    await click('上移 ' + old[1])
    const saved = await order()
    assert.deepEqual(saved, [old[1], old[0], ...old.slice(2)])
    await click('关闭')
    await p.reload()
    await click('队列列表')
    assert.deepEqual(await order(), saved)
    await click('关闭')
    assert.equal((await state('player')).mode, '单曲循环')
  },
)
