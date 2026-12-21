const PREFIX = 'soundscape.v1.'
const SYNC_KEYS = [
  'collection',
  'listenCounts',
  'recentTracks',
  'followedArtists',
  'appearance',
  'activeCollection',
  'librarySearches',
  'player',
]

let syncTimer
let syncEnabled = false

function collectLocalSnapshot(keys) {
  const snapshot = {}
  try {
    for (const key of keys) {
      const raw = localStorage.getItem(PREFIX + key)
      if (raw !== null) snapshot[key] = JSON.parse(raw)
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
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
    fetch('/__local_userdata', {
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
      if (disk[key] !== undefined && localStorage.getItem(PREFIX + key) === null) {
        localStorage.setItem(PREFIX + key, JSON.stringify(disk[key]))
      } else if (disk[key] === undefined && localStorage.getItem(PREFIX + key) !== null) {
        scheduleDiskBackup(key)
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

export const isRecord = (v) => v && typeof v === 'object' && !Array.isArray(v)

export function time(seconds) {
  const n = Math.max(0, Math.floor(Number(seconds) || 0))
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
