<script setup>
import { computed, inject, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, Play, Pause, ListPlus, ChevronRight } from 'lucide-vue-next'
import { songs } from '../data/songs'
import { releasesFor } from '../data/releases'
import { useMusic, usePlayer } from '../stores/music'
import { findTracks } from '../search'
import ArtistRows from '../components/ArtistRows.vue'
import TrackActions from '../components/TrackActions.vue'
import ReleaseShelf from '../components/ReleaseShelf.vue'
import SearchEmpty from '../components/SearchEmpty.vue'
const route = useRoute()
const search = inject('search')
const music = useMusic()
const player = usePlayer()
const selected = ref(null)
const artist = computed(() => route.params.name)
const records = computed(() => releasesFor(songs.filter((t) => t.artist === artist.value)))
const record = computed(() => records.value.find((r) => r.name === route.params.album))
const others = computed(() => records.value.filter((r) => r !== record.value))
const tracks = computed(() => record.value?.tracks ?? [])
const duration = computed(() => Math.round(tracks.value.reduce((n, t) => n + t.duration, 0) / 60))
const visible = computed(() =>
  search.value.trim() ? findTracks(tracks.value, search.value, true) : tracks.value,
)
const ids = computed(() => tracks.value.map((t) => t.id))
const current = computed(
  () =>
    ids.value.length === player.queue.length && ids.value.every((id, i) => id === player.queue[i]),
)
const link = computed(() => ({ name: 'artist', params: { name: artist.value } }))
function play(track) {
  if (current.value && (!track || player.id === track.id)) player.toggle()
  else player.select(track?.id ?? ids.value[0], ids.value, '专辑 · ' + record.value.name)
}
function enqueue() {
  const n = player.enqueueMany(ids.value)
  music.notify(n ? '已加入 ' + n + ' 首歌曲' : '歌曲已在队列中')
}
</script>
<template>
  <section class="artist-page album-page">
    <RouterLink class="artist-back" data-page-back :to="link">
      <ArrowLeft />
      {{ artist }}
    </RouterLink>
    <template v-if="record">
      <header class="release-hero">
        <img class="release-wash" :src="record.cover" alt="" />
        <img class="release-cover" :src="record.cover" :alt="record.name" />
        <div class="release-info">
          <RouterLink :to="link">
            <img v-if="tracks[0].portrait" :src="tracks[0].portrait" alt="" />
            {{ artist }}
            <ChevronRight />
          </RouterLink>
          <h1>{{ record.name }}</h1>
          <p>
            曲库收录 {{ tracks.length }} 首
            <template v-if="duration">· 约 {{ duration }} 分钟</template>
          </p>
          <div class="artist-actions">
            <button @click="play()">
              <Pause v-if="current && player.playing" />
              <Play v-else />
              {{ current && player.playing ? '暂停播放' : current ? '继续播放' : '播放全部' }}
            </button>
            <button @click="enqueue">
              <ListPlus />
              加入队列
            </button>
          </div>
        </div>
      </header>
      <ArtistRows v-if="visible.length" :tracks="visible" @play="play" @more="selected = $event" />
      <SearchEmpty v-else>专辑内没有匹配的曲目</SearchEmpty>
      <ReleaseShelf v-if="!search && others.length" title="更多作品" :records="others" />
      <TrackActions v-if="selected" :song="selected" @close="selected = null" />
    </template>
    <p v-else class="artist-missing">当前曲库里找不到这张专辑</p>
  </section>
</template>
<style scoped>
.release-hero {
  isolation: isolate;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: clamp(28px, 5vw, 78px);
  padding: clamp(26px, 4vw, 56px);
  border-radius: 22px;
  background: #232120;
  color: white;
  margin-bottom: 24px;
}
.release-hero .release-wash {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -1;
  filter: blur(48px) saturate(0.86);
  opacity: 0.68;
  transform: scale(1.18);
}
.release-hero:before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  background: linear-gradient(110deg, #0e0d120d, #100f166e 46%, #100f16ad);
  pointer-events: none;
}
.release-hero .release-cover {
  position: relative;
  flex: none;
  width: clamp(180px, 21vw, 290px);
  aspect-ratio: 1;
  height: auto;
  border-radius: 8px;
  box-shadow: 0 18px 38px -9px #0e09148a;
}
.release-info {
  position: relative;
  min-width: 0;
}
.release-info a {
  display: inline-flex;
  gap: 9px;
  align-items: center;
  font-size: 15px;
}
.release-info a img {
  width: 30px;
  height: 30px;
  border-radius: 50%;
}
.release-info h1 {
  margin: 16px 0 10px;
  font-size: clamp(30px, 4.1vw, 64px);
  line-height: 1.06;
  letter-spacing: -0.043em;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.release-info p {
  font-size: 14px;
  color: #ffffffcf;
}
@media (max-width: 680px) {
  .release-hero {
    flex-direction: column;
    text-align: center;
    gap: 20px;
    padding: 24px 12px;
    background: #16151a;
  }
  .release-hero .release-cover {
    width: min(50vw, 210px);
  }
  .release-info h1 {
    font-size: clamp(22px, 6.8vw, 32px);
    margin: 10px 0;
  }
  .release-info .artist-actions {
    justify-content: center;
    flex-wrap: wrap;
  }
  .release-info .artist-actions button {
    padding-inline: 12px;
  }
}
</style>
