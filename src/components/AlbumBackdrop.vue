<script setup>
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
      el.style.setProperty('--bass-shift', (energy * 9).toFixed(2) + '%')
    }, 120)
    cleanup(() => {
      clearInterval(timer)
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
    onCleanup(() => {
      current = false
    })
    const image = new Image()
    image.src = url
    try {
      await image.decode()
      if (current) shown.value = url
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
</template>
