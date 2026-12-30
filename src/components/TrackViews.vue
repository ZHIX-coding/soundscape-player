<script setup>
import { computed, inject, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import {
  List,
  LayoutGrid,
  Ellipsis,
  AudioLines,
  ChevronLeft,
  Search,
  Play,
  Pause,
} from 'lucide-vue-next'
import { usePlayer } from '../stores/music'
import BatchManager from './BatchManager.vue'
import { ListChecks } from 'lucide-vue-next'
import TrackActions from './TrackActions.vue'
const props = defineProps({
  tracks: { type: Array, required: true },
  memoryKey: { type: String, required: true },
  compactGallery: Boolean,
  inlineSearch: Boolean,
  artistArt: { type: String, default: '' },
  removable: Boolean,
  playInContext: { type: Function, default: null },
  tools: Boolean,
  backLabel: { type: String, default: '返回展厅' },
  playLabel: { type: String, default: '播放全部' },
})
const emit = defineEmits(['play', 'remove', 'back', 'all', 'tools'])
const focusSearch = inject('focusSearch')
const managing = ref(false)
const player = usePlayer()
const memory = inject('trackViews')
if (!memory.has(props.memoryKey))
  memory.set(props.memoryKey, { space: !props.inlineSearch, x: null })
const state = memory.get(props.memoryKey)
const root = ref(null),
  box = ref(null),
  menu = ref(null),
  center = ref(null)
const width = ref(window.innerWidth)
const compact = computed(() => !!props.artistArt || props.compactGallery)
const columns = computed(() =>
  compact.value && props.tracks.length <= 5
    ? props.tracks.length
    : Math.min(props.tracks.length, width.value < 600 || props.tracks.length <= 8 ? 3 : 5),
)
// Keep complete staggered rows on either side of the visible sequence.
const looping = computed(
  () =>
    (props.memoryKey === 'library' || props.memoryKey.startsWith('list-')) &&
    props.tracks.length > 1,
)
const offset = ref(state.offset ?? 0)
const bufferRows = 2 * Math.ceil(innerHeight / 360) + 4
const cards = computed(() => {
  const n = props.tracks.length
  if (!looping.value) return props.tracks
  const count = (Math.ceil(n / columns.value) + bufferRows * 2) * columns.value
  return Array.from({ length: count }, (_, i) => props.tracks[(i + offset.value) % n])
})
function wrapRows(el) {
  if (!looping.value || !points.length) return
  const stride = (points[columns.value * bufferRows].y - points[0].y) / bufferRows
  if (stride <= 0) return
  const top = -el.getBoundingClientRect().top
  const bottom = el.clientHeight - innerHeight - top
  const rows = top < stride ? bufferRows : bottom < stride ? -bufferRows : 0
  if (!rows) return
  const n = props.tracks.length
  state.offset = offset.value = (((offset.value - rows * columns.value) % n) + n) % n
  window.scrollBy({ top: rows * stride, behavior: 'instant' })
}
let frame,
  observer,
  points = [],
  nearest
function measure(target) {
  if (!box.value) return
  const el = box.value
  if (state.width !== el.clientWidth) {
    state.x = null
    state.width = el.clientWidth
  }
  points = Array.from(el.querySelectorAll('article'), (node) => ({
    node,
    x: node.offsetLeft + node.offsetWidth / 2,
    y: node.offsetTop + node.offsetHeight / 2,
  }))
  const firstRow = points.slice(0, columns.value)
  if (!firstRow.length) return
  if (target != null && props.tracks[target]) {
    const n = props.tracks.length
    const first = bufferRows * columns.value
    const index = looping.value
      ? first + (((target - offset.value - first) % n + n) % n)
      : target
    const point = points[index]
    if (point) {
      el.scrollLeft = point.x - el.clientWidth / 2
      state.x = el.scrollLeft
      window.scrollBy({ top: el.getBoundingClientRect().top + point.y - innerHeight / 2, behavior: 'instant' })
      update()
      return
    }
  }
  el.scrollLeft =
    state.x ??
    (compact.value && props.tracks.length <= 5
      ? firstRow[Math.floor((firstRow.length - 1) / 2)].x - el.clientWidth / 2
      : (firstRow[0].x + firstRow.at(-1).x - el.clientWidth) / 2)
  update()
}
function schedule() {
  if (box.value && !frame) frame = requestAnimationFrame(update)
}
const compress = (v, r) => 0.32 * (r * Math.atan(v / r) - v)
function update() {
  frame = 0
  const el = box.value
  if (!el) return
  wrapRows(el)
  const bounds = el.getBoundingClientRect()
  if (bounds.top > innerHeight || bounds.bottom < 0) return
  const x = el.scrollLeft + el.clientWidth / 2
  const y = innerHeight / 2 - bounds.top
  const rx = Math.max(240, bounds.width * 0.39)
  const ry = Math.max(280, innerHeight * 0.54)
  let best = Infinity
  for (const [i, p] of points.entries()) {
    const dy = p.y - y
    if (Math.abs(dy) > innerHeight / 2 + 260) continue
    const dx = p.x - x
    const d = (dx / rx) ** 2 + (dy / ry) ** 2
    const focus = Math.exp(-1.12 * d).toFixed(3)
    if (focus !== p.focus) {
      p.node.style.setProperty('--focus', focus)
      p.focus = focus
    }
    // Vertical scrolling leaves the horizontal displacement unchanged and vice versa.
    const tx = compress(dx, rx).toFixed(2)
    const ty = compress(dy, ry).toFixed(2)
    if (p.tx !== tx) p.node.style.setProperty('--x', tx + 'px')
    if (p.ty !== ty) p.node.style.setProperty('--y', ty + 'px')
    p.tx = tx
    p.ty = ty
    if (d < best) {
      best = d
      nearest = (i + (looping.value ? offset.value : 0)) % props.tracks.length
    }
  }
  if (best < Infinity) center.value = props.tracks[nearest]?.cover
}
function wheel(event) {
  if (
    !compact.value ||
    props.tracks.length < 2 ||
    props.tracks.length > 5 ||
    event.ctrlKey ||
    event.shiftKey ||
    Math.abs(event.deltaX) >= Math.abs(event.deltaY)
  )
    return
  const el = event.currentTarget
  if (el.scrollHeight > innerHeight + 2) return
  event.preventDefault()
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientWidth : 1
  el.scrollLeft += event.deltaY * unit
}
function scroll() {
  if (!box.value) return
  state.x = box.value.scrollLeft
  schedule()
}
let drag,
  blocked = false
function start(e) {
  if (!e.isPrimary || e.button !== 0) return
  blocked = false
  if (e.pointerType === 'mouse')
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.value.scrollLeft }
}
function move(e) {
  if (!drag || drag.id !== e.pointerId || !e.buttons) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (Math.hypot(dx, dy) < 5 && !blocked) return
  blocked = true
  box.value.setPointerCapture(e.pointerId)
  box.value.scrollLeft = drag.left - dx
  window.scrollBy({ top: -dy, behavior: 'instant' })
  drag.y = e.clientY
}
function suppress(e) {
  if (blocked && e.detail) {
    e.preventDefault()
    e.stopPropagation()
  }
  blocked = false
}
function anchor() {
  if (box.value) return nearest
  let best = Infinity,
    index
  root.value.querySelectorAll('[data-track-row]').forEach((row, i) => {
    const rect = row.getBoundingClientRect()
    const d = Math.abs(rect.top + rect.height / 2 - innerHeight / 2)
    if (d < best) {
      best = d
      index = i
    }
  })
  return index
}
async function switchTo(space) {
  if (state.space === space) return
  const target = anchor()
  const nearTop = root.value.getBoundingClientRect().top >= 0
  state.space = space
  await nextTick()
  measure()
  if (
    target == null ||
    (nearTop && !looping.value && props.tracks.length <= columns.value * 2 && space)
  )
    return
  if (nearTop && !space) {
    window.scrollTo(0, 0)
    return
  }
  const n = props.tracks.length
  const first = bufferRows * columns.value
  const index =
    space && looping.value ? first + ((((target - offset.value - first) % n) + n) % n) : target
  const node = root.value.querySelectorAll('[data-track-row]')[index]
  if (!node) return
  if (space) {
    box.value.scrollLeft = node.offsetLeft + (node.offsetWidth - box.value.clientWidth) / 2
    state.x = box.value.scrollLeft
  }
  if (nearTop && target < columns.value && !looping.value) {
    update()
    return
  }
  const rect = node.getBoundingClientRect()
  window.scrollBy(0, rect.top + rect.height / 2 - innerHeight / 2)
  update()
}
function resize() {
  // Keep the same track when rotating between the three- and five-column layouts.
  const target = width.value !== innerWidth ? nearest : undefined
  if (width.value !== innerWidth) state.x = null
  width.value = innerWidth
  nextTick(() => measure(target))
}
watch(
  [box, () => props.tracks],
  () => {
    if (box.value && window.scrollY === 0) state.offset = offset.value = 0
    points = []
    nearest = undefined
    nextTick(measure)
  },
  { flush: 'post' },
)
onMounted(() => {
  if (box.value && window.scrollY === 0) state.offset = offset.value = 0
  observer = new ResizeObserver(resize)
  observer.observe(root.value)
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', resize)
})
onBeforeUnmount(() => {
  observer.disconnect()
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', resize)
})
</script>
<template>
  <div ref="root" class="track-views">
    <div class="floating-tools">
      <button data-page-back :aria-label="backLabel" data-hint @click="emit('back')">
        <ChevronLeft :size="23" />
      </button>
      <div>
        <slot name="actions" />
        <button v-if="!inlineSearch" data-hint aria-label="批量管理" @click="managing = true">
          <ListChecks :size="20" />
        </button>
        <button v-if="tools" data-hint aria-label="歌单操作" @click="emit('tools')">
          <Ellipsis :size="20" />
        </button>
        <button v-if="!inlineSearch" aria-label="搜索" data-hint @click="focusSearch">
          <Search :size="19" />
        </button>
        <button :aria-label="playLabel" data-hint @click="emit('all')">
          <Pause v-if="playLabel === '暂停播放'" :size="18" fill="currentColor" />
          <Play v-else :size="18" fill="currentColor" />
        </button>
        <button v-if="state.space" aria-label="列表视图" data-hint @click="switchTo(false)">
          <List :size="21" />
        </button>
        <button v-else-if="!inlineSearch" data-hint aria-label="空间视图" @click="switchTo(true)">
          <LayoutGrid :size="19" />
        </button>
      </div>
    </div>
    <slot v-if="!state.space" :more="(song) => (menu = song)" />
    <div
      v-else
      class="space-field"
      :class="{
        artist: !!artistArt,
        compact,
        solo: tracks.length === 1,
        short: !looping && tracks.length <= columns,
        pair: !looping && tracks.length > columns && tracks.length <= columns * 2,
      }"
    >
      <div class="aura">
        <img v-if="artistArt" class="artist-tone" :src="artistArt" alt="" />
        <Transition name="tint">
          <img v-if="center" :key="center" :src="center" alt="" />
        </Transition>
      </div>
      <div
        ref="box"
        class="space-pan"
        tabindex="0"
        aria-label="空间曲目"
        :style="{ '--cols': columns }"
        @wheel="wheel"
        @scroll.passive="scroll"
        @pointerdown="start"
        @pointermove="move"
        @pointerup="drag = null"
        @pointercancel="drag = null"
        @click.capture="suppress"
        @dragstart.prevent
      >
        <div class="space-grid">
          <article
            v-for="(song, i) in cards"
            :key="looping ? i : song.id"
            data-track-row
            :class="{
              odd: columns > 1 && Math.floor(i / columns) % 2,
              playing: player.id === song.id,
            }"
          >
            <button
              class="space-song"
              :aria-label="'播放 ' + song.title"
              @click="$emit('play', song)"
            >
              <img :src="song.cover" loading="lazy" alt="" />
              <b>{{ song.title }}</b>
              <small v-if="!artistArt">{{ song.artist }}</small>
              <AudioLines v-if="player.id === song.id && player.playing" :size="18" />
            </button>
            <button
              class="space-more"
              data-hint
              aria-haspopup="dialog"
              :aria-label="song.title + ' 更多操作'"
              @click="menu = song"
            >
              <Ellipsis :size="18" />
            </button>
          </article>
        </div>
      </div>
    </div>
    <BatchManager v-if="managing" :tracks="tracks" @close="managing = false" />
    <TrackActions
      v-if="menu"
      :song="menu"
      :play-in-context="playInContext"
      :removable="removable"
      @close="menu = null"
      @remove="$emit('remove', $event)"
    />
  </div>
