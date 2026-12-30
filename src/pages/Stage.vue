<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ChevronLeft,
  MoreHorizontal,
  SlidersHorizontal,
  Maximize2,
  Minimize2,
  Music2,
} from 'lucide-vue-next'
import FavoriteButton from '../components/FavoriteButton.vue'
import TrackActions from '../components/TrackActions.vue'
import PlaybackBackdrop from '../components/PlaybackBackdrop.vue'
import CinemaStage from '../components/CinemaStage.vue'
import LyricsPanel from '../components/LyricsPanel.vue'
import StageSettings from '../components/StageSettings.vue'
import { vHorizontalSwipe } from '../horizontalSwipe'
import { useAppearance } from '../stores/appearance'
import { browseOrigin, queueFromPlayer } from '../browseOrigin'
import { usePlayer } from '../stores/music'

const p = usePlayer()
const accent = ref('#d5af89')
const route = useRoute()
const router = useRouter()
const backTo = computed(() =>
  route.query.from === '/queue' ? queueFromPlayer(route.query) : browseOrigin(route.query.from),
)
const appearance = useAppearance()
const actionSong = ref(null)
const settingsOpen = ref(false)
const lyricPanel = ref(null)
const immersive = ref(false)
const layout = computed(() => appearance.lyrics)
const backdrop = computed(() => appearance.background)
const artMode = computed(() => ['perspective', 'print', 'cut'].includes(layout.value))
const cinematic = computed(() => artMode.value || layout.value === 'cinema')
// Keep the previous sleeve visible during decode. Discard stale results on rapid skips.
const sleeve = ref('')
watch(
  () => p.song?.cover,
  async (url, previous, cleanup) => {
    if (!previous || !url || !sleeve.value) {
      sleeve.value = url
      return
    }
    let current = true
    cleanup(() => {
      current = false
    })
    const image = new Image()
    image.src = url
    try {
      await image.decode()
      if (current) sleeve.value = url
    } catch {
      if (current) sleeve.value = ''
    }
  },
  { immediate: true },
)
const quiet = ref(false)
const canSwipe = () => p.queue.length > 1
let hideTimer
let nativeScreen = false
let lyricTouch
const wakeEvents = ['pointermove', 'pointerdown', 'keydown', 'focusin', 'focusout', 'close']

function canBrowseFrom(target) {
  if (!p.song?.lyrics.length || settingsOpen.value || !lyricPanel.value) return false
  const control = target.closest(
    'button, a, input, select, textarea, .now-header, .cinema-chapters, [role="dialog"]',
  )
  return !control || !!control.closest('.lyrics, .orbit-lyrics')
}

function browseOnWheel(event) {
  if (
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
    !canBrowseFrom(event.target)
  )
    return
  if (lyricPanel.value.browsing && event.target.closest('.lyrics')) return
  event.preventDefault()
  lyricPanel.value.scrollLyrics(event.deltaY, event.deltaMode)
}

function startLyricTouch(event) {
  endLyricTouch()
  if (event.touches.length !== 1 || !canBrowseFrom(event.target)) return
  if (lyricPanel.value.browsing && event.target.closest('.lyrics')) return
  const touch = event.touches[0]
  const controller = new AbortController()
  const options = { signal: controller.signal, passive: false }
  lyricTouch = {
    controller,
    id: touch.identifier,
    x: touch.clientX,
    y: touch.clientY,
    moving: false,
    panel: lyricPanel.value,
  }
  // The original touch target can detach when the art view becomes a scrolling list.
  event.target.addEventListener('touchmove', moveLyricTouch, options)
  event.target.addEventListener('touchend', endLyricTouch, options)
  event.target.addEventListener('touchcancel', endLyricTouch, options)
}

function moveLyricTouch(event) {
  const drag = lyricTouch
  const touch = event.touches[0]
  if (
    !drag ||
    event.touches.length !== 1 ||
    touch.identifier !== drag.id ||
    drag.panel !== lyricPanel.value
  )
    return endLyricTouch()
  const dx = Math.abs(touch.clientX - drag.x)
  const dy = drag.y - touch.clientY
  if (!drag.moving) {
    if (dx < 8 && Math.abs(dy) < 8) return
    if (Math.abs(dy) < dx) return endLyricTouch()
    drag.moving = true
  }
  if (event.cancelable) event.preventDefault()
  drag.panel.scrollLyrics(dy)
  drag.y = touch.clientY
}

function endLyricTouch() {
  lyricTouch?.controller.abort()
  lyricTouch = null
}

function wakeControls() {
  clearTimeout(hideTimer)
  quiet.value = false
  if (
    !immersive.value ||
    !p.playing ||
    settingsOpen.value ||
    (!cinematic.value && !matchMedia('(hover: hover) and (pointer: fine)').matches)
  )
    return
  hideTimer = setTimeout(
    () => {
      quiet.value =
        !lyricPanel.value?.browsing &&
        !document.querySelector(
          'dialog[open], .now-header details[open], .now-header :focus-visible, .now-dock :focus-visible',
        )
    },
    cinematic.value ? 4200 : 2500,
  )
}
watch([immersive, () => p.playing, settingsOpen, () => lyricPanel.value?.browsing], wakeControls)
watch(
  () => route.query.scene,
  (scene) => {
    if (scene !== 'album') return
    appearance.lyrics = 'cinema'
    appearance.background = 'album'
    router.replace({ path: route.path, query: { ...route.query, scene: undefined } })
  },
  { immediate: true },
)

