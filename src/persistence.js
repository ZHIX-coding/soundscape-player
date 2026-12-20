const PREFIX = 'soundscape.v1.'
const SYNC_KEYS = [
  'collection',
  'listenCounts',
  'recentTracks',
  'followedArtists',
  'appearance',
  'activeCollection',
  'searchHistory',
  'player',
]

let syncTimer
let syncEnabled = false

function collectLocalSnapshot() {
  const snapshot = {}
  try {
    for (const key of SYNC_KEYS) {
      const raw = localStorage.getItem(PREFIX + key)
      if (raw !== null) snapshot[key] = JSON.parse(raw)
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  return snapshot
}

function scheduleDiskBackup() {
  if (!syncEnabled) return
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    const payload = collectLocalSnapshot()
    fetch('/__local_userdata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {})
  }, 200)
}

export async function syncUserData() {
  try {
    const response = await fetch('/__local_userdata')
    if (!response.ok) return
    const disk = await response.json()
    syncEnabled = true
    let restoredAny = false
    if (isRecord(disk)) {
      for (const key of SYNC_KEYS) {
        if (disk[key] !== undefined && localStorage.getItem(PREFIX + key) === null) {
          localStorage.setItem(PREFIX + key, JSON.stringify(disk[key]))
          restoredAny = true
        }
      }
    }
    const localSnapshot = collectLocalSnapshot()
    if (Object.keys(localSnapshot).length > 0 && !restoredAny) {
      scheduleDiskBackup()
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
    if (!key.startsWith('catalog.')) scheduleDiskBackup()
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
