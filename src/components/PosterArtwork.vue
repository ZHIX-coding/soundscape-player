<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { glassRenderer } from '../glass'
import { usePlayer } from '../stores/music'
const props = defineProps({ cover: { type: String, required: true }, reduceMotion: Boolean })
const emit = defineEmits(['cover-load'])
const player = usePlayer()
const root = ref(null),
  artwork = ref(null),
  canvas = ref(null),
  fallback = ref(null)
const ready = ref(false),
  accelerated = ref(false)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let renderer,
  observer,
  frame,
  fallbackImage,
  previous = 0
function refresh() {
  cancelAnimationFrame(frame)
  if (!root.value || !artwork.value?.naturalWidth || document.hidden) return
  const { clientWidth: w, clientHeight: h } = root.value
  if (!w || !h) return
  accelerated.value = !!renderer
  renderer?.resize(w, h)
  if (
    !renderer &&
    (fallbackImage !== artwork.value.currentSrc ||
      fallback.value.width !== w ||
      fallback.value.height !== h)
  )
    drawFallback(w, h)
  tick(performance.now(), true)
  ready.value = true
}
function tick(now, force = false) {
  const still = props.reduceMotion || motion.matches
  if (force || now - previous >= 32) {
    renderer?.draw(still ? 0 : player.mediaTime())
    previous = now
  }
  if (renderer && player.playing && !still && !document.hidden) frame = requestAnimationFrame(tick)
}
function loaded(event) {
  fallbackImage = undefined
  emit('cover-load', event)
  renderer?.dispose()
  renderer = glassRenderer(canvas.value, artwork.value)
  refresh()
}
// Cross-origin images can still be drawn in 2D without reading their pixels.
function drawFallback(w, h) {
  const img = artwork.value,
    dest = fallback.value
  dest.width = w
  dest.height = h
  const ctx = dest.getContext('2d')
  if (!ctx) return
  fallbackImage = img.currentSrc
  const scale = 1.18 * Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const bands = Math.max(22, Math.min(62, Math.round(37 * Math.sqrt(w / h))))
  const ridge = w / bands
  const shine = ctx.createLinearGradient(0, 0, ridge, 0)
  shine.addColorStop(0, '#04071528')
  shine.addColorStop(0.17, '#ffffff1f')
  shine.addColorStop(0.64, '#ffffff00')
  shine.addColorStop(1, '#13142117')
  for (let i = 0; i < bands; i++) {
    ctx.save()
    ctx.translate(i * ridge, 0)
    const depth = 0.15 + 0.85 * Math.abs((2 * i + 1) / bands - 1)
    for (let j = 0; j < 6; j++) {
      const x = (j * ridge) / 6
      const sx =
        img.naturalWidth / 2 +
        (i * ridge + x - w / 2 + Math.sin(j * 0.6) * ridge * 0.65 * depth) / scale
      const sy =
        img.naturalHeight / 2 +
        (-h / 2 + h * depth * (0.038 * Math.sin(i * 0.55) + 0.016 * Math.cos(i * 1.7 + j * 0.42))) /
          scale
      ctx.drawImage(img, sx, sy, ridge / 5 / scale, h / scale, x, 0, ridge / 6 + 1, h)
    }
    ctx.globalAlpha = depth
    ctx.fillStyle = shine
    ctx.fillRect(0, 0, ridge, h)
    ctx.restore()
  }
}
function lost(e) {
  e.preventDefault()
  renderer = null
  refresh()
}
function restored() {
  renderer?.dispose()
  if (!canvas.value || !artwork.value?.naturalWidth) return
  renderer = glassRenderer(canvas.value, artwork.value)
  refresh()
}
watch([() => props.reduceMotion, () => player.playing, () => player.seekVersion], refresh)
onMounted(() => {
  observer = new ResizeObserver(refresh)
  observer.observe(root.value)
  motion.addEventListener('change', refresh)
  document.addEventListener('visibilitychange', refresh)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
  renderer?.dispose()
  motion.removeEventListener('change', refresh)
  document.removeEventListener('visibilitychange', refresh)
})
</script>
<template>
  <div ref="root" class="orbit-art" aria-hidden="true">
    <img ref="artwork" :src="cover" alt="" @load="loaded" />
    <canvas ref="fallback" :class="{ refracted: ready && !accelerated }" />
    <canvas
      ref="canvas"
      :class="{ refracted: ready && accelerated }"
      @webglcontextlost="lost"
      @webglcontextrestored="restored"
    />
  </div>
</template>
