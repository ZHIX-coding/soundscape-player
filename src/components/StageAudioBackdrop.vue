<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { usePlayer } from '../stores/music'

const props = defineProps({
  palette: { type: Array, required: true },
  cover: { type: Object, default: null },
  reduced: Boolean,
})
const player = usePlayer()
const canvas = ref(null)
const bars = Array.from({ length: 42 }, () => ({ height: 0, velocity: 0 }))
let ctx, observer, frame, spectrum, width, height
let previous = 0,
  average = 0,
  lastBass = 0,
  lastBeat = 0
let rings = []

function schedule() {
  if (!frame && ctx) frame = requestAnimationFrame(draw)
}
function resize() {
  const el = canvas.value
  width = el.clientWidth
  height = el.clientHeight
  const scale = Math.max(width <= 720 ? 2 : 1, window.devicePixelRatio || 1)
  rings = []
  el.width = Math.round(width * scale)
  el.height = Math.round(height * scale)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  schedule()
}

function draw(now) {
  frame = null
  const dt = Math.min(0.04, (now - previous) / 1000)
  previous = now
  const data = spectrum?.read()
  const bass = data?.bass ?? 0
  const threshold = Math.max(0.46, average + 0.065)
  if (average && lastBass <= threshold && bass > threshold && now - lastBeat > 580 && props.cover) {
    const rect = props.cover.getBoundingClientRect()
    rings.push({
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      radius: rect.width / 2,
      start: now,
    })
    lastBeat = now
  }
  lastBass = bass
  average = average ? average + (bass - average) * (1 - Math.exp(-dt * 3)) : bass
  ctx.clearRect(0, 0, width, height)
  ctx.strokeStyle = props.palette[0]
  ctx.lineWidth = 1.25
  rings = rings.filter((r) => now - r.start < 2100)
  for (const ring of rings) {
    const t = (now - ring.start) / 2100
    ctx.globalAlpha = 0.46 * (1 - t) ** 1.8
    ctx.beginPath()
    ctx.arc(ring.x, ring.y, ring.radius * (0.95 + 1.9 * t), 0, Math.PI * 2)
    ctx.stroke()
  }

  const mobile = width <= 767
  const step = Math.max(0, Math.min(14, (width * 0.92) / (bars.length * 2)))
  const size = Math.min(3.5, step * 0.32)
  const center = width / 2
  const span = step * bars.length
  const gradient = ctx.createLinearGradient(center - span, 0, center + span, 0)
  gradient.addColorStop(0, props.palette[1])
  gradient.addColorStop(0.5, props.palette[0])
  gradient.addColorStop(1, props.palette[2])
  ctx.fillStyle = gradient
  const y = mobile ? height * 0.62 : height * 0.56
  let moving = false
  bars.forEach((bar, i) => {
    const x = (i + 0.5) * step
    const envelope = Math.cos(((i / bars.length) * Math.PI) / 2) ** 1.05
    const index = Math.round(2 + i + 320 * (i / bars.length) ** 2.4)
    const level = data ? data.bins[index] / 255 : 0
    const target = level ** 1.45 * envelope * Math.min(height * 0.44, mobile ? 140 : 340)
    const speed = target > bar.height ? 34 : 9
    const delta = bar.height - target
    const impulse = bar.velocity + speed * delta
    const decay = Math.exp(-speed * dt)
    bar.height = Math.max(0, target + (delta + impulse * dt) * decay)
    bar.velocity = (bar.velocity - speed * impulse * dt) * decay
    if (bar.height > 0.1) moving = true
    const h = size + bar.height
    ctx.globalAlpha = 0.28 + 0.3 * level
    ctx.beginPath()
    for (const sign of [-1, 1]) {
      ctx.roundRect(center + sign * x - size / 2, y - h / 2, size, h, size / 2)
    }
    ctx.fill()
  })
  if (spectrum || moving || rings.length) schedule()
}

watch(
  [() => player.id, () => player.playing, () => props.reduced],
  (_, old, cleanup) => {
    spectrum = null
    rings = []
    average = 0
    if (props.reduced) bars.forEach((bar) => (bar.height = bar.velocity = 0))
    else if (player.playing) {
      spectrum = player.openSpectrum()
      cleanup(() => spectrum?.dispose())
    }
    schedule()
  },
  { immediate: true, flush: 'post' },
)
watch(() => props.palette, schedule)
onMounted(() => {
  ctx = canvas.value.getContext('2d')
  if (!ctx?.roundRect) {
    ctx = null
    return
  }
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value)
  resize()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" class="stage-field" />
</template>
