import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({
    viewport: { width: 1366, height: 800 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(10000)
  await p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/player')
  const click = (sel) => p.locator(sel).first().click()
  await click('.now-dock .play')
  assert.equal(await p.getByRole('button', { name: '歌词', exact: true }).count(), 0)
  const display = p.locator('.hint-tool[aria-label="显示"]')
  assert.equal(await display.locator('span').isVisible(), false)
  await display.hover()
  await display.locator('span').waitFor()
  await click('[aria-label="全屏"]')
  await p.locator('.cinema[data-phase="intro"]').waitFor()
  await click('.voice-cue')
  await p.locator('.cinema-reading .lyrics .now').waitFor()
  const camera = p.locator('.scene-perspective .art-frame')
  await camera.waitFor()
  assert.equal(await camera.evaluate((el) => getComputedStyle(el).animationName), 'lens-pass')
  await p.waitForFunction(() => {
    const word = document.querySelector('.scene-perspective .art-line.now .word-current')
    return (
      word &&
      getComputedStyle(word).backgroundImage.includes('gradient') &&
      word.style.getPropertyValue('--ink')
    )
  })
  await p.waitForFunction(() =>
    ['.now-header', '.now-dock'].every(
      (sel) => getComputedStyle(document.querySelector(sel)).opacity === '0',
    ),
  )
  await p.mouse.move(100, 150)
  await p.mouse.move(680, 360)
  await p.mouse.wheel(0, 160)
  await p.locator('.is-browsing .lyric-time').first().waitFor()
  assert.equal(await p.locator('.lyric-time').count(), await p.locator('.lyrics button').count())
  await click('.resume-lyrics')
  await click('[aria-label="退出全屏"]')
  await p.locator('.scene-perspective .background-refraction').waitFor()
  await display.click()
  const settings = p.locator('.display-panel')
  assert.equal(await settings.locator('.view-grid button').count(), 14)
  await settings.getByRole('button', { name: '双栏' }).click()
  await settings.getByRole('button', { name: '柔焦' }).click()
  await settings.getByRole('button', { name: '关闭' }).click()
  await p.locator('.layout-split.album-stage').waitFor()
  await click('.now-dock .play')
  const position = () => p.locator('.now-dock input[type="range"]').first().inputValue()
  await p.locator('.now-dock .play[aria-label="播放"]').waitFor()
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  const before = await position()
  const box = await p.locator('.lyrics').boundingBox()
  const x = box.x + box.width * 0.55
  await p.mouse.move(x, box.y + box.height * 0.76)
  await p.mouse.down()
  await p.mouse.move(x, box.y + box.height * 0.3, { steps: 14 })
  await p.mouse.up()
  await p.locator('.is-browsing').waitFor()
  assert.equal(await position(), before)
  const target = p.locator('.lyric-time').nth(6)
  const [minutes, seconds] = (await target.innerText()).split(':').map(Number)
  await target.click()
  await p.locator('.is-browsing').waitFor({ state: 'hidden' })
  assert.ok(Math.abs(Number(await position()) - (minutes * 60 + seconds)) < 1.1)
  for (const [width, height] of [
    [1366, 800],
    [375, 812],
    [844, 390],
    [568, 320],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(() => {
      const cover = document.querySelector('.now-album').getBoundingClientRect()
      const dock = document.querySelector('.now-dock').getBoundingClientRect()
      return cover.bottom <= dock.top && cover.left >= 0
    })
  }
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await click('.now-dock [aria-label="下一首"]')
  await p.waitForFunction(
    () =>
      document.querySelector('.album-atmosphere img')?.src ===
      document.querySelector('.now-album img')?.src,
  )
  assert.deepEqual(errors, [])
  console.log('全屏前奏、人声、控制栏收起、歌词浏览、横竖屏与切歌通过')
} finally {
  await browser.close()
}
