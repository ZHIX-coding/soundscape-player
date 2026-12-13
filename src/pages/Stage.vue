<script setup>
import { computed, ref, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronLeft, Music2 } from 'lucide-vue-next'
import StageAudioBackdrop from '../components/StageAudioBackdrop.vue'
import { coverPalette, fallbackPalette } from '../soundfield'
import LyricsPanel from '../components/LyricsPanel.vue'
import { vHorizontalSwipe } from '../horizontalSwipe'
import { useAppearance } from '../stores/appearance'
import { browseOrigin, queueFromPlayer } from '../browseOrigin'
import { usePlayer } from '../stores/music'

const p = usePlayer()
const route = useRoute()
const backTo = computed(() =>
  route.query.from === '/queue' ? queueFromPlayer(route.query) : browseOrigin(route.query.from),
)
const appearance = useAppearance()

const canSwipe = () => p.queue.length > 1
const cover = ref(null)
const palette = ref(fallbackPalette)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const systemReduced = ref(motion.matches)
const reduced = computed(() => appearance.reduceMotion || systemReduced.value)
const syncMotion = () => (systemReduced.value = motion.matches)
motion.addEventListener('change', syncMotion)
onUnmounted(() => motion.removeEventListener('change', syncMotion))

function tilt(event) {
  if (
    reduced.value ||
    event.pointerType !== 'mouse' ||
    !matchMedia('(hover:hover) and (pointer:fine)').matches
  )
    return
  const rect = event.currentTarget.getBoundingClientRect()
  const x = (event.clientX - rect.left) / rect.width - 0.5
  const y = (event.clientY - rect.top) / rect.height - 0.5
  cover.value.style.setProperty('--tilt', 'rotateX(' + -7 * y + 'deg) rotateY(' + 7 * x + 'deg)')
  cover.value.style.setProperty('--shine', 50 + x * 70 + '%')
}
function resetTilt() {
  cover.value.style.removeProperty('--tilt')
  cover.value.style.removeProperty('--shine')
}
</script>

<template>
  <section
    v-if="p.song"
    class="now-playing daylight"
    aria-label="正在播放"
    :class="{ 'reduce-motion': reduced }"
    :style="{ '--cover-color': palette[0] }"
  >
    <StageAudioBackdrop :palette="palette" :cover="cover" :reduced="reduced" />
    <RouterLink class="stage-back" :to="backTo" aria-label="返回">
      <ChevronLeft aria-hidden="true" />
      返回
    </RouterLink>
    <div v-horizontal-swipe="{ step: p.step, enabled: canSwipe }" class="now-content">
      <div class="now-album">
        <div
          class="cover-zone"
          @pointermove="tilt"
          @pointerleave="resetTilt"
          @pointercancel="resetTilt"
        >
          <div ref="cover" class="stage-cover">
            <img
              :src="p.song.cover"
              alt=""
              draggable="false"
              @load="palette = coverPalette($event.target)"
              @error="palette = fallbackPalette"
            />
          </div>
        </div>
        <div class="now-meta">
          <h1>{{ p.song.title }}</h1>
          <p>{{ p.song.artist }}</p>
        </div>
      </div>
      <LyricsPanel v-if="p.song.lyrics.length" :key="p.id" daylight />
      <div
        v-else-if="p.song.plainLyrics"
        class="plain-lyrics"
        tabindex="0"
        role="region"
        aria-label="歌词"
      >
        {{ p.song.plainLyrics }}
      </div>
      <p v-else class="no-lyrics">{{ p.song.vocal ? '暂无歌词' : '纯音乐' }}</p>
    </div>
  </section>
  <section v-else class="library-empty">
    <Music2 aria-hidden="true" />
    <h1>暂无播放</h1>
    <RouterLink class="solid" to="/library">发现</RouterLink>
  </section>
</template>
