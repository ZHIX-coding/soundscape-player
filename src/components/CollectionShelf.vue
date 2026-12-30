<script setup>
import { computed, ref, nextTick, watch, onBeforeUnmount } from 'vue'
import { read, save } from '../persistence'
import { Plus, LayoutGrid, GalleryHorizontal, Pin, Merge, ListOrdered } from 'lucide-vue-next'
import PlaylistArtwork from './PlaylistArtwork.vue'
import { vHorizontalSwipe } from '../horizontalSwipe'
import { useAppearance } from '../stores/appearance'
const props = defineProps({
  collections: { type: Array, required: true },
  activeId: { type: String, required: true },
})
const emit = defineEmits(['select', 'create', 'enter', 'organize', 'merge', 'pin'])
const grid = ref(read('playlistGrid', false) === true)
watch(grid, (value) => {
  save('playlistGrid', value)
  window.scrollTo(0, 0)
  snap()
})
const strip = ref(null)
const appearance = useAppearance()
const index = computed(() =>
  Math.max(
    0,
    props.collections.findIndex((c) => c.id === props.activeId),
  ),
)
const current = computed(() => props.collections[index.value])
const echoes = computed(() => {
  if (props.collections.length > 5) return []
  return [
    ...new Set(
      props.collections.flatMap((item) => item.tracks.map((track) => track.cover)).filter(Boolean),
    ),
  ].slice(0, 6)
})
// Adjacent slots keep their identity across the wrap. Only offstage slots are recycled.
const target = ref(0)
const position = ref(0)
let frame, grab
function snap() {
  grab = null
  cancelAnimationFrame(frame)
  position.value = target.value
}
watch(() => props.collections.map((c) => c.id).join('|'), snap)
onBeforeUnmount(() => cancelAnimationFrame(frame))
function drag(dx, released = false) {
  cancelAnimationFrame(frame)
  if (released) {
    grab = null
    settle()
    return
  }
  grab ??= {
    origin: position.value,
    width: strip.value?.querySelector('[data-depth="0"]')?.offsetWidth || 300,
  }
  const shift = grab.origin - target.value - dx / grab.width
  const direction = -Math.sign(dx)
  const pair = props.collections.length === 2
  const min = pair ? -index.value : -1
  const max = pair ? 1 - index.value : 1
  const limit = Math.max(min, Math.min(max, shift))
  position.value = target.value + limit + 0.12 * Math.tanh(shift - limit)
  return direction >= min && direction <= max
}
function settle() {
  cancelAnimationFrame(frame)
  if (appearance.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return snap()
  const from = position.value
  if (from === target.value) return
  const start = performance.now()
  const duration = 190 + Math.min(1, Math.abs(target.value - from)) * 200
  function tick(now) {
    const t = Math.max(0, Math.min(1, (now - start) / duration))
    position.value = target.value + (from - target.value) * (1 - t) ** 3
    if (t < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}
const cards = computed(() => {
  const n = props.collections.length
  if (!n) return []
  const radius = n === 1 ? 0 : Math.min(3, Math.ceil(n / 2))
  return Array.from({ length: 2 * radius + 1 }, (_, i) => {
    const offset = i - radius
    const slot = target.value + offset
    const item = props.collections[(index.value + offset + n) % n]
    const x = slot - position.value
    const d = Math.abs(x)
    const near = Math.min(1, d)
    const depth = near * near * (3 - 2 * near)
    const far = Math.max(0, d - 1)
    // With two playlists the neighbour stays on its own side instead of appearing twice.
    const fade =
      n === 2
        ? Number(index.value + offset >= 0 && index.value + offset < n)
        : Math.min(1, Math.max(0, Math.ceil(n / 2) - d), Math.max(0, 3 - d))
    const style = {
      '--x': Math.sign(x) * (near + 0.77 * far),
      '--scale': Math.max(0.34, 1 - 0.32 * depth - 0.25 * far),
      '--tilt': Math.sign(x) * depth * -7 + 'deg',
      opacity: Math.max(0, 1 - 0.23 * depth - 0.37 * far) * fade,
      zIndex: Math.round(100 - d * 20),
      pointerEvents: fade < 0.5 ? 'none' : undefined,
    }
    return { item, offset, slot, style, hidden: fade < 0.5 }
  })
})
function step(delta) {
  const n = props.collections.length
  if (n <= 1) return
  if (n === 2) delta = index.value === 0 ? 1 : -1
  target.value += delta
  emit('select', props.collections[(index.value + delta + n) % n].id)
  settle()
}
async function keyboard(delta) {
  step(delta)
  await nextTick()
  strip.value?.querySelector('[data-depth="0"]')?.focus({ preventScroll: true })
}
</script>
<template>
  <div class="shelf-switch" :class="{ 'grid-tools': grid }">
    <button :aria-label="grid ? '空间画廊' : '歌单网格'" data-hint @click="grid = !grid">
      <GalleryHorizontal v-if="grid" />
      <LayoutGrid v-else />
    </button>
    <button v-if="grid" aria-label="整理歌单" data-hint @click="emit('organize')">
      <ListOrdered />
    </button>
    <button v-if="grid" class="shelf-add" aria-label="新建歌单" data-hint @click="emit('create')">
      <Plus />
    </button>
  </div>
  <section v-if="grid" class="cover-library">
    <p v-if="!collections.length" class="home-empty">没有匹配的歌单</p>
    <article v-for="item in collections" :key="item.id">
      <button class="open-cover" :aria-label="'打开 ' + item.name" @click="emit('enter', item.id)">
        <PlaylistArtwork :item="item" />
        <strong>{{ item.name }}</strong>
        <small>{{ item.tracks.length }} 首</small>
      </button>
      <div v-if="item.id !== 'favorites'" class="cover-options">
        <button
          :aria-pressed="!!item.pinned"
          data-hint
          :aria-label="item.pinned ? '取消置顶' : '置顶歌单'"
          @click="emit('pin', item.id)"
        >
          <Pin :fill="item.pinned ? 'currentColor' : 'none'" />
        </button>
        <button aria-label="合并歌单" data-hint @click="emit('merge', item.id)"><Merge /></button>
      </div>
    </article>
  </section>
  <div v-else class="home-stage">
    <section class="home-wall" :class="{ 'reduce-motion': appearance.reduceMotion }">
      <button class="shelf-add" aria-label="新建歌单" data-hint @click="emit('create')">
        <Plus :size="21" />
      </button>
      <template v-if="current">
        <nav
          ref="strip"
          v-horizontal-swipe="{
            step,
            onDrag: drag,
            verticalWheel: true,
            enabled: () => collections.length > 1,
          }"
          class="record-strip playlist-rail"
          aria-label="我的歌单"
          @keydown.left.prevent="keyboard(-1)"
          @keydown.right.prevent="keyboard(1)"
        >
          <PlaylistArtwork :key="current.id" class="record-halo" :item="current" />
          <img
            v-for="(cover, i) in echoes"
            :key="cover"
            :src="cover"
            alt=""
            draggable="false"
            class="record echo"
            :data-depth="3 + Math.floor(i / 2)"
            :style="{ '--side': i % 2 ? 1 : -1, '--depth': 3 + Math.floor(i / 2) }"
          />

          <button
            v-for="{ item, offset, slot, style, hidden } in cards"
            :key="slot"
            :aria-hidden="hidden || undefined"
            class="record shelf-card"
            :style="style"
            :data-depth="Math.abs(offset)"
            :aria-label="(offset ? '选择 ' : '打开 ') + item.name"
            :tabindex="offset ? -1 : 0"
            @click="offset ? step(offset) : emit('enter', item.id)"
          >
            <PlaylistArtwork :item="item" />
          </button>
        </nav>
        <div class="record-caption">
          <div :key="current.id" aria-live="polite">
            <h1>
              <Pin v-if="current.pinned" :size="17" fill="currentColor" />
              {{ current.name }}
            </h1>
            <p>{{ current.tracks.length }} 首</p>
          </div>
        </div>
      </template>
      <p v-else class="home-empty">没有匹配的歌单</p>
    </section>
  </div>
</template>
<style scoped>
.shelf-add {
  position: fixed;
  right: clamp(18px, 3vw, 54px);
  bottom: calc(25px + env(safe-area-inset-bottom));
  z-index: 8;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: white;
  color: #282826;
  display: grid;
  place-items: center;
  box-shadow:
    0 3px 18px #18161214,
    inset 0 0 0 1px #1716130a;
  transition:
    transform 0.18s,
    background 0.18s;
}
.shelf-add:hover {
  transform: translateY(-2px);
  background: #efefed;
}
.playlist-rail .record.shelf-card {
  display: block;
  translate: none;
  transition: none;
  transform: translate3d(calc(-50% + var(--x) * max(95%, 24vw)), -50%, 0) perspective(1200px)
    rotateY(var(--tilt)) scale(var(--scale));
  filter: none;
  outline: none;
  box-shadow:
    0 22px 44px -22px #20191561,
    0 1px 6px #100b0610;
}
.playlist-rail .shelf-card:focus-visible {
  outline: 2px solid #303030;
  outline-offset: 5px;
}
.playlist-rail .echo {
  z-index: -1;
}
@media (max-width: 900px) {
  .shelf-add {
    bottom: calc(var(--home-clearance) + 8px);
    width: 42px;
    height: 42px;
  }
  .playlist-rail .record.shelf-card {
    transform: translate3d(calc(-50% + var(--x) * 96%), -50%, 0) scale(var(--scale));
  }
}
@media (max-height: 510px) and (orientation: landscape) {
  .shelf-add {
    bottom: calc(var(--home-clearance) + 4px);
  }
  .home-wall .record-caption {
    align-self: center;
    grid-row: 1/3;
  }
}

.playlist-rail .record .playlist-art {
  width: 100%;
  height: 100%;
  border-radius: 0;
}
.playlist-rail .record-halo {
  position: absolute;
}
.playlist-rail .echo {
  pointer-events: none;
  object-fit: cover;
}
@media (max-width: 899px) {
  .playlist-rail .echo {
    display: none;
  }
}

.shelf-switch {
  position: fixed;
  bottom: calc(25px + env(safe-area-inset-bottom));
  left: clamp(18px, 3vw, 54px);
  z-index: 8;
  display: flex;
  background: white;
  color: #282826;
  border-radius: 32px;
  box-shadow: 0 3px 18px #18161214;
}
.shelf-switch button,
.cover-options button {
  display: grid;
  place-items: center;
  border-radius: 50%;
  width: 46px;
  height: 46px;
}
.shelf-switch svg {
  width: 19px;
}
.shelf-switch button:hover,
.cover-options button:hover {
  background: #efefed;
}
.cover-library {
  width: min(1240px, 92%);
  margin: clamp(20px, 5vh, 60px) auto 0;
  display: grid;
  align-content: start;
  grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr));
  gap: 34px clamp(18px, 2.2vw, 34px);
  padding-bottom: calc(var(--home-clearance) + 90px);
}
.cover-library article {
  position: relative;
  min-width: 0;
}
.open-cover {
  display: block;
  width: 100%;
  text-align: left;
}
.open-cover .playlist-art {
  width: 100%;
  border-radius: 6%;
  box-shadow: 0 12px 24px -14px #23191450;
  transition:
    transform 0.28s ease,
    box-shadow 0.28s ease;
}
.open-cover strong,
.open-cover small {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.open-cover strong {
  margin: 15px 0 4px;
  font-size: 16px;
  letter-spacing: -0.02em;
}
.open-cover small {
  color: #74746e;
  font-size: 13px;
}
.cover-options {
  position: absolute;
  right: 0;
  bottom: -8px;
  display: flex;
  color: #676761;
}
.cover-options button {
  width: 34px;
  height: 34px;
}
.cover-options svg {
  width: 16px;
}
.cover-options button[aria-pressed='true'] {
  color: #161615;
}
@media (hover: hover) {
  .open-cover:hover .playlist-art {
    transform: translateY(-4px);
    box-shadow: 0 16px 30px -12px #24191950;
  }
  .cover-library
    article:not(:hover, :focus-within)
    .cover-options
    button:not([aria-pressed='true']) {
    opacity: 0;
  }
}
@media (max-width: 1050px) {
  .shelf-switch {
    bottom: calc(var(--home-clearance) + 8px);
  }
  .shelf-switch button {
    width: 42px;
    height: 42px;
  }
}
@media (max-width: 530px) {
  .cover-library {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 16px;
  }
  .open-cover strong {
    font-size: 14px;
    margin-top: 11px;
  }
  .cover-options button {
    height: 36px;
    width: 36px;
  }
  .cover-options {
    bottom: -9px;
  }
}

@media (max-width: 1050px) {
  .shelf-switch.grid-tools {
    position: static;
    display: flex;
    align-items: center;
    width: 92%;
    margin: 8px auto 0;
    box-shadow: none;
    background: none;
  }
  .grid-tools .shelf-add {
    position: static;
    margin-left: auto;
  }
  .grid-tools + .cover-library {
    margin-top: 16px;
  }
}
</style>
