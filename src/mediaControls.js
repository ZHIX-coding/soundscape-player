import { watch } from 'vue'

const SEEK_STEP = 5
const VOLUME_STEP = 0.05

function isEditableTarget(target) {
  return Boolean(
    target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])'),
  )
}

function isInteractiveActivationTarget(target) {
  return Boolean(target?.closest?.('button, a, summary, [role="button"]'))
}

function usesHorizontalArrows(target) {
  return Boolean(
    target?.closest?.('.cover-wall, .portrait-rail, .space-pan, .wall-viewport, .dock-track'),
  )
}

function usesVerticalArrows(target) {
  return Boolean(target?.closest?.('.cover-wall, .lyrics, .orbit-lyrics, .plain-lyrics'))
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
    ['play', () => player.play?.() ?? (!player.playing && player.toggle())],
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

export function installPlaybackShortcuts({ player, music, route, helpOpen }) {
  function onKeydown(event) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return
    if (isEditableTarget(event.target)) return

    if (event.key === '?') {
      const openDialog = document.querySelector('dialog[open]')
      if (!openDialog || helpOpen.value) {
        event.preventDefault()
        helpOpen.value = !helpOpen.value
      }
      return
    }

    if (document.querySelector('dialog[open]')) return

    if (event.code === 'Space' || event.key === ' ') {
      if (event.shiftKey || isInteractiveActivationTarget(event.target) || !player.song) return
      event.preventDefault()
      player.toggle()
      return
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (!player.song) return
      const direction = event.key === 'ArrowRight' ? 1 : -1
      if (event.shiftKey) {
        event.preventDefault()
        player.step(direction)
        return
      }
      if (usesHorizontalArrows(event.target)) return
      event.preventDefault()
      player.seekBy(direction * SEEK_STEP)
      return
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const onStage = route.path === '/player'
      if (!event.shiftKey && (!onStage || usesVerticalArrows(event.target))) return
      event.preventDefault()
      player.adjustVolume((event.key === 'ArrowUp' ? 1 : -1) * VOLUME_STEP)
      return
    }

    if (event.shiftKey) return
    const key = event.key.toLowerCase()

    if (key === 'm') {
      event.preventDefault()
      player.toggleMute()
    } else if (key === 'r') {
      event.preventDefault()
      player.cycleMode()
    } else if (key === 'l' && player.song) {
      event.preventDefault()
      music.favorite(player.id)
      music.notify(music.favorites.includes(player.id) ? '已收藏曲目' : '已取消收藏')
    }
  }

  window.addEventListener('keydown', onKeydown)
  return () => window.removeEventListener('keydown', onKeydown)
}
