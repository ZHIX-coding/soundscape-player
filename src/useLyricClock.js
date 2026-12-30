import { inject, onBeforeUnmount, provide, watch } from 'vue'
import { lyricTimelineKey, useLyricTimeline } from './useLyricTimeline'
import { useAppearance } from './stores/appearance'
import { usePlayer } from './stores/music'

export const lyricWordKey = Symbol('current lyric word')

export function useLyricClock(surface) {
  const player = usePlayer()
  const appearance = useAppearance()
  const timeline = inject(lyricTimelineKey, useLyricTimeline, true)
  const { lyrics, active, wordIndex, gap, upcoming, contextOnly } = timeline
  // Only the singing LyricWords needs to subscribe to syllable changes.
  provide(lyricWordKey, wordIndex)
  let paintFrame
  let disposed = false
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const motionAllowed = () => !appearance.reduceMotion && !systemMotion.matches

  // Resolve the active node once per cue. Frames only read media time and paint that node.
  function run(node, draw) {
    function tick() {
      if (disposed || !node.isConnected) return
      if (draw() && player.playing && !document.hidden) paintFrame = requestAnimationFrame(tick)
    }
    tick()
  }

  function paintWord() {
    cancelAnimationFrame(paintFrame)
    if (disposed || document.hidden) return
    const line = lyrics.value[active.value]
    const word = line?.words?.[wordIndex.value]
    if (!line || (line.words?.length && !word)) return
    const plane = surface.value?.classList.contains('art-surface')
      ? surface.value.querySelector('.art-line.now:not(.lyric-shot-leave-active)')
      : surface.value

    // Line-only LRC has no syllable boundaries. Move a soft highlight over the phrase.
    if (
      !line.words?.length &&
      (surface.value?.classList.contains('art-surface') ||
        ['cinema', 'split'].includes(appearance.lyrics))
    ) {
      if (surface.value?.closest('.scene-cut')) return
      const phrase = plane?.querySelector('.now .lyric-text')
      if (!phrase) return
      const end = line.end ?? lyrics.value[active.value + 1]?.start ?? player.duration
      const span = Math.max(0.25, Math.min(6, end - line.start))
      const perspective = plane.closest('.scene-perspective')
      const animate = motionAllowed()
      let last
      run(phrase, () => {
        const progress = animate
          ? Math.min(1, Math.max(0, (player.mediaTime() - line.start) / span))
          : 1
        const percent = perspective
          ? progress * 100 + Math.max(0, progress - 0.9) * 200
          : progress * 140 - 20
        const value = percent.toFixed(3)
        if (last !== value) phrase.style.setProperty('--phrase-progress', value + '%')
        last = value
        return progress < 1
      })
      return
    }
    if (!word) return
    const element = plane?.querySelector('.word-current')
    if (!element) return
    const end =
      word.end ??
      line.words[wordIndex.value + 1]?.start ??
      line.end ??
      lyrics.value[active.value + 1]?.start ??
      player.duration
    const duration = end - word.start
    const animate = duration > 0 && motionAllowed()
    const weight = Math.min(1, Math.max(0, (duration - 0.24) / 0.92))
    let lastInk, lastLift
    run(element, () => {
      const fraction = animate
        ? Math.min(1, Math.max(0, (player.mediaTime() - word.start) / duration))
        : 1
      const ink = (fraction * 100).toFixed(1)
      const lift = weight ? (weight * Math.sin(Math.PI * fraction) ** 1.35).toFixed(3) : '0'
      if (ink !== lastInk) element.style.setProperty('--ink', ink + '%')
      if (lift !== lastLift) element.style.setProperty('--lift', lift)
      lastInk = ink
      lastLift = lift
      return fraction < 1
    })
  }

  watch(
    [
      () => (player.playing ? null : player.position),
      () => appearance.lyrics,
      surface,
      () => player.playing,
      () => player.seekVersion,
      () => player.id,
      () => appearance.reduceMotion,
      lyrics,
      active,
      wordIndex,
      gap,
      upcoming,
      contextOnly,
    ],
    paintWord,
    { flush: 'post' },
  )
  systemMotion.addEventListener('change', paintWord)
  document.addEventListener('visibilitychange', paintWord)
  onBeforeUnmount(() => {
    systemMotion.removeEventListener('change', paintWord)
    document.removeEventListener('visibilitychange', paintWord)
    disposed = true
    cancelAnimationFrame(paintFrame)
  })
  return { ...timeline, paintWord, motionAllowed }
}
