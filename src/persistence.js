import { backupKeys as SYNC_KEYS, isRecord, validBackupEntry } from './backupSchema.js'

export { isRecord }
const PREFIX = 'soundscape.v1.'

let syncTimer
let syncEnabled = false

function collectLocalSnapshot(keys) {
  const snapshot = {}
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(PREFIX + key)
      if (raw !== null) {
        const value = JSON.parse(raw)
        if (validBackupEntry(key, value)) snapshot[key] = value
      }
    } catch {
      // A damaged entry must not prevent the other preferences being backed up.
    }
  }
  return snapshot
}

const dirtyKeys = new Set()
function scheduleDiskBackup(key) {
  if (!syncEnabled) return
  dirtyKeys.add(key)
  if (syncTimer) return
  syncTimer = setTimeout(() => {
    syncTimer = undefined
    const payload = collectLocalSnapshot(dirtyKeys)
    dirtyKeys.clear()
    if (!Object.keys(payload).length) return
    fetch('/__local_userdata', {
      signal: AbortSignal.timeout(5000),
      method: 'POST',
      headers: { 'X-Soundscape': 'backup', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((response) => {
        if (!response.ok) throw new Error('Backup failed')
      })
      .catch(() => {
        for (const name of Object.keys(payload)) dirtyKeys.add(name)
        console.warn('本机备份未完成，将在下次保存时重试')
      })
  }, 200)
}

export async function syncUserData() {
  try {
    const response = await fetch('/__local_userdata', {
      headers: { 'X-Soundscape': 'backup' },
      signal: AbortSignal.timeout(1500),
    })
    if (!response.ok) return
    const disk = await response.json()
    if (!isRecord(disk)) return
    syncEnabled = true
    for (const key of SYNC_KEYS) {
      try {
        const local = localStorage.getItem(PREFIX + key)
        if (validBackupEntry(key, disk[key])) {
          if (local === null) localStorage.setItem(PREFIX + key, JSON.stringify(disk[key]))
        } else if (local !== null) scheduleDiskBackup(key)
      } catch {
        // One oversized entry must not prevent smaller preferences from restoring.
        continue
      }
    }
  } catch {
    // Static deployments without the local Vite middleware simply use localStorage.
  }
}

export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback
  } catch {
    return fallback
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
    if (SYNC_KEYS.includes(key)) scheduleDiskBackup(key)
    return true
  } catch {
    return false
  }
}

export function createId(prefix = '') {
  const raw =
    globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + Math.random().toString(36).slice(2)
  return prefix + raw
}

export function time(seconds) {
  const n = Math.max(0, Math.floor(Number(seconds) || 0))
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