async function exitScreen() {
  immersive.value = false
  if (document.fullscreenElement) await document.exitFullscreen()
}
async function switchScreen() {
  if (immersive.value) return exitScreen()
  immersive.value = true
  try {
    await document.documentElement.requestFullscreen()
  } catch {
    // The viewport-filling layout still works on browsers without native fullscreen.
  }
}
function trackScreen() {
  if (nativeScreen && !document.fullscreenElement) immersive.value = false
  nativeScreen = !!document.fullscreenElement
}
function escapeScreen(event) {
  if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]'))
    return
  if (lyricPanel.value?.browsing) {
    lyricPanel.value.resume()
    return
  }
  if (immersive.value) exitScreen()
  else router.push(backTo.value)
}
onMounted(() => {
  if (p.song && route.query.show === 'concert') {
    switchScreen()
    router.replace({ query: { ...route.query, show: undefined } })
  }
  document.addEventListener('fullscreenchange', trackScreen)
  window.addEventListener('keydown', escapeScreen)
  for (const event of wakeEvents) document.addEventListener(event, wakeControls, true)
})
onUnmounted(() => {
  endLyricTouch()
  document.removeEventListener('fullscreenchange', trackScreen)
  window.removeEventListener('keydown', escapeScreen)
  for (const event of wakeEvents) document.removeEventListener(event, wakeControls, true)
  clearTimeout(hideTimer)
  if (nativeScreen && document.fullscreenElement) document.exitFullscreen().catch(() => {})
})
</script>

<template>
  <section
    v-if="p.song"
    class="now-playing"
    aria-label="正在播放"
    :class="{
      'controls-quiet': quiet && immersive,
      ['layout-' + (cinematic ? 'cinema' : layout)]: true,
      ['scene-' + layout]: cinematic,
      'stage-art': artMode,
      'artwork-background': backdrop !== 'color',
      'photo-background': backdrop === 'cover',
      'album-stage': backdrop === 'album',
      'stage-in-motion': p.playing,
      'reduce-motion': appearance.reduceMotion,
      'has-lyrics': p.song.lyrics.length || p.song.plainLyrics,
    }"
    :style="{ '--stage-accent': accent, '--album-brightness': appearance.glow / 100 }"
    @wheel="browseOnWheel"
    @touchstart.passive="startLyricTouch"
  >
    <PlaybackBackdrop
      :cover="p.song.cover"
      :mode="backdrop"
      :reduce-motion="appearance.reduceMotion"
      @accent="accent = $event"
    />
    <header class="now-header">
      <RouterLink class="now-tool" :to="backTo" aria-label="返回" data-hint>
        <ChevronLeft />
      </RouterLink>
      <div class="now-tools">
        <FavoriteButton class="now-tool" current :song="p.song" />
        <button
          class="now-tool"
          aria-label="更多操作"
          data-hint
          aria-haspopup="dialog"
          @click="actionSong = p.song"
        >
          <MoreHorizontal />
        </button>
        <button class="now-tool hint-tool" aria-label="显示" @click="settingsOpen = true">
          <SlidersHorizontal />
          <span>显示</span>
        </button>
        <button
          class="now-tool hint-tool"
          :aria-label="immersive ? '退出全屏' : '全屏'"
          @click="switchScreen"
        >
          <Minimize2 v-if="immersive" />
          <Maximize2 v-else />
          <span>{{ immersive ? '退出全屏' : '全屏' }}</span>
        </button>
      </div>
    </header>
    <CinemaStage
      v-if="cinematic"
      :key="p.id"
      ref="lyricPanel"
      :sleeve="sleeve"
      :effect="layout"
      :backdrop="backdrop"
    />
    <div
      v-else
      v-horizontal-swipe="{ step: p.step, enabled: canSwipe }"
      class="now-content"
      :class="{ swipeable: canSwipe() }"
    >
      <div class="now-album">
        <Transition name="sleeve-change">
          <img :key="sleeve" :src="sleeve || undefined" alt="" />
        </Transition>
        <div :key="p.id" class="now-meta">
          <h1>{{ p.song.title }}</h1>
          <p>{{ p.song.artist }}</p>
        </div>
      </div>
      <LyricsPanel v-if="p.song.lyrics.length" :key="p.id" ref="lyricPanel" :layout="layout" />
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
  <TrackActions v-if="actionSong" :song="actionSong" @close="actionSong = null" />
  <StageSettings v-if="settingsOpen" @close="settingsOpen = false" />
</template>

<style scoped>
.hint-tool {
  position: relative;
}
.hint-tool span {
  position: absolute;
  top: calc(100% + 5px);
  right: 0;
  padding: 5px 10px;
  border-radius: 8px;
  color: white;
  background: #17151acc;
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
}
.hint-tool:focus-visible span {
  visibility: visible;
  opacity: 1;
}
@media (hover: hover) {
  .hint-tool:hover span {
    visibility: visible;
    opacity: 1;
  }
}
@media (max-width: 680px) {
  .now-header .now-tools {
    gap: 2px;
  }
  .now-header .now-tools :deep(.now-tool) {
    padding: 0;
    min-width: clamp(35px, 11vw, 44px);
    height: 42px;
  }
}
</style>
