<script setup>
import { computed, inject, ref, toRefs } from 'vue'
import { useRouter } from 'vue-router'
import { SlidersHorizontal, Upload } from 'lucide-vue-next'
import ImportTrack from '../components/ImportTrack.vue'
import DiscoveryGallery from '../components/DiscoveryGallery.vue'
import Modal from '../components/Modal.vue'
import TrackWall from '../components/TrackWall.vue'
import { songs } from '../data/songs'
import { catalogNotice } from '../data/remote'
import { usePlayer } from '../stores/music'

const props = defineProps({ local: Boolean })
const router = useRouter()
const player = usePlayer()
const search = inject('search')
const importing = ref(false)
const filterOpen = ref(false)
const { genre, order } = props.local
  ? { genre: ref(''), order: ref('') }
  : toRefs(inject('filters'))
const catalog = computed(() => songs.filter((song) => song.id.startsWith('local-') === props.local))
const genres = computed(() => [...new Set(catalog.value.map((song) => song.genre))].filter(Boolean))
const tracks = computed(() => {
  const result = catalog.value.filter((song) => !genre.value || song.genre === genre.value)
  if (order.value === 'title') result.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
  if (order.value === 'duration') result.sort((a, b) => a.duration - b.duration)
  return result
})
const searchTerms = computed(() => search.value.trim().toLowerCase().split(/\s+/).filter(Boolean))
const matches = computed(() =>
  tracks.value.filter((song) => {
    if (!searchTerms.value.length) return true
    const text = [song.title, song.artist, song.english, song.album, song.genre]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return searchTerms.value.every((term) => text.includes(term))
  }),
)
const playerRoute = { path: '/player', query: { from: '/library' } }

function resetFilters() {
  genre.value = ''
  order.value = ''
}

function resetGallery() {
  resetFilters()
  search.value = ''
}

function openTrack(song) {
  if (
    player.id === song.id &&
    ((!searchTerms.value.length && !genre.value && !order.value) ||
      (player.queue.length === matches.value.length &&
        matches.value.every((s, i) => s.id === player.queue[i])))
  ) {
    if (!player.playing) player.toggle()
  } else
    player.select(
      song.id,
      matches.value.map((track) => track.id),
    )
  router.push(playerRoute)
}
</script>

<template>
  <template v-if="local">
    <TrackWall label="本地" :tracks="tracks" :view-key="genre + ':' + order">
      <template #actions>
        <button
          v-if="catalog.length"
          class="icon pill"
          aria-label="筛选与排序"
          title="筛选与排序"
          @click="filterOpen = true"
        >
          <SlidersHorizontal />
        </button>
        <button v-if="catalog.length" class="pill" @click="importing = true">
          <Upload />
          导入歌曲
        </button>
      </template>
      <template #empty>
        <div class="local-start">
          <Upload :size="34" />
          <h2>添加本地音乐</h2>
          <p>选择音频文件，也可以一起导入封面和歌词。</p>
          <button class="pill" @click="importing = true">导入歌曲</button>
        </div>
      </template>
    </TrackWall>
    <Modal v-if="filterOpen" title="筛选与排序" @close="filterOpen = false">
      <label v-if="genres.length > 1">
        风格
        <select v-model="genre">
          <option value="">全部</option>
          <option v-for="name in genres" :key="name">{{ name }}</option>
        </select>
      </label>
      <label>
        排序
        <select v-model="order">
          <option value="">默认</option>
          <option value="title">曲名</option>
          <option value="duration">时长</option>
        </select>
      </label>
    </Modal>
    <ImportTrack v-if="importing" @close="importing = false" @imported="search = ''" />
  </template>
  <section v-else class="home-gallery" aria-label="Soundscape 曲库">
    <DiscoveryGallery
      :matches="matches"
      :searching="searchTerms.length > 0 || !!genre || !!order"
      :heading="searchTerms.length ? '搜索结果' : genre || '全部曲目'"
      :notice="catalogNotice"
      @reset="resetGallery"
      @play="openTrack"
    />
  </section>
</template>
