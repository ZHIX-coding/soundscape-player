<script setup>
import FavoriteButton from '../components/FavoriteButton.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import {
  ArrowUpRight,
  ChevronLeft,
  ListMusic,
  LocateFixed,
  MoreHorizontal,
  Pause,
  Play,
} from 'lucide-vue-next'
import { useRoute } from 'vue-router'
import TrackActions from '../components/TrackActions.vue'
import QueueLyrics from '../components/QueueLyrics.vue'
import { useWallGestures } from '../wallGestures'
import { playerFromQueue, queueLocation } from '../browseOrigin'
import { useAppearance } from '../stores/appearance'
import { wallLayout } from '../queueTilePositions'
import { time } from '../persistence'
import { usePlayer } from '../stores/music'

const player = usePlayer()

const appearance = useAppearance()
const route = useRoute()
const viewport = ref(null)

const menuSong = ref(null)
const tracks = computed(() => player.queuedTracks)
const backTo = computed(() => {
  const { query } = queueLocation(route.query.from, route.query.origin)
  return query.from === 'player' ? { path: '/player', query: { from: query.origin } } : query.from
})
const duration = computed(() =>
  Number.isFinite(player.duration) && player.duration > 0 ? player.duration : 0,
)
const progress = computed(() =>
  duration.value ? Math.min(100, (player.position / duration.value) * 100) : 0,
)
const timeLabel = computed(() => time(player.position) + ' / ' + time(duration.value))
const { down, move, up, click } = useWallGestures(viewport)
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)')
const tiles = shallowRef([])
const moving = ref(false)
// Keep native wheel deltas independent of the camera and queue length.
const origin = 1000000
let camera = 0
let weights = []
let target, layout, resize, frame, picked, start, destination
let lastY = origin
function paint() {
  const visible = layout.visible(camera, weights, target)
  tiles.value = visible
    .filter((tile) => tracks.value.length > 1 || tile.active)
    .map((tile) => ({ ...tile, song: tracks.value[tile.index] }))
}
function pan() {
  const box = viewport.value
  if (!box || !layout || !target || tracks.value.length === 1) return
  const dy = box.scrollTop - lastY
  if (!dy) return
  if (Math.abs(box.scrollTop - origin) > origin / 2) box.scrollTop = origin
  lastY = box.scrollTop
  camera += dy
  if (moving.value) {
    destination += dy
    start += dy
  }
  paint()
}
function focusCurrent({ animate = false, focus = false } = {}) {
  cancelAnimationFrame(frame)
  const index = tracks.value.findIndex((t) => t.id === player.id)
  if (!layout || index < 0) {
    tiles.value = []
    target = null
    weights = []
    moving.value = false
    return
  }
  target = layout.nearest(index, camera)
  start = camera
  destination = target.y
  const distance = Math.abs(destination - start) / layout.unit
  const duration =
    animate && !appearance.reduceMotion && !systemMotion.matches
      ? Math.min(880, 400 + distance * 64)
      : 0
  const initial = weights
  const since = performance.now()
  function tick(now) {
    const t = duration ? Math.min(1, Math.max(0, (now - since) / duration)) : 1
    const progress = t * t * (3 - 2 * t)
    camera = start + (destination - start) * progress
    weights = initial.map(([tile, w]) => [tile, w * (1 - progress)]).filter(([, w]) => w > 0.0001)
    weights.push([target, progress])
    moving.value = t < 1
    paint()
    if (moving.value) frame = requestAnimationFrame(tick)
    else if (focus)
      nextTick(() =>
        viewport.value?.querySelector('.wall-current .wall-detail')?.focus({ preventScroll: true }),
      )
  }
  tick(since)
}
function choose(tile, event) {
  const focus = event.detail === 0
  if (tile.song.id === player.id) return focusCurrent({ animate: true, focus })
  picked = { focus }
  player.select(tile.song.id)
}
function rebuild() {
  const box = viewport.value
  if (!box) return
  if (tracks.value.length > 1 && !box.scrollTop) box.scrollTop = origin
  lastY = box.scrollTop
  const controls = parseFloat(getComputedStyle(box).getPropertyValue('--wall-controls-space'))
  if (!box.clientWidth || !box.clientHeight) return
  layout = wallLayout(box.clientWidth, box.clientHeight, controls, tracks.value.length)
  camera = 0
  focusCurrent()
}
watch([() => player.id, () => player.queue.slice()], ([, queue], [, old]) => {
  const focus = !!menuSong.value || picked?.focus
  menuSong.value = null
  picked = null
  if (queue.length !== old.length || queue.some((key, i) => key !== old[i])) nextTick(rebuild)
  else focusCurrent({ animate: true, focus })
})
watch(() => appearance.reduceMotion, rebuild)
onMounted(() => {
  const box = viewport.value
  rebuild()
  resize = new ResizeObserver(rebuild)
  resize.observe(box)
  systemMotion.addEventListener('change', rebuild)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resize?.disconnect()
  systemMotion.removeEventListener('change', rebuild)
})
</script>

