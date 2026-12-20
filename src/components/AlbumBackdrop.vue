<script setup>
import { createFlow } from '../albumFlow'
import { ref, watch, onUnmounted } from 'vue'

import { usePlayer } from '../stores/music'
import { useAppearance } from '../stores/appearance'
const player = usePlayer()
const appearance = useAppearance()
const preference = matchMedia('(prefers-reduced-motion: reduce)')
const enabled = ref(false)
function refresh() {
  enabled.value = !preference.matches && !document.hidden
}
refresh()
preference.addEventListener('change', refresh)
document.addEventListener('visibilitychange', refresh)
onUnmounted(() => {
  preference.removeEventListener('change', refresh)
  document.removeEventListener('visibilitychange', refresh)
})
const frame = ref(null)
const canvas = ref(null)
const ready = ref(false)
let flow,
  bass = 0,
  elapsed = 0,
  drive = 0
onUnmounted(() => flow?.dispose())
watch(
  [ready, enabled, () => player.playing, () => appearance.reduceMotion],
  ([loaded, allowed, playing, reduced], _, cleanup) => {
    if (!loaded || !allowed || !playing || reduced) return
    let last = performance.now(),
      id
    function tick(now) {
      if (now - last >= 33) {
        drive += (bass - drive) * 0.13
        elapsed += (Math.min(now - last, 80) / 1000) * (1 + drive * 0.45)
        last = now
        flow.draw(elapsed, drive)
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    cleanup(() => cancelAnimationFrame(id))
  },
)
function paint(image) {
  if (!canvas.value) return
  flow ??= createFlow(canvas.value)
  ready.value = !!flow?.upload(image)
  if (ready.value) flow.draw(elapsed, bass)
}
function restore() {
  flow?.dispose()
  flow = null
  const img = frame.value?.querySelector('img')
  if (img?.naturalWidth) paint(img)
}
watch(
  [frame, () => player.id, () => player.playing, () => appearance.reduceMotion, enabled],
  ([el, , playing, reduced, allowed], _, cleanup) => {
    if (!el || !playing || reduced || !allowed) return
    const reader = player.openSpectrum()
    if (!reader) return
    let energy = 0
    const timer = setInterval(() => {
      const sample = reader.read()
      if (!sample) return
      energy += 0.22 * (sample.bass - energy)
      bass = energy
      el.style.setProperty('--bass-shift', (energy * 9).toFixed(2) + '%')
    }, 120)
    cleanup(() => {
      clearInterval(timer)
      bass = drive = 0
      reader.dispose()
      el.style.removeProperty('--bass-shift')
    })
  },
  { flush: 'post' },
)
const props = defineProps({ cover: { type: String, required: true } })
const emit = defineEmits(['cover-load'])
const shown = ref('')

// Keep the previous frame until the new artwork is decoded, even during rapid skips.
watch(
  () => props.cover,
  async (url, previous, onCleanup) => {
    let current = true
    let timer
    ready.value = false
    onCleanup(() => {
      clearTimeout(timer)
      current = false
    })
    const image = new Image()
    image.src = url
    try {
      await image.decode()
      if (current) {
        shown.value = url
        timer = setTimeout(() => paint(image), flow ? 300 : 560)
      }
    } catch {
      if (current) shown.value = ''
    }
  },
  { immediate: true },
)
</script>

<template>
  <Transition name="album-crossfade">
    <div :key="shown" ref="frame" class="now-wash album-frame">
      <div v-if="shown" class="album-atmosphere">
        <img :src="shown" alt="" @load="emit('cover-load', $event)" />
      </div>
    </div>
  </Transition>
  <canvas
    ref="canvas"
    width="480"
    height="320"
    class="album-flow"
    :class="{ ready }"
    @webglcontextlost.prevent="ready = false"
    @webglcontextrestored="restore"
  />
</template>
