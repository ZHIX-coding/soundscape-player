<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import {
  LocateFixed,
  Heart,
  History,
  ListMusic,
  Layers,
  MoreHorizontal,
  Play,
} from 'lucide-vue-next'
import { useMusic, usePlayer } from '../stores/music'
import { time } from '../persistence'
import { songs } from '../data/songs'
import Modal from './Modal.vue'
import TrackActions from './TrackActions.vue'
import { vHorizontalSwipe } from '../horizontalSwipe'

import { useAppearance } from '../stores/appearance'
const appearance = useAppearance()
function parallax(event) {
  const strip = event.currentTarget
  const moving =
    event.type === 'pointermove' &&
    event.pointerType === 'mouse' &&
    !event.buttons &&
    !appearance.reduceMotion &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  strip.style.setProperty(
    '--look-x',
    moving ? (event.clientX / innerWidth - 0.5) * 24 + 'px' : '0px',
  )
  strip.style.setProperty(
    '--look-y',
    moving ? (event.clientY / innerHeight - 0.5) * 20 + 'px' : '0px',
  )
}
const props = defineProps({
  matches: { type: Array, required: true },
  searching: Boolean,
  hasQuery: Boolean,
  heading: { type: String, required: true },
  notice: { type: String, default: '' },
})
const emit = defineEmits(['play', 'reset'])
const music = useMusic()
const player = usePlayer()
const view = inject('discovery')
const selected = ref(null)
const recentOpen = ref(false)
const recentSongs = computed(() => {
  const byId = new Map(songs.map((s) => [s.id, s]))
  return player.recent.map((id) => byId.get(id)).filter(Boolean)
})
function replay(song) {
  recentOpen.value = false
  view.focus = ''
  player.select(song.id)
}
const count = computed(() => props.matches.length)
const index = computed(() =>
  Math.max(
    0,
    props.matches.findIndex((s) => s.id === (view.focus || player.id)),
  ),
)
const current = computed(() => props.matches[index.value])
const catalog = ref(null)
const cards = computed(() => {
  const n = count.value
  const start = -Math.min(5, Math.floor((n - 1) / 2))
  return Array.from({ length: Math.min(n, 11) }, (_, i) => {
    const offset = start + i
    return { song: props.matches[(index.value + offset + n) % n], offset }
  })
})
const canLocate = computed(
  () => current.value?.id !== player.id && props.matches.some((song) => song.id === player.id),
)
watch(
  () => player.id,
  (id) => {
    if (view.focus === id) view.focus = ''
  },
)
function browse(i) {
  const song = props.matches[i]
  if (song) view.focus = song.id === player.id ? '' : song.id
}
async function keyboardStep(event, delta) {
  const strip = event.currentTarget.querySelector('.record-strip')
  step(delta)
  await nextTick()
  strip.querySelector('[data-depth="0"]')?.focus({ preventScroll: true })
}
function step(delta) {
  if (count.value > 1) browse((index.value + delta + count.value) % count.value)
}
const swipe = { step, enabled: () => count.value > 1 }
function choose(song, expand = false) {
  view.focus = ''
  emit('play', song, expand)
}
function closeList() {
  emit('reset')
  window.scrollTo(0, 0)
}
</script>
<template>
  <div class="home-stage">
    <section
      v-if="current && !searching"
      class="home-wall"
      :class="{ 'reduce-motion': appearance.reduceMotion }"
      aria-label="封面展厅"
      @keydown.left.prevent="keyboardStep($event, -1)"
      @keydown.right.prevent="keyboardStep($event, 1)"
    >
      <div class="discovery-bar">
        <button
          v-if="canLocate"
          class="locate-track"
          aria-label="定位当前曲目"
          :title="'回到 ' + player.song?.title"
          @click="view.focus = ''"
        >
          <LocateFixed :size="17" />
          <span>当前曲目</span>
        </button>

        <button @click="catalog.scrollIntoView()">
          <ListMusic :size="17" />
          全部曲目
        </button>
      </div>
      <div
        v-horizontal-swipe="swipe"
        class="record-strip"
        aria-label="左右滑动或用方向键切换歌曲"
        @pointermove="parallax"
        @pointerleave="parallax"
      >
        <img :key="current.id" class="record-halo" :src="current.cover" draggable="false" alt="" />
        <TransitionGroup name="record">
          <button
            v-for="{ song, offset } in cards"
            :key="song.id"
            class="record"
            :style="{ '--side': Math.sign(offset), '--depth': Math.abs(offset) }"
            :data-depth="Math.abs(offset)"
            :aria-label="offset ? song.title : '播放 ' + song.title"
            :tabindex="offset ? -1 : 0"
            @click="offset ? step(offset) : choose(song, true)"
            @contextmenu.prevent="selected = song"
          >
            <img :src="song.cover" alt="" draggable="false" />
            <span v-if="Math.abs(offset) === 1" class="side-info">
              <strong>{{ song.title }}</strong>
              {{ song.artist }}
            </span>
            <span v-if="!offset" class="record-play"><Play /></span>
          </button>
        </TransitionGroup>
      </div>
      <div class="record-caption">
        <div :key="current.id" aria-live="polite">
          <h1 :title="current.title">{{ current.title }}</h1>
          <p>
            {{ current.artist }}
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
    <p v-else-if="!searching" class="home-empty home-catalog-empty">{{ notice || '暂无曲目' }}</p>
    <section v-if="searching || current" ref="catalog" class="home-results" :aria-label="heading">
      <div class="home-results-heading">
        <h1>{{ heading }}</h1>
        <button v-if="!searching" class="recent-open" @click="recentOpen = true">
          <History :size="17" />
          最近播放
        </button>
        <p v-if="searching" role="status">{{ count }} 首</p>
        <button v-if="count" @click="emit('play', matches[0], false, true)">
          <Play :size="15" />
          {{ hasQuery ? '播放全部结果' : '播放全部' }}
        </button>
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

    <Modal v-if="recentOpen" title="最近播放" @close="recentOpen = false">
      <template #header-actions>
        <button v-if="recentSongs.length" @click="player.clearRecent">清空记录</button>
      </template>
      <p v-if="!recentSongs.length" class="home-empty">还没有播放记录</p>
      <button v-for="song in recentSongs" :key="song.id" class="recent-row" @click="replay(song)">
        <img :src="song.cover" alt="" />
        <span>
          <b>{{ song.title }}</b>
          <small>{{ song.artist }}</small>
        </span>
        <Play :size="16" />
      </button>
    </Modal>
    <TrackActions v-if="selected" :song="selected" @close="selected = null" />
  </div>
</template>