<template>
  <section
    class="queue-wall"
    :class="{ 'reduce-motion': appearance.reduceMotion }"
    aria-labelledby="wall-heading"
  >
    <header class="wall-header">
      <RouterLink data-page-back class="wall-round" :to="backTo" aria-label="返回" data-hint>
        <ChevronLeft />
      </RouterLink>
      <h1 id="wall-heading" class="visually-hidden">拼贴</h1>
    </header>
    <div
      ref="viewport"
      class="wall-viewport"
      role="region"
      aria-label="播放队列"
      tabindex="0"
      @scroll.passive="pan"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @lostpointercapture.self="up"
      @click.capture="click"
      @dragstart.prevent
    >
      <div
        v-if="tracks.length"
        class="wall-plane"
        :class="{ 'wall-solo': tracks.length === 1 }"
        :style="{ '--extent': origin * 2 + 'px' }"
      >
        <div class="wall-grid">
          <article
            v-for="tile in tiles"
            :key="tile.key"
            class="wall-tile"
            :class="{ 'wall-current': tile.active, 'wall-featured': tile.active }"
            :data-moving="tile.active && moving ? '' : undefined"
            :style="tile.style"
            :data-track-id="tile.song.id"
          >
            <img :key="tile.song.id" :src="tile.song.cover" alt="" decoding="async" />
            <template v-if="tile.active">
              <div class="wall-current-title">
                <small>{{ player.playing ? '正在播放' : '当前曲目' }}</small>
                <h2>{{ tile.song.title }}</h2>
                <p>{{ tile.song.artist }}</p>
              </div>
              <QueueLyrics :key="tile.song.id" />
              <div class="wall-corner-actions">
                <FavoriteButton class="wall-round wall-favorite" current :song="tile.song" />
                <RouterLink
                  class="wall-round wall-detail"
                  :to="playerFromQueue(route.query)"
                  aria-label="打开播放详情"
                  data-hint
                >
                  <ArrowUpRight aria-hidden="true" />
                </RouterLink>
              </div>
              <div class="wall-current-actions">
                <button
                  class="wall-round wall-play"
                  :aria-label="player.playing ? '暂停当前曲目' : '播放当前曲目'"
                  @click="player.toggle"
                >
                  <Pause v-if="player.playing" />
                  <Play v-else />
                </button>
                <span class="wall-time">{{ timeLabel }}</span>
                <button
                  class="wall-round wall-more"
                  type="button"
                  aria-label="更多操作"
                  data-hint
                  aria-haspopup="dialog"
                  @click="menuSong = tile.song"
                >
                  <MoreHorizontal aria-hidden="true" />
                </button>
              </div>
              <input
                class="wall-progress"
                type="range"
                min="0"
                :max="duration"
                step="0.1"
                :disabled="duration === 0"
                :value="player.position"
                :style="{ '--wall-progress': progress + '%' }"
                aria-label="当前曲目进度"
                :aria-valuetext="timeLabel"
                @input="player.seek($event.target.value)"
              />
            </template>
            <button
              v-else
              class="wall-pick"
              :aria-label="'播放 ' + tile.song.title"
              @click="choose(tile, $event)"
            >
              <span v-if="!tile.compact" class="wall-tile-label">
                <b>{{ tile.song.title }}</b>
                <small>{{ tile.song.artist }}</small>
              </span>
            </button>
          </article>
        </div>
      </div>
      <div v-else class="library-empty">
        <ListMusic aria-hidden="true" />
        <h2>播放队列为空</h2>
        <RouterLink class="pill" to="/local">本地</RouterLink>
      </div>
    </div>
    <button
      v-if="player.song"
      class="wall-round wall-locate"
      aria-label="定位当前曲目"
      data-hint
      @click="focusCurrent({ animate: true, focus: true })"
    >
      <LocateFixed />
    </button>
    <TrackActions v-if="menuSong" :song="menuSong" @close="menuSong = null" />
  </section>
</template>
