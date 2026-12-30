import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const ids = JSON.parse(fs.readFileSync('public/music-library/catalog.json', 'utf8'))
  .songs.slice(0, 5)
  .map((s) => 'remote:' + s.id)
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--mute-audio'],
})
try {
  const p = await b.newPage()
  p.setDefaultTimeout(5000)
  await p.addInitScript((ids) => {
    if (!localStorage.getItem('soundscape.v1.collection'))
      localStorage.setItem(
        'soundscape.v1.collection',
        JSON.stringify({ lists: [{ id: 'mix', name: '测试', songIds: ids }], favorites: [] }),
      )
  }, ids)
  const go = (path) => p.goto((process.env.PREVIEW_URL || 'http://127.0.0.1:4212/') + '#/' + path)
  const el = (s) => p.locator(s).first()
  async function drag(row) {
    const grips = p.locator(row + ' .sort-grip')
    await grips.first().waitFor()
    await p.waitForTimeout(350)
    const a = await grips.first().boundingBox(),
      c = await grips.nth(2).boundingBox()
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await p.mouse.down()
    await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 8 })
    await p.mouse.up()
  }
  await go('artists/Coldplay')
  const play = el('.artist-actions button')
  await play.waitFor()
  await p.waitForTimeout(400)
  const a = await play.boundingBox(),
    i = await play.locator('svg').boundingBox()
  assert(Math.abs(a.x + a.width / 2 - i.x - i.width / 2) < 4)
  await play.click()
  await el('button[aria-label="队列列表"]').click()
  const first = await el('.queue-row').getAttribute('data-track-id')
  await drag('.queue-row')
  assert.equal(await p.locator('.queue-row').nth(2).getAttribute('data-track-id'), first)
  await p.keyboard.press('Escape')
  await go('my/mix')
  await el('[aria-label="歌单操作"]').click()
  await p.getByRole('button', { name: '管理曲目', exact: true }).last().click()
  const title = await el('.order-row span').textContent()
  await drag('.order-row')
  assert.equal(await p.locator('.order-row span').nth(2).textContent(), title)
  await el('.draft-tools button:last-child').click()
  assert.equal(await el('.order-row span').textContent(), title)
  await el('.draft-tools button:nth-child(3)').click()
  await p.getByRole('button', { name: '保存', exact: true }).click()
  await p.reload()
  assert.deepEqual(
    await p.evaluate(
      () =>
        JSON.parse(localStorage['soundscape.v1.collection']).lists.find((l) => l.id === 'mix')
          .songIds,
    ),
    ids.reverse(),
  )
  await go('library')
  const input = el('input[placeholder]:visible')
  await input.fill('Faye Wong')
  await input.press('Enter')
  await el('.home-result').waitFor()
  await go('player')
  await el('[aria-label="显示"]').click()
  await el('.sync-adjust button:last-child').click()
  assert.deepEqual(
    await p.evaluate(() =>
      Object.values(JSON.parse(localStorage['soundscape.v1.appearance']).trackOffsets),
    ),
    [50],
  )
  await el('.display-panel [aria-label="关闭"]').click()
  await el('.now-dock [aria-label="下一首"]').click()
  await el('[aria-label="显示"]').click()
  assert.equal((await el('[aria-label="重置歌词同步"]').textContent()).trim(), '0.00 秒')
  console.log('按钮居中、队列拖动、歌单撤销与保存、别名检索、单曲歌词校准通过')
} finally {
  await b.close()
}
