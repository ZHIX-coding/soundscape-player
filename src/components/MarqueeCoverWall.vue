<script setup>
import { computed, shallowRef, watch } from 'vue'
import { Play } from 'lucide-vue-next'

const props = defineProps({
  tracks: { type: Array, required: true },
  matches: { type: Array, required: true },
  searching: Boolean,
  heading: { type: String, default: '搜索结果' },
  currentId: { type: String, default: '' },
  playing: Boolean,
  shuffleKey: { type: Number, default: 0 },
  notice: { type: String, default: '' },
})
const emit = defineEmits(['play', 'reset'])

const rowPacing = [
  { secondsPerCover: 11.2, start: 0.08 },
  { secondsPerCover: 11.2, start: 0.41 },
  { secondsPerCover: 11.2, start: 0.75 },
]
const rows = shallowRef([])
// Keep the shuffled slots stable when several tracks share an album cover.
const visibleRows = computed(() => {
  const current = props.tracks.find((song) => song.id === props.currentId)
  if (!current) return rows.value
  return rows.value.map((row) => ({
    ...row,
    cycle: row.cycle.map((song) => (song.cover === current.cover ? current : song)),
  }))
})

function arrangeRows(tracks) {
  const artwork = new Map()
  for (const song of tracks) {
    if (!artwork.has(song.cover)) artwork.set(song.cover, song)
  }
  const unique = [...artwork.values()]
  if (!unique.length) return []

  for (let i = unique.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const song = unique[i]
    unique[i] = unique[j]
    unique[j] = song
  }

  const groups = rowPacing.map(() => [])
  unique.forEach((song, index) => groups[index % groups.length].push(song))
  return groups.map((group, index) => {
    const pattern = group.length > 1 ? group : [unique[index % unique.length]]
    if (pattern.length === 1 && unique.length > 1) {
      pattern.push(unique[(index + 1) % unique.length])
    }
    // Repeat whole patterns so short rows span the viewport with an even seam.
    const length = Math.ceil(12 / pattern.length) * pattern.length
    const { secondsPerCover, start } = rowPacing[index]
    return {
      originals: Math.max(1, group.length),
      cycle: Array.from({ length }, (_, i) => pattern[i % pattern.length]),
      style: {
        '--period': `${length * secondsPerCover}s`,
        '--row-phase': -start,
      },
    }
  })
}

watch(
  [() => props.tracks, () => props.shuffleKey],
  ([tracks]) => {
    rows.value = arrangeRows(tracks)
  },
  { immediate: true },
)

function revealCover(event) {
  if (event.target.matches(':focus-visible')) {
    event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

function restoreMarquee(event) {
  if (
    !event.currentTarget.contains(event.relatedTarget) &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    event.currentTarget.scrollLeft = 0
}
</script>

<template>
  <div class="home-stage">
    <Transition name="home-surface" mode="out-in">
      <section v-if="searching" class="home-results" :aria-label="heading">
        <div class="home-results-heading">
          <h1>{{ heading }}</h1>
          <p role="status">{{ matches.length }} 首匹配曲目</p>
          <button type="button" @click="emit('reset')">重置全部</button>
        </div>
        <div v-if="matches.length" class="home-results-grid">
          <button
            v-for="song in matches"
            :key="song.id"
            class="home-result"
            :aria-current="song.id === currentId ? 'true' : undefined"
            type="button"
            @click="emit('play', song)"
          >
            <img :src="song.cover" alt="" loading="lazy" decoding="async" />
            <span class="home-result-title">{{ song.title }}</span>
            <span class="home-result-artist">{{ song.artist }}</span>
          </button>
        </div>
        <p v-else class="home-empty">没有找到匹配的曲目，试试其他歌名或歌手。</p>
      </section>
      <div
        v-else-if="tracks.length"
        :key="'wall-' + shuffleKey"
        class="home-wall"
        :inert="searching"
      >
        <div
          v-for="(row, index) in visibleRows"
          :key="index"
          class="home-marquee-row"
          :style="row.style"
          role="group"
          :aria-label="'第 ' + (index + 1) + ' 行封面'"
          @focusin="revealCover"
          @focusout="restoreMarquee"
        >
          <div class="home-marquee-track">
            <div
              v-for="copy in 2"
              :key="copy"
              class="home-marquee-set"
              :aria-hidden="copy === 2 ? 'true' : undefined"
            >
              <button
                v-for="(song, slot) in row.cycle"
                :key="slot"
                class="home-cover"
                :aria-current="song.id === currentId ? 'true' : undefined"
                :class="{ 'home-cover-repeat': slot >= row.originals }"
                type="button"
                :tabindex="copy === 2 || slot >= row.originals ? -1 : undefined"
                :aria-hidden="slot >= row.originals ? 'true' : undefined"
                :aria-label="'播放 ' + song.artist + ' — ' + song.title"
                @click="emit('play', song)"
              >
                <img
                  :src="song.cover"
                  alt=""
                  :loading="slot < 10 ? 'eager' : 'lazy'"
                  decoding="async"
                  draggable="false"
                />
                <span
                  v-if="song.id === currentId"
                  class="home-equalizer"
                  :class="{ playing }"
                  aria-hidden="true"
                >
                  <i />
                  <i />
                  <i />
                </span>
                <span class="home-cover-label">{{ song.artist }} — {{ song.title }}</span>
                <span class="home-cover-play" aria-hidden="true"><Play /></span>
              </button>
            </div>
          </div>
        </div>
      </div>
      <p v-else class="home-empty home-catalog-empty" role="status">{{ notice || '暂无曲目' }}</p>
    </Transition>
  </div>
</template>
