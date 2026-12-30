<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useAppearance } from '../stores/appearance'
import { usePlayer } from '../stores/music'
const surface = ref(null)
const player = usePlayer()
const prefs = useAppearance()
const media = matchMedia('(prefers-reduced-motion: reduce)')
let frame,
  observer,
  ctx,
  w,
  h,
  last = 0
function resize() {
  const el = surface.value
  w = el.clientWidth
  h = el.clientHeight
  const dpr = Math.min(1.5, devicePixelRatio, 1800 / w)
  el.width = w * dpr
  el.height = h * dpr
  ctx = el.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  refresh()
}
// Sample a folded ribbon in perspective. More distant rows converge into fine pinpoints.
function ribbon(t, flip) {
  ctx.save()
  if (flip) {
    ctx.translate(w, h)
    ctx.rotate(Math.PI)
  }
  const steps = w < 650 ? 48 : 84
  const rows = w < 650 ? 8 : 11
  const phase = t * 0.52 + (flip ? 1.9 : 0)
  const horizon = 0.18 + 0.024 * Math.sin(phase)
  const size = Math.min(w, h)
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const a = u * 7.8 + phase
    const z = 1.68 - u * 1.14 + 0.12 * Math.sin(a)
    const scale = 1 / z
    const x = w * (0.24 + 0.56 * u + 0.26 * u * u + 0.025 * Math.sin(a * 0.8))
    const y =
      h * (0.77 + horizon * u + 0.07 * Math.sin(a * 0.72) + 0.08 * Math.cos(a * 0.39 + phase * 0.7))
    const twist = Math.sin(a * 0.78 + 0.4)
    const slope = 0.17 + 0.09 * Math.cos(a)
    const bend = Math.sin(a * 1.3)
    const opacity = Math.min(1, u * 5) * (0.68 + 0.23 * Math.cos(phase + u * 11))
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1) - 0.5
      const ox = x + size * scale * v * (0.08 * twist + 0.025)
      const oy = y + size * scale * v * slope + size * 0.09 * v * v * bend
      if (ox < 0 || ox > w || oy > h || oy < h * 0.54) continue
      const shine = Math.max(0, Math.cos(u * 12 - phase * 2 + v * 2)) ** 6
      const r = Math.max(0.38, size * 0.0016 * scale * (1 + shine * 0.6) * (1 + v * 0.4))
      ctx.globalAlpha = opacity * (0.63 - v * 0.54 + shine * 0.28)
      ctx.fillStyle = shine > 0.55 ? '#fffdf8' : '#ddd7ce'
      ctx.beginPath()
      ctx.arc(ox, oy, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}
function paint(now, force = false) {
  if (!ctx || !w || !h || document.hidden) return
  const still = media.matches || prefs.reduceMotion
  if (force || now - last >= 32) {
    const t = still ? 0 : player.mediaTime()
    ctx.clearRect(0, 0, w, h)
    ribbon(t, false)
    ribbon(t, true)
    last = now
  }
  if (!still && player.playing) frame = requestAnimationFrame(paint)
}
function refresh() {
  cancelAnimationFrame(frame)
  paint(performance.now(), true)
}
watch([() => player.playing, () => player.seekVersion, () => prefs.reduceMotion], refresh)
onMounted(() => {
  observer = new ResizeObserver(resize)
  observer.observe(surface.value)
  document.addEventListener('visibilitychange', refresh)
  media.addEventListener('change', refresh)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(frame)
  document.removeEventListener('visibilitychange', refresh)
  media.removeEventListener('change', refresh)
})
</script>
<template><canvas ref="surface" class="point-veil" aria-hidden="true" /></template>
