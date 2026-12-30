import { onBeforeUnmount, watch } from 'vue'
import { usePlayer } from './stores/music'

// Paint only the meter, without rerendering the cover or lyric tree each frame.
export function usePassageProgress(target, start, end) {
  const player = usePlayer()
  let frame
  function refresh() {
    cancelAnimationFrame(frame)
    const el = target.value
    const from = start()
    const span = end() - from
    if (!el || document.hidden || !Number.isFinite(span) || span <= 0) return
    const circle = el.localName === 'circle'
    const running = player.playing
    function paint() {
      const progress = Math.min(1, Math.max(0, (player.mediaTime() - from) / span))
      if (circle) el.style.strokeDashoffset = String(1 - progress)
      else el.style.transform = 'scaleX(' + progress + ')'
      if (running && progress < 1) frame = requestAnimationFrame(paint)
    }
    paint()
  }
  watch([target, start, end, () => player.playing, () => player.seekVersion,
    () => player.playing ? null : player.position], refresh, { flush: 'post' })
  document.addEventListener('visibilitychange', refresh)
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', refresh)
    cancelAnimationFrame(frame)
  })
}
