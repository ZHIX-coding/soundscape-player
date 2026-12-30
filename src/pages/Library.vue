<script setup>
import { computed, inject, toRefs, watch } from 'vue'
import { useRouter } from 'vue-router'
import DiscoveryGallery from '../components/DiscoveryGallery.vue'
import { findTracks } from '../search'
import { songs } from '../data/songs'
import { catalogNotice } from '../data/remote'
import { useSearchHistory } from '../stores/searchHistory'
import { usePlayer } from '../stores/music'

const router = useRouter()
const player = usePlayer()
const history = useSearchHistory()
const search = inject('search')
const { genre, order } = toRefs(inject('filters'))
const catalog = computed(() => songs.filter((song) => !song.id.startsWith('local-')))
const tracks = computed(() => {
  const result = catalog.value.filter((song) => !genre.value || song.genre === genre.value)
  if (order.value === 'plays')
    result.sort(
      (a, b) => (Number(player.listenCounts[b.id]) || 0) - (Number(player.listenCounts[a.id]) || 0),
    )
  if (order.value === 'title') result.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
  if (order.value === 'duration') result.sort((a, b) => a.duration - b.duration)
  return result
})
const hasQuery = computed(() => Boolean(search.value.trim()))
const matches = computed(() => findTracks(tracks.value, search.value, !!order.value))
watch([search, genre, order], () => window.scrollTo(0, 0))
const playerRoute = { path: '/player', query: { from: '/library' } }

function resetFilters() {
  genre.value = ''
  order.value = ''
}

function resetGallery() {
  resetFilters()
  search.value = ''
}

function openTrack(song, expand = false, all = false) {
  const searching = hasQuery.value
  if (searching) history.remember(search.value)
  if (all)
    player.select(
      song.id,
      matches.value.map((track) => track.id),
      searching ? '搜索 · ' + search.value : '发现',
    )
  else if (searching) player.previewTrack(song.id)
  else player.playFromList(song.id, tracks.value, { source: '发现', expand })
  if (expand) router.push(playerRoute)
}
</script>

<template>
  <section class="home-gallery" aria-label="Soundscape 曲库">
    <DiscoveryGallery
      :matches="matches"
      :has-query="hasQuery"
      :filtered="!!genre || !!order"
      :searching="hasQuery || !!genre || !!order"
      :heading="hasQuery ? '搜索结果' : genre || '全部曲目'"
      :notice="catalogNotice"
      @reset="resetGallery"
      @play="openTrack"
    />
  </section>
</template>
