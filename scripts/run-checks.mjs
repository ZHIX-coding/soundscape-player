import { spawn } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import { createServer } from 'vite'

const names = (await readdir(new URL('.', import.meta.url)))
  .filter((file) => /^check-.*\.mjs$/.test(file))
  .map((file) => file.slice(6, -4))
  .filter((name) => name !== 'release')
  .sort()
const selected = [...new Set(process.argv.slice(2))]
for (const name of selected) {
  if (!names.includes(name)) throw new Error('未知测试名称 ' + name)
}
const checks = selected.length ? selected : names
// Use a private server so checks never write to a developer's disk backup.
process.env.VITE_LOCAL_BACKUP = 'false'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4213, open: false, hmr: false },
})
const failed = []
try {
  await server.listen()
  for (const name of checks) {
    console.log('\n▶', name)
    const env = { ...process.env, PREVIEW_URL: server.resolvedUrls.local[0] }
    // The browser suite supplies its own fixtures and Vite mode.
    if (name === 'browser') delete env.PREVIEW_URL
    const status = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['scripts/check-' + name + '.mjs'], {
        env,
        stdio: 'inherit',
      })
      child.once('error', reject)
      child.once('close', resolve)
    })
    if (status !== 0) failed.push(name)
  }
} finally {
  await server.close()
}
console.log('通过', checks.length - failed.length, '/', checks.length)
if (failed.length) {
  console.error('失败项目', failed.join(', '))
  process.exitCode = 1
}
