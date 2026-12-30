<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { usePlayer } from '../stores/music'
const props = defineProps({ palette: { type: Array, required: true }, reduced: Boolean })
const player = usePlayer()
const canvas = ref(null)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let ctx,
  observer,
  frame,
  reader,
  ink,
  width,
  height,
  last = 0,
  bass = 0,
  mid = 0,
  treble = 0
function resize() {
  const el = canvas.value
  width = el.clientWidth
  height = el.clientHeight
  const ratio = Math.min(devicePixelRatio, 2, 1920 / Math.max(1, width))
  const pixelWidth = Math.round(width * ratio)
  const pixelHeight = Math.round(height * ratio)
  if (el.width !== pixelWidth) el.width = pixelWidth
  if (el.height !== pixelHeight) el.height = pixelHeight
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  updateInk()
}
function updateInk() {
  if (!ctx || !width) return
  ink = ctx.createLinearGradient(0, 0, width, 0)
  ink.addColorStop(0, props.palette[0])
  ink.addColorStop(0.34, '#f9ede1')
  ink.addColorStop(0.62, props.palette[2])
  ink.addColorStop(0.87, '#c6eef9')
  ink.addColorStop(1, props.palette[1])
  refresh()
}
// Each contour shares an envelope. Low frequencies move the crest, upper bands ripple its edge.
function draw(t) {
  ctx.clearRect(0, 0, width, height)
  ctx.strokeStyle = ink
  const samples = Math.max(64, Math.ceil(width / 9))
  const lowGain = 0.11 + 0.105 * bass
  const midGain = 0.04 + mid * 0.08
  for (let layer = 0; layer < 24; layer++) {
    const v = layer / 23
    ctx.beginPath()
    ctx.lineWidth = layer === 0 ? 2.1 : 1.12
    ctx.globalAlpha = (1 - v * 0.76) * (0.82 + treble * 0.5)
    for (let i = 0; i <= samples; i++) {
      const u = i / samples
      const phase = u * 6.28 + t * 0.48
      const wave =
        Math.sin(phase + v * 2.4) * lowGain +
        Math.sin(u * 12 - t * 0.31 + v) * midGain
      const detail = Math.cos(phase * 4.6 + v * 2 - t) * treble * 0.06
      ctx.lineTo(u * width, height * (0.61 + wave + detail + v * 0.19))
    }
    ctx.stroke()
  }
}
function tick(now) {
  if (now - last >= 32) {
    const signal = reader?.read()
    bass += ((signal?.bass || 0) - bass) * 0.18
    mid += ((signal?.mid || 0) - mid) * 0.23
    treble += ((signal?.treble || 0) - treble) * 0.29
    draw(player.mediaTime())
    last = now
  }
  frame = requestAnimationFrame(tick)
}
function refresh() {
  cancelAnimationFrame(frame)
  if (!ctx || !width || !height || document.hidden) return
  const still = props.reduced || motion.matches
  draw(still ? 0 : player.mediaTime())
  if (!still && player.playing) frame = requestAnimationFrame(tick)
}
function connect() {
  reader?.dispose()
  reader = null
  if (player.playing && !document.hidden && !props.reduced && !motion.matches)
    reader = player.openSpectrum()
  if (motion.matches || props.reduced) bass = mid = treble = 0
  refresh()
}
watch([() => player.playing, () => player.id, () => props.reduced], connect)
watch(() => props.palette, updateInk)
watch(() => player.seekVersion, refresh)
onMounted(() => {
  ctx = canvas.value.getContext('2d')
  if (!ctx) return
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value)
  motion.addEventListener('change', connect)
  document.addEventListener('visibilitychange', connect)
  connect()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(frame)
  reader?.dispose()
  motion.removeEventListener('change', connect)
  document.removeEventListener('visibilitychange', connect)
})
</script>
<template><canvas ref="canvas" class="stage-field" aria-hidden="true" /></template>
