import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const backupFile = path.join(rootDir, '.local-userdata.json')

function localUserDataPlugin() {
  function attachMiddleware(middlewares) {
    middlewares.use('/__local_userdata', async (req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      if (req.method === 'GET') {
        try {
          const raw = await fs.readFile(backupFile, 'utf8')
          res.end(raw)
        } catch {
          res.end('{}')
        }
        return
      }
      if (req.method === 'POST') {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        try {
          const incoming = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
          if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
            res.statusCode = 400
            res.end('{"ok":false}')
            return
          }
          let existing = {}
          try {
            existing = JSON.parse(await fs.readFile(backupFile, 'utf8')) || {}
          } catch {
            existing = {}
          }
          const merged = { ...existing, ...incoming }
          await fs.writeFile(backupFile, JSON.stringify(merged, null, 2), 'utf8')
          res.end('{"ok":true}')
        } catch {
          res.statusCode = 400
          res.end('{"ok":false}')
        }
        return
      }
      res.statusCode = 405
      res.end('{}')
    })
  }

  return {
    name: 'soundscape-local-userdata',
    configureServer(server) {
      attachMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares)
    },
  }
}

export default defineConfig({
  plugins: [vue(), localUserDataPlugin()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
  },
})
