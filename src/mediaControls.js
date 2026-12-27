import { watch } from 'vue'

const SEEK_STEP = 5
const VOLUME_STEP = 0.05

function isTextEntryTarget(target) {
  if (!target?.closest) return false
  if (target.closest('textarea, select, [contenteditable]:not([contenteditable="false"])'))
    return true
  return !!target.closest('input, [role=slider]')
}

export function installMediaSession(player) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return () => {}
  const session = navigator.mediaSession

  function syncPosition() {
    if (typeof session.setPositionState !== 'function') return
    const total = Number(player.duration)
    if (!player.song || !Number.isFinite(total) || total <= 0) return
    try {
      session.setPositionState({
        duration: total,
        playbackRate: 1,
        position: Math.min(total, Math.max(0, Number(player.mediaTime()) || 0)),
      })
    } catch {
      // Ignore transient duration/position mismatches while switching media sources.
    }
  }

  const stopSongWatch = watch(
    () => player.song,
    (track) => {
      if (!track || typeof MediaMetadata === 'undefined') {
        session.metadata = null
        session.playbackState = 'none'
        return
      }
      const coverUrl = track.cover ? new URL(track.cover, window.location.href).href : ''
      session.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || '声境 · Soundscape',
        artwork: coverUrl ? [{ src: coverUrl }] : [],
      })
      syncPosition()
    },
    { immediate: true },
  )

  const stopStateWatch = watch(
    [() => player.playing, () => player.seekVersion, () => player.duration],
    () => {
      session.playbackState = !player.song ? 'none' : player.playing ? 'playing' : 'paused'
      syncPosition()
    },
    { immediate: true },
  )

  const actions = [
    ['play', () => !player.playing && player.song && player.toggle()],
    ['pause', () => player.playing && player.toggle()],
    ['previoustrack', () => player.step(-1)],
    ['nexttrack', () => player.step(1)],
    ['seekbackward', (details) => player.seekBy(-(details?.seekOffset || SEEK_STEP))],
    ['seekforward', (details) => player.seekBy(details?.seekOffset || SEEK_STEP)],
    [
      'seekto',
      (details) => {
        if (Number.isFinite(details?.seekTime)) player.seek(details.seekTime)
      },
    ],
  ]

  for (const [action, handler] of actions) {
    try {
      session.setActionHandler(action, handler)
    } catch {
      // Some browsers only support a subset of MediaSession actions.
    }
  }

  return () => {
    stopSongWatch()
    stopStateWatch()
    for (const [action] of actions) {
      try {
        session.setActionHandler(action, null)
      } catch {
        // Ignore unsupported action cleanup.
      }
    }
  }
}

export function installPlaybackShortcuts({ player, music, helpOpen, targetWindow = window }) {
  let suppressSpaceKeyup = false
  const doc = targetWindow.document

  function intercept(event) {
    event.preventDefault()
    event.stopPropagation()
  }

  function onKeydown(event) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return
    if (isTextEntryTarget(event.target)) return
    if (event.repeat && !event.key.startsWith('Arrow')) return
    if (
      event.key === ' ' &&
      event.target.closest?.('button:focus-visible, summary, a:focus-visible')
    )
      return

    if (event.key === '?') {
      const openDialog = doc.querySelector('dialog[open]')
      if (!openDialog || helpOpen.value) {
        intercept(event)
        helpOpen.value = !helpOpen.value
      }
      return
    }

    if (doc.querySelector('dialog[open]')) return

    if (event.code === 'Space' || event.key === ' ') {
      if (event.shiftKey || !player.song) return
      suppressSpaceKeyup = true
      intercept(event)
      player.toggle()
      return
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (!player.song) return
      const direction = event.key === 'ArrowRight' ? 1 : -1
      intercept(event)
      if (event.shiftKey) player.step(direction)
      else player.seekBy(direction * SEEK_STEP)
      return
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      intercept(event)
      player.adjustVolume((event.key === 'ArrowUp' ? 1 : -1) * VOLUME_STEP)
      return
    }

    if (event.shiftKey) return
    const key = event.key.toLowerCase()

    if (key === 'm') {
      intercept(event)
      player.toggleMute()
    } else if (key === 'r') {
      intercept(event)
      player.cycleMode()
    } else if (key === 'l' && player.song) {
      intercept(event)
      music.favorite(player.id)
    }
  }

  function onKeyup(event) {
    if (!suppressSpaceKeyup) return
    if (event.code === 'Space' || event.key === ' ') {
      suppressSpaceKeyup = false
      intercept(event)
    }
  }

  targetWindow.addEventListener('keydown', onKeydown)
  targetWindow.addEventListener('keyup', onKeyup, true)
  return () => {
    targetWindow.removeEventListener('keydown', onKeydown)
    targetWindow.removeEventListener('keyup', onKeyup, true)
  }
}
