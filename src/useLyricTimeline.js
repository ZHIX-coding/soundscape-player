import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { displayCues } from './data/lrc'
import { useAppearance } from './stores/appearance'
import { usePlayer } from './stores/music'

export const lyricTimelineKey = Symbol('lyric timeline')

// A paused seek can settle just below its target. Never advance a running clock.
const clockTolerance = 0.001
const leadIn = 1

// Timestamps are sorted. Use the final matching cue even for coincident starts.
export function indexAt(items, time) {
  let lo = 0,
    hi = items.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (items[mid].start <= time) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}

export function useTimedLyrics() {
  const player = usePlayer()
  const appearance = useAppearance()
  // Shift the entire timeline together so seeking, browsing and word paint agree.
  return computed(() => {
    const source = displayCues(player.song?.lyrics ?? [])
    const offset = (appearance.lyricOffset + (appearance.trackOffsets[player.id] ?? 0)) / 1000
    if (!offset) return source
    const shift = ({ start, end, ...rest }) => ({
      ...rest,
      start: Math.max(0, start + offset),
      end: end == null ? undefined : Math.max(0, end + offset),
    })
    return source.map((line) => ({ ...shift(line), words: line.words?.map(shift) }))
  })
}

export function useLyricTimeline() {
  const player = usePlayer()
  const lyrics = useTimedLyrics()
  const firstVoice = computed(() => lyrics.value[0]?.start)
  const releaseTimes = computed(() =>
    lyrics.value.map((line) => line.end ?? line.words?.at(-1)?.end),
  )
  const gaps = computed(() => {
    const windows = []
    for (let i = 0; i < lyrics.value.length; i++) {
      const line = lyrics.value[i]
      const next = lyrics.value[i + 1]?.start ?? Infinity
      if (!Number.isFinite(next) && releaseTimes.value[i] == null) continue
      const release =
        releaseTimes.value[i] ?? Math.max(line.start + 6, (line.words?.at(-1)?.start ?? 0) + 2)
      if (Math.min(next, player.duration || Infinity) - release >= 8 && next - line.start > 10)
        windows.push({ start: release + 0.8, end: next - leadIn, nextIndex: i + 1 })
    }
    return windows
  })

  const active = ref(-1)
  const wordIndex = ref(-1)
  const gap = ref(null)
  const upcoming = ref(null)
  const contextOnly = ref(false)
  let frame,
    nextBoundary = Infinity,
    lastTime = -1
  function sync() {
    cancelAnimationFrame(frame)
    lastTime = -1
    follow()
  }
  function follow() {
    const time = player.mediaTime() + (player.playing ? 0 : clockTolerance)
    if (time < lastTime || lastTime < 0 || time >= nextBoundary) update(time)
    lastTime = time
    if (player.playing && !document.hidden && Number.isFinite(nextBoundary))
      frame = requestAnimationFrame(follow)
  }
  function update(time) {
    const timeline = lyrics.value
    const index = indexAt(timeline, time)
    const release = releaseTimes.value[index]
    const words = timeline[index]?.words ?? []
    const nextLine = timeline[index + 1]?.start ?? Infinity
    const nextGap = gaps.value.find((window) => window.nextIndex === index + 1)
    const previewAt = index === -1 ? Math.max(0, nextLine - leadIn) : nextGap?.end
    active.value = index
    wordIndex.value = indexAt(words, time)
    gap.value = nextGap && time >= nextGap.start && time < nextGap.end ? nextGap : null
    upcoming.value =
      previewAt !== undefined && time >= previewAt && time < nextLine ? index + 1 : null
    contextOnly.value = release !== undefined && time >= release

    nextBoundary = Math.min(
      ...[words[wordIndex.value + 1]?.start, nextLine, nextGap?.start, previewAt, release].filter(
        (boundary) => boundary > time,
      ),
    )
  }
  watch(
    [
      lyrics,
      () => (player.playing ? null : player.position),
      () => player.playing,
      () => player.seekVersion,
      () => player.id,
    ],
    sync,
    { immediate: true },
  )
  document.addEventListener('visibilitychange', sync)
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', sync)
  })
  return { lyrics, firstVoice, gaps, active, wordIndex, gap, upcoming, contextOnly }
}
