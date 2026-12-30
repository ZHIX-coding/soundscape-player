import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 375, height: 812 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(6500)
  const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4212/'
  const l = (s) => p.locator(s).first()
  const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
  const edit = async () => {
    await l('.space-more').click()
    await btn('封面与歌词')
  }
  const batch = async () => {
    await btn('批量管理')
    await btn('全选')
  }
  const done = () => p.locator('dialog[open]').waitFor({ state: 'hidden' })
  await p.goto(base + '#/local')
  await btn('导入歌曲')
  const dir = 'public/music-library/audio/'
  const buffer = fs.readFileSync(dir + fs.readdirSync(dir).find((name) => name.endsWith('.mp3')))
  await l('dialog input[multiple]').setInputFiles(
    ['a', 'b'].map((n) => ({ name: n + '.mp3', mimeType: 'audio/mpeg', buffer })),
  )
  await btn('确认导入')
  await btn('完成')
  await l('.space-song').click()
  await p.locator('.home-dock-play[aria-label="暂停"]').waitFor()
  await edit()
  const title = await l('.home-dock-meta b').innerText()
  assert.equal(await p.locator('.music-editor input:not([type=file])').count(), 0)
  const lyrics = (text) =>
    l('[aria-label="替换歌词"]').setInputFiles({
      name: 'test.lrc',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    })
  await lyrics('invalid')
  await p.locator('.music-editor [role=alert]').waitFor()
  await lyrics('[00:00.00]新歌词')
  await p.locator('.lyric-sample').getByText('新歌词').waitFor()
  await l('[aria-label="替换封面"]').setInputFiles('src/assets/soundscape-icon.png')
  await btn('撤销封面替换')
  await l('[aria-label="替换封面"]').setInputFiles('src/assets/soundscape-icon.png')
  await btn('保存修改')
  await done()
  assert.equal(await l('.home-dock-meta b').innerText(), title)
  await p.locator('.home-dock-play[aria-label="暂停"]').waitFor()
  await p.reload()
  await l('.space-song').waitFor()
  await edit()
  assert.equal(await l('.edit-top strong').innerText(), title)
  assert.match(await l('.cover-edit img').getAttribute('src'), /^blob:/)
  assert.match(await l('.lyric-sample').innerText(), /新歌词/)
  await lyrics('[00:00.00]放弃这次')
  await p.getByText('放弃这次').waitFor()
  await btn('取消')
  await btn('放弃修改')
  await p.keyboard.press('Escape')
  await batch()
  await btn('换封面')
  await l('[aria-label="替换封面"]').setInputFiles('src/assets/soundscape-icon.png')
  await btn('保存修改')
  await btn('确认批量修改')
  await done()
  assert.ok(
    await p
      .locator('.space-song img')
      .evaluateAll((imgs) => imgs.every((img) => img.src.startsWith('blob:'))),
  )
  await batch()
  await btn('收藏')
  await done()
  await batch()
  await btn('加入歌单')
  await btn('新建歌单并添加')
  await l('dialog input').fill('试听合辑')
  await btn('创建歌单')
  await done()
  await batch()
  await btn('移除')
  assert.equal(await p.locator('.edit-review li').count(), 2)
  await btn('返回')
  await btn('移除')
  await btn('移除本地歌曲')
  await l('.local-start').waitFor()
  await p.reload()
  await l('.local-start').waitFor()
  await p.goto(base + '#/library')
  const search = l('[type=search]')
  await search.fill('Yellow')
  await search.press('Enter')
  await l('.index-more').click()
  await btn('封面与歌词')
  await lyrics('[00:00.00]内置测试')
  await p.getByText('内置测试').waitFor()
  await btn('保存修改')
  await done()
  await p.reload()
  await search.fill('Yellow')
  await search.press('Enter')
  await l('.index-more').click()
  await btn('封面与歌词')
  await btn('恢复原版')
  await btn('恢复原版')
  await done()
  await search.fill('Yellow')
  await search.press('Enter')
  assert.equal(await l('.index-title').innerText(), 'Yellow')
  assert.deepEqual(errors, [])
  console.log('编辑、替换、刷新恢复、批量修改、收藏、建单、移除及还原通过')
} finally {
  await browser.close()
}
