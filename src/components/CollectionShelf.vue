<script setup>
import { computed, ref, nextTick } from 'vue'
import { Plus } from 'lucide-vue-next'
import PlaylistArtwork from './PlaylistArtwork.vue'
import { vHorizontalSwipe } from '../horizontalSwipe'
import { useAppearance } from '../stores/appearance'
const props = defineProps({
  collections: { type: Array, required: true },
  activeId: { type: String, required: true },
})
const emit = defineEmits(['select', 'create', 'enter'])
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
const cards = computed(() => {
  const n = props.collections.length
  const first = -Math.min(5, Math.floor(n / 2))
  return Array.from({ length: Math.min(n, 11) }, (_, i) => {
    const offset = first + i
    return { offset, item: props.collections[(index.value + offset + n) % n] }
  })
})
function step(delta) {
  const n = props.collections.length
  if (n > 1) emit('select', props.collections[(index.value + delta + n) % n].id)
}
async function keyboard(delta) {
  step(delta)
  await nextTick()
  strip.value.querySelector('[data-depth="0"]')?.focus({ preventScroll: true })
}
</script>
<template>
  <div class="home-stage">
    <section class="home-wall" :class="{ 'reduce-motion': appearance.reduceMotion }">
      <div class="discovery-bar">
        <button @click="emit('create')">
          <Plus :size="17" />
          新建歌单
        </button>
      </div>
      <template v-if="current">
        <nav
          ref="strip"
          v-horizontal-swipe="{ step, enabled: () => collections.length > 1 }"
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
          <TransitionGroup name="record">
            <button
              v-for="{ item, offset } in cards"
              :key="item.id"
              class="record"
              :style="{ '--side': Math.sign(offset), '--depth': Math.abs(offset) }"
              :data-depth="Math.abs(offset)"
              :aria-label="(offset ? '选择 ' : '打开 ') + item.name"
              :tabindex="offset ? -1 : 0"
              @click="offset ? step(offset) : emit('enter', item.id)"
            >
              <PlaylistArtwork :item="item" />
            </button>
          </TransitionGroup>
        </nav>
        <div class="record-caption">
          <div :key="current.id" aria-live="polite">
            <h1>{{ current.name }}</h1>
            <p>{{ current.tracks.length }} 首</p>
          </div>
        </div>
      </template>
      <p v-else class="home-empty">没有匹配的歌单</p>
    </section>
  </div>
</template>
<style scoped>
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
</style>
