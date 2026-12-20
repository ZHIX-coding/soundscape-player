<script setup>
import { computed, inject, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ArrowLeft,
  ArrowUpRight,
  Heart,
  Play,
  Pause,
  MoreHorizontal,
  Check,
  Plus,
  Mic2,
} from 'lucide-vue-next'
import { songs } from '../data/songs'
import { useMusic, usePlayer } from '../stores/music'
import { read, save, time } from '../persistence'
import { vHorizontalSwipe } from '../horizontalSwipe'
import TrackActions from '../components/TrackActions.vue'
import SearchEmpty from '../components/SearchEmpty.vue'

const route = useRoute()
const music = useMusic()
const player = usePlayer()
const search = inject('search')
const prefs = inject('artistView')
const query = computed(() => search.value.trim().toLowerCase())
const selected = ref(null)
const saved = read('followedArtists', [])
const following = ref(new Set(Array.isArray(saved) ? saved : []))
function follow(name) {
  if (following.value.has(name)) following.value.delete(name)
  else following.value.add(name)
  if (!save('followedArtists', [...following.value])) music.notify('关注仅在本次浏览中生效')
}
const collator = new Intl.Collator('zh-CN-u-co-pinyin', { sensitivity: 'base' })
const artists = computed(() => {
  const map = new Map()
  for (const song of songs) {
    if (!map.has(song.artist)) map.set(song.artist, [])
    map.get(song.artist).push(song)
  }
  return [...map]
    .map(([name, tracks]) => ({
      name,
      tracks,
      art: [...new Set(tracks.map((s) => s.cover).filter(Boolean))].slice(0, 3),
      link: { name: 'artist', params: { name } },
    }))
    .sort((a, b) => collator.compare(a.name, b.name))
})
const detail = computed(() => artists.value.find((a) => a.name === route.params.name))
const directory = computed(() => {
  const matches = artists.value.filter(
    (a) =>
      (!prefs.followed || following.value.has(a.name)) &&
      a.name.toLowerCase().includes(query.value),
  )
  if (prefs.byCount) matches.sort((a, b) => b.tracks.length - a.tracks.length)
  return matches
})
const picks = computed(() =>
  [...artists.value].sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 6),
)
const featured = computed(
  () =>
    detail.value ||
    (!query.value &&
      !prefs.followed &&
      !route.params.name &&
      picks.value[prefs.slide % picks.value.length]),
)
function step(delta) {
  const n = picks.value.length
  if (n) prefs.slide = (prefs.slide + delta + n) % n
}
const visible = computed(
  () =>
    detail.value?.tracks.filter((t) =>
      [t.title, t.english].join(' ').toLowerCase().includes(query.value),
    ) ?? [],
)
const queueMatches = computed(
  () =>
    featured.value?.tracks.length === player.queue.length &&
    featured.value?.tracks.every((t, i) => t.id === player.queue[i]),
)
function play(track) {
  const artist = featured.value
  if (!artist) return
  if (queueMatches.value && (!track || player.id === track.id)) player.toggle()
  else
    player.select(
      (track || artist.tracks[0]).id,
      artist.tracks.map((t) => t.id),
    )
}
watch(query, () => {
  if (!detail.value && query.value) prefs.followed = false
  window.scrollTo(0, 0)
})
</script>
<template>
  <section class="artist-page">
    <RouterLink v-if="route.params.name" to="/artists" class="artist-back">
      <ArrowLeft :size="18" />
      全部歌手
    </RouterLink>
    <p v-if="route.params.name && !detail" class="artist-missing">曲库里找不到这位歌手</p>
    <div
      v-if="featured"
      v-horizontal-swipe="{ step, enabled: () => !detail && picks.length > 1 }"
      class="artist-feature"
    >
      <img
        :key="'wash-' + featured.name"
        class="artist-wash"
        :src="featured.art[0]"
        alt=""
        draggable="false"
      />
      <div class="artist-info">
        <small>
          {{ detail ? '歌手' : '歌手精选' }}
          <i />
          {{ featured.tracks.length }} 首
        </small>
        <h1 v-if="detail">{{ featured.name }}</h1>
        <RouterLink v-else :to="featured.link" class="feature-name">
          {{ featured.name }}
          <ArrowUpRight />
        </RouterLink>
        <div class="artist-actions">
          <button @click="play()">
            <Pause v-if="queueMatches && player.playing" />
            <Play v-else />
            {{
              queueMatches && player.playing ? '暂停播放' : queueMatches ? '继续播放' : '播放全部'
            }}
          </button>
          <button :aria-pressed="following.has(featured.name)" @click="follow(featured.name)">
            <Check v-if="following.has(featured.name)" />
            <Plus v-else />
            {{ following.has(featured.name) ? '已关注' : '关注' }}
          </button>
        </div>
      </div>
      <component
        :is="detail ? 'div' : 'RouterLink'"
        :key="featured.name"
        :to="detail ? undefined : featured.link"
        class="artist-stack"
        :aria-label="featured.name + ' 的作品'"
      >
        <img
          v-for="(cover, i) in featured.art"
          :key="cover"
          :src="cover"
          :style="{ '--i': i }"
          alt=""
          draggable="false"
        />
      </component>
      <div v-if="!detail" class="artist-dots">
        <button
          v-for="(item, i) in picks"
          :key="item.name"
          :aria-pressed="item === featured"
          :aria-label="'展示 ' + item.name"
          @click="prefs.slide = i"
        >
          <span />
        </button>
      </div>
    </div>
    <template v-if="!route.params.name">
      <header class="artist-heading">
        <h2>
          {{ query ? '搜索结果' : '歌手' }}
          <small>{{ directory.length }}</small>
        </h2>
        <div class="artist-tabs">
          <button :aria-pressed="!prefs.followed" @click="prefs.followed = false">全部</button>
          <button :aria-pressed="prefs.followed" @click="prefs.followed = true">已关注</button>
        </div>
        <select v-model="prefs.byCount" aria-label="歌手排序">
          <option :value="false">按名称</option>
          <option :value="true">按曲目数</option>
        </select>
      </header>
      <div class="artist-directory">
        <article v-for="artist in directory" :key="artist.name">
          <RouterLink :to="artist.link">
            <span class="artist-sleeve"><img :src="artist.art[0]" alt="" loading="lazy" /></span>
            <span>
              <b>{{ artist.name }}</b>
              <small>{{ artist.tracks.length }} 首</small>
            </span>
          </RouterLink>
          <button
            :aria-label="(following.has(artist.name) ? '取消关注 ' : '关注 ') + artist.name"
            :aria-pressed="following.has(artist.name)"
            @click="follow(artist.name)"
          >
            <Check v-if="following.has(artist.name)" />
            <Plus v-else />
          </button>
        </article>
      </div>
      <SearchEmpty v-if="!directory.length && query">没有匹配的歌手</SearchEmpty>
      <div v-else-if="!directory.length" class="artist-missing">
        <Mic2 />
        <p>{{ prefs.followed ? '关注歌手后，可以在这里快速找到他们。' : '曲库暂无歌手' }}</p>
        <button v-if="prefs.followed" @click="prefs.followed = false">查看全部歌手</button>
      </div>
    </template>
    <template v-if="detail">
      <header class="artist-heading">
        <h2>
          {{ query ? '搜索结果' : '全部曲目' }}
          <small>{{ visible.length }}</small>
        </h2>
      </header>
      <div
        v-for="(song, i) in visible"
        :key="song.id"
        class="artist-song"
        :class="{ active: song.id === player.id }"
      >
        <button class="artist-choose" @click="play(song)">
          <small>{{ String(i + 1).padStart(2, '0') }}</small>
          <img :src="song.cover" alt="" />
          <b>{{ song.title }}</b>
          <time>{{ time(song.duration) }}</time>
        </button>
        <button
          :aria-label="'收藏 ' + song.title"
          :aria-pressed="music.favorites.includes(song.id)"
          @click="music.favorite(song.id)"
        >
          <Heart />
        </button>
        <button :aria-label="song.title + ' 更多操作'" @click="selected = song">
          <MoreHorizontal />
        </button>
      </div>
      <SearchEmpty v-if="!visible.length">没有匹配的曲目</SearchEmpty>
      <TrackActions v-if="selected" :song="selected" @close="selected = null" />
    </template>
  </section>
</template>
<style scoped src="../artists.css"></style>
