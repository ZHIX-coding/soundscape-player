import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { isRecord, validBackupEntry } from './src/backupSchema.js'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
class InvalidBackup extends Error {}

export function localUserDataPlugin(backupFile = path.join(rootDir, '.local-userdata.json')) {
  let pending = Promise.resolve()
  async function readBackup() {
    try {
      const parsed = JSON.parse(await fs.readFile(backupFile, 'utf8'))
      if (!isRecord(parsed)) throw new InvalidBackup()
      return parsed
    } catch (error) {
      if (error.code === 'ENOENT') return {}
      if (error instanceof SyntaxError) throw new InvalidBackup()
      throw error
    }
  }
  async function writeBackup(data) {
    const snapshot = { ...(await readBackup()), ...data }
    await fs.writeFile(backupFile + '.tmp', JSON.stringify(snapshot), { mode: 0o600 })
    await fs.rename(backupFile + '.tmp', backupFile)
  }
  function attachMiddleware(middlewares) {
    middlewares.use('/__local_userdata', async (req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      const origin = req.headers.origin
      if (
        !local ||
        req.headers['x-soundscape'] !== 'backup' ||
        (origin &&
          !['http://' + req.headers.host, 'https://' + req.headers.host].includes(origin)) ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
      ) {
        res.writeHead(403).end('{}')
        return
      }
      try {
        if (req.method === 'GET') {
          res.end(JSON.stringify(await readBackup()))
          return
        }
        if (req.method === 'POST') {
          const chunks = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > 2 * 1024 * 1024) {
              res.writeHead(413).end('{}')
              req.destroy()
              return
            }
            chunks.push(chunk)
          }
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          if (!isRecord(data)) return res.writeHead(400).end('{}')
          if (!Object.entries(data).every(([key, value]) => validBackupEntry(key, value)))
            return res.writeHead(400).end('{}')
          const job = pending.then(() => writeBackup(data))
          pending = job.catch(() => {})
          await job
          res.end('{"ok":true}')
          return
        }
      } catch (error) {
        if (error instanceof InvalidBackup) {
          res.writeHead(409).end('{"error":"invalid_backup"}')
          return
        }
        res.writeHead(error instanceof SyntaxError ? 400 : 500).end('{"ok":false}')
        return
      }
      res.setHeader('Allow', 'GET, POST')
      res.statusCode = 405
      res.end('{}')
    })
  }

  return {
    name: 'soundscape-local-userdata',
    configureServer(server) {
      attachMiddleware(server.middlewares)
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    vue(),
    mode !== 'browser-test' &&
      loadEnv(mode, rootDir).VITE_LOCAL_BACKUP === 'true' &&
      localUserDataPlugin(),
  ],
  base: './',
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.local-userdata.json*'] },
  },
}))