</template>
<style scoped>
.track-views {
  min-width: 0;
  position: relative;
  overflow-anchor: none;
}
.floating-tools {
  position: fixed;
  inset: max(20px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right))
    auto max(24px, env(safe-area-inset-left));
  display: flex;
  justify-content: space-between;
  pointer-events: none;
  z-index: 4;
}
.floating-tools > div {
  display: flex;
  gap: 8px;
}
.floating-tools :deep(button) {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  color: white;
  pointer-events: auto;
  background: #19171ac7;
  backdrop-filter: blur(20px);
  border-radius: 50%;
}
.floating-tools :deep(button):hover {
  background: #383436;
}
.space-field {
  position: relative;
  isolation: isolate;
  min-height: 100dvh;
  background: #151315;
  color: white;
}
.aura {
  position: fixed;
  inset: 0;
  overflow: hidden;
  z-index: -1;
  pointer-events: none;
}
.aura img {
  position: absolute;
  inset: -12%;
  width: 124%;
  height: 124%;
  object-fit: cover;
  filter: blur(100px) saturate(1.3);
  opacity: 0.29;
}
.aura:after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse, transparent 12%, #08070b85 96%);
}
.space-pan {
  --size: clamp(194px, min(24vw, 38dvh), 360px);
  --gap: 12px;
  position: relative;
  overflow-x: auto;
  scrollbar-width: none;
  overscroll-behavior-x: contain;
  touch-action: pan-x pan-y pinch-zoom;
  -webkit-touch-callout: none;
  cursor: grab;
  user-select: none;
  min-height: 100dvh;
}
.space-pan:active {
  cursor: grabbing;
}
.space-grid {
  display: grid;
  grid-template-columns: repeat(var(--cols), var(--size));
  gap: var(--gap);
  width: max-content;
  min-width: 100%;
  padding: max(16px, calc(50dvh - var(--size) * 1.35)) 50% max(80px, calc(50dvh - var(--size) / 2))
    calc(50% - var(--size) / 2);
}
.pair .space-grid {
  padding-block: max(70px, calc(50dvh - var(--size) - 22px))
    max(110px, calc(50dvh - var(--size) / 2));
}
.short .space-grid {
  padding-block: max(75px, calc(50dvh - var(--size) / 2));
}
.space-grid article {
  --focus: 0;
  position: relative;
  aspect-ratio: 1;
  isolation: isolate;
  overflow: hidden;
  border-radius: 5px;
  background: #1d191a;
  transform: translate(var(--x, 0px), var(--y, 0px)) scale(calc(0.62 + var(--focus) * 0.38));
  opacity: calc(0.55 + var(--focus) * 0.45);
}
.space-grid article.odd {
  left: calc((var(--size) + var(--gap)) / 2);
}
.space-grid article.playing:after {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 0 2px #82ead1;
  pointer-events: none;
}
.space-song {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  text-align: left;
  color: #fff;
  display: flex;
  flex-direction: column;
  align-items: start;
  justify-content: end;
  padding: 7%;
  isolation: isolate;
}
.space-song img,
.space-song:before {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -2;
}
.space-song:before {
  content: '';
  z-index: -1;
  background: linear-gradient(transparent 32%, #07060854 58%, #08070af5);
  box-shadow: inset 0 0 0 500px rgb(12 10 14 / calc((1 - var(--focus)) * 0.34));
}
.space-song b,
.space-song small {
  max-width: 100%;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  text-shadow: 0 1px 8px #0005;
}
.space-song b {
  font-size: clamp(21px, 2vw, 34px);
  line-height: 1.22;
  letter-spacing: -0.035em;
}
.space-song small {
  color: #fff;
  font-size: clamp(14px, 1.1vw, 18px);
  opacity: 0.88;
  margin-top: 4px;
}
.space-song svg {
  position: absolute;
  top: 6%;
  left: 6%;
  color: #8ef5dc;
  background: #0b181bc9;
  padding: 6px;
  box-sizing: content-box;
  border-radius: 4px;
}
.space-more {
  position: absolute;
  top: 10px;
  right: 10px;
  display: grid;
  place-items: center;
  color: #fff;
  background: #121113a6;
  border-radius: 50%;
  width: 40px;
  height: 40px;
}
.space-grid article:is(:hover, :focus-within) {
  opacity: 1;
}
@media (hover: hover) {
  .space-grid article:not(:hover, :focus-within) .space-more {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .tint-enter-active,
  .tint-leave-active {
    transition: opacity 0.55s ease;
  }
  .aura .tint-enter-from,
  .aura .tint-leave-to {
    opacity: 0;
  }
  .space-song img,
  .space-more {
    transition:
      transform 0.5s ease,
      opacity 0.22s;
  }
  .space-song:hover img {
    transform: scale(1.045);
  }
}
@media (pointer: coarse) {
  .space-more {
    width: 44px;
    height: 44px;
  }
  .space-song:hover img { transform: none; }
}
@media (max-width: 700px) {
  .floating-tools {
    inset: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
      auto max(12px, env(safe-area-inset-left));
  }
  .space-pan {
    --size: min(62vw, 260px);
    --gap: 8px;
  }
}

.aura img.artist-tone {
  view-transition-name: artist-photo;
  opacity: 0.52;
  filter: blur(52px) saturate(1.18);
}
.artist .aura img:not(.artist-tone) {
  opacity: 0.36;
  mask-image: radial-gradient(ellipse, black, transparent 72%);
}
.compact.short .space-pan {
  --size: min(34vw, 50dvh, 440px);
}
.compact.short .space-grid {
  padding-inline: calc(50% - var(--size) / 2);
}
.compact.solo .space-pan {
  --size: min(68vw, 55dvh, 500px);
  cursor: default;
}
@media (max-width: 700px) {
  .compact.short .space-pan {
    --size: min(68vw, 46dvh);
  }
}
</style>
