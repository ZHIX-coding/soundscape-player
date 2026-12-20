<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import { Heart, ListMusic, Layers, MoreHorizontal, Play } from 'lucide-vue-next'
import { useMusic, usePlayer } from '../stores/music'
import { time } from '../persistence'
import TrackActions from './TrackActions.vue'
import { vHorizontalSwipe } from '../horizontalSwipe'

const props = defineProps({
  matches: { type: Array, required: true },
  searching: Boolean,
  heading: { type: String, required: true },
  notice: { type: String, default: '' },
})
const emit = defineEmits(['play', 'reset'])
const music = useMusic()
const player = usePlayer()
const view = inject('discovery')
const selected = ref(null)
const count = computed(() => props.matches.length)
const index = computed(() =>
  Math.max(
    0,
    props.matches.findIndex((s) => s.id === (view.focus || player.id)),
  ),
)
const current = computed(() => props.matches[index.value])
const listMode = computed(() => props.searching || view.list)
const cards = computed(() => {
  const n = count.value
  const start = -Math.min(3, Math.floor((n - 1) / 2))
  return Array.from({ length: Math.min(n, 7) }, (_, i) => {
    const offset = start + i
    return { song: props.matches[(index.value + offset + n) % n], offset }
  })
})
watch(
  () => player.id,
  (id) => {
    if (id) view.focus = id
  },
)
async function keyboardStep(event, delta) {
  const strip = event.currentTarget.querySelector('.record-strip')
  step(delta)
  await nextTick()
  strip.querySelector('[data-depth="0"]')?.focus({ preventScroll: true })
}
function step(delta) {
  if (count.value > 1)
    view.focus = props.matches[(index.value + delta + count.value) % count.value].id
}
const swipe = { step, enabled: () => count.value > 1, verticalWheel: true }
function choose(song) {
  view.focus = song.id
  emit('play', song)
}
function closeList() {
  view.list = false
  emit('reset')
  window.scrollTo(0, 0)
}
</script>
<template>
  <div class="home-stage">
    <Transition name="home-surface" mode="out-in">
      <section v-if="listMode" class="home-results" :aria-label="heading">
        <div class="home-results-heading">
          <h1>{{ heading }}</h1>
          <p role="status">{{ count }} 首</p>
          <button @click="closeList">
            <Layers :size="16" />
            返回展厅
          </button>
        </div>
        <div v-if="count" class="song-index">
          <div
            v-for="(song, i) in matches"
            :key="song.id"
            class="index-entry"
            :class="{ chosen: song.id === player.id }"
          >
            <button class="home-result" @click="choose(song)">
              <small>{{ String(i + 1).padStart(2, '0') }}</small>
              <img :src="song.cover" alt="" loading="lazy" />
              <span class="index-title">{{ song.title }}</span>
              <span class="index-artist">{{ song.artist }}</span>
              <time>{{ time(song.duration) }}</time>
            </button>
            <button
              class="index-more"
              :aria-label="song.title + ' 更多操作'"
              @click="selected = song"
            >
              <MoreHorizontal />
            </button>
          </div>
        </div>
        <p v-else class="home-empty">没有找到匹配的曲目，试试其他歌名或歌手。</p>
      </section>
      <section
        v-else-if="current"
        class="home-wall"
        aria-label="封面展厅"
        @keydown.left.prevent="keyboardStep($event, -1)"
        @keydown.right.prevent="keyboardStep($event, 1)"
      >
        <div class="discovery-bar">
          <span>
            {{ String(index + 1).padStart(2, '0') }}
            <i />
            {{ count }}
          </span>
          <button @click="view.list = true">
            <ListMusic :size="17" />
            全部曲目
          </button>
        </div>
        <div
          v-horizontal-swipe="swipe"
          class="record-strip"
          aria-label="左右滑动或用方向键切换歌曲"
        >
          <TransitionGroup name="record">
            <button
              v-for="{ song, offset } in cards"
              :key="song.id"
              class="record"
              :style="{ '--side': Math.sign(offset), '--depth': Math.abs(offset) }"
              :data-depth="Math.abs(offset)"
              :aria-label="offset ? song.title : '播放 ' + song.title"
              :tabindex="offset ? -1 : 0"
              @click="offset ? step(offset) : choose(song)"
              @contextmenu.prevent="selected = song"
            >
              <img :src="song.cover" alt="" draggable="false" />
              <span v-if="!offset" class="record-play"><Play /></span>
            </button>
          </TransitionGroup>
        </div>
        <div class="record-caption">
          <div aria-live="polite">
            <h1>{{ current.title }}</h1>
            <p>
              {{ current.artist }}
              <span>·</span>
              {{ time(current.duration) }}
            </p>
          </div>
          <div class="record-tools">
            <button
              :aria-label="'收藏 ' + current.title"
              :aria-pressed="music.favorites.includes(current.id)"
              @click="music.favorite(current.id)"
            >
              <Heart />
            </button>
            <button :aria-label="current.title + ' 更多操作'" @click="selected = current">
              <MoreHorizontal />
            </button>
          </div>
        </div>
      </section>
      <p v-else class="home-empty home-catalog-empty">{{ notice || '暂无曲目' }}</p>
    </Transition>
    <TrackActions v-if="selected" :song="selected" @close="selected = null" />
  </div>
</template>
