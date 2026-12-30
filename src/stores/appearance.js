import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { read, save } from '../persistence'

export const lyricLayouts = [
  { id: 'perspective', label: '透视' },
  { id: 'print', label: '排印' },
  { id: 'cut', label: '分镜' },

  { id: 'cinema', label: '沉浸' },
  { id: 'split', label: '双栏' },
  { id: 'single', label: '单句' },
  { id: 'poster', label: '环绕' },
  { id: 'depth', label: '景深' },
  { id: 'static', label: '静态' },
]

export const backgroundStyles = [
  { id: 'album', label: '柔焦' },
  { id: 'spectrum', label: '声波' },
  { id: 'color', label: '取色' },
  { id: 'cover', label: '封面' },
  { id: 'refraction', label: '折射' },
]

export const useAppearance = defineStore('appearance', () => {
  const stored = read('appearance', {})
  // Migrate the former fullscreen preferences once, then persist a single pair.
  const savedLayout =
    stored?.screenLyrics ?? (stored?.lyrics === 'list' ? 'static' : stored?.lyrics)
  const savedBackground =
    stored?.screenBackground ?? (stored?.background === '封面' ? 'cover' : stored?.background)
  const lyrics = ref(
    lyricLayouts.some((item) => item.id === savedLayout) ? savedLayout : 'perspective',
  )
  const background = ref(
    backgroundStyles.some((item) => item.id === savedBackground) ? savedBackground : 'refraction',
  )
  const glow = ref(Number.isFinite(stored?.glow) ? Math.max(0, Math.min(100, stored.glow)) : 42)
  const lyricOffset = ref(
    Number.isFinite(stored?.lyricOffset) ? Math.max(-3000, Math.min(3000, stored.lyricOffset)) : 0,
  )
  const trackOffsets = ref(
    Object.fromEntries(
      Object.entries(stored?.trackOffsets ?? {}).filter(
        ([, ms]) => Number.isFinite(ms) && Math.abs(ms) <= 3000 && ms !== 0,
      ),
    ),
  )
  function adjustTrack(id, ms) {
    if (!id || !Number.isFinite(ms)) return
    const next = { ...trackOffsets.value }
    if (ms) next[id] = Math.max(-3000, Math.min(3000, ms))
    else delete next[id]
    trackOffsets.value = next
  }
  const reduceMotion = ref(stored?.reduceMotion === true)

  watch(
    [lyrics, background, reduceMotion, glow, lyricOffset, trackOffsets],
    () => {
      save('appearance', {
        version: 3,
        lyrics: lyrics.value,
        background: background.value,
        glow: glow.value,
        lyricOffset: lyricOffset.value,
        trackOffsets: trackOffsets.value,
        reduceMotion: reduceMotion.value,
      })
    },
    { immediate: true },
  )
  return { lyrics, background, reduceMotion, glow, lyricOffset, trackOffsets, adjustTrack }
})
