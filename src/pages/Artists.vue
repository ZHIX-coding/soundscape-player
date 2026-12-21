<script setup>
import { computed, inject, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { ArrowLeft, ChevronRight, Play, Pause, Check, Plus, Mic2 } from 'lucide-vue-next'
import { songs } from '../data/songs'
import { useMusic, usePlayer } from '../stores/music'
import { read, save } from '../persistence'
import { vHorizontalSwipe } from '../horizontalSwipe'
import ArtistRows from '../components/ArtistRows.vue'
import TrackViews from '../components/TrackViews.vue'
import TrackActions from '../components/TrackActions.vue'
import SearchEmpty from '../components/SearchEmpty.vue'

import { featuredArt } from '../data/artistArt'
const router = useRouter()
const rail = ref(null)
const scrollTrack = ref(null)
const draggingRail = ref(false)
const railMetrics = ref({ scrollLeft: 0, scrollWidth: 0, clientWidth: 0 })
let railResize
let dragOrigin = null

function updateRailMetrics() {
  const box = rail.value
  if (!box) return
  railMetrics.value = {
    scrollLeft: box.scrollLeft,
    scrollWidth: box.scrollWidth,
    clientWidth: box.clientWidth,
  }
}

const hasRailOverflow = computed(
  () => railMetrics.value.scrollWidth > railMetrics.value.clientWidth + 4,
)
const thumbRatio = computed(() =>
  hasRailOverflow.value
    ? Math.max(0.14, railMetrics.value.clientWidth / railMetrics.value.scrollWidth)
    : 1,
)
const scrollProgress = computed(() => {
  const max = railMetrics.value.scrollWidth - railMetrics.value.clientWidth
  return max > 0 ? Math.min(1, Math.max(0, railMetrics.value.scrollLeft / max)) : 0
})

function onRailScroll(event) {
  prefs[railKey.value] = event.target.scrollLeft
  updateRailMetrics()
}

function startTrackDrag(event) {
  if (event.button && event.button !== 0) return
  const track = scrollTrack.value
  const box = rail.value
  if (!track || !box || !hasRailOverflow.value) return
  event.preventDefault()
  const rect = track.getBoundingClientRect()
  const thumbPx = rect.width * thumbRatio.value
  const usable = Math.max(1, rect.width - thumbPx)
  const thumbLeft = rect.left + scrollProgress.value * usable
  const hitThumb = event.clientX >= thumbLeft - 4 && event.clientX <= thumbLeft + thumbPx + 4
  if (!hitThumb) {
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left - thumbPx / 2) / usable))
    box.scrollLeft = ratio * (box.scrollWidth - box.clientWidth)
    prefs[railKey.value] = box.scrollLeft
    updateRailMetrics()
  }
  dragOrigin = { startX: event.clientX, startScroll: box.scrollLeft, usable }
  draggingRail.value = true
  track.setPointerCapture?.(event.pointerId)
}

function moveTrackDrag(event) {
  if (!draggingRail.value || !dragOrigin || !rail.value) return
  const box = rail.value
  const deltaRatio = (event.clientX - dragOrigin.startX) / dragOrigin.usable
  box.scrollLeft = dragOrigin.startScroll + deltaRatio * (box.scrollWidth - box.clientWidth)
  prefs[railKey.value] = box.scrollLeft
  updateRailMetrics()
}

function stopTrackDrag() {
  draggingRail.value = false
  dragOrigin = null
}

onBeforeUnmount(() => railResize?.disconnect())

const album = ref('')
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
  if (prefs.followed) prefs.letter = ''
  if (following.value.has(name)) following.value.delete(name)
  else following.value.add(name)
  if (!following.value.size) {
    prefs.personal = false
    prefs.followedRail = 0
  }
  if (!save('followedArtists', [...following.value])) music.notify('关注仅在本次浏览中生效')
}
const collator = new Intl.Collator('zh-CN-u-co-pinyin', { sensitivity: 'base' })
const initials = 'ABCDEFGHJKLMNOPQRSTWXYZ'
const boundaries = [...'阿八嚓哒妸发旮哈击喀垃妈拿噢啪期然撒塌挖昔压匝']
function letter(name) {
  const first = name.trim()[0] || ''
  if (/[a-z]/i.test(first)) return first.toUpperCase()
  if (!/\p{Script=Han}/u.test(first)) return '#'
  return initials[boundaries.findLastIndex((c) => collator.compare(first, c) >= 0)] || '#'
}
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
      letter: letter(name),
      art:
        tracks.find((t) => t.portrait)?.portrait ||
        tracks.find((t) => t.id === featuredArt[name])?.cover ||
        tracks[0].cover,
      link: { name: 'artist', params: { name } },
    }))
    .sort((a, b) => collator.compare(a.name, b.name))
})
const detail = computed(() => artists.value.find((a) => a.name === route.params.name))
const directory = computed(() => {
  const matches = artists.value.filter(
    (a) =>
      (!prefs.letter || query.value || a.letter === prefs.letter) &&
      (!prefs.followed || following.value.has(a.name)) &&
      a.name.toLowerCase().includes(query.value),
  )
  if (prefs.byCount) matches.sort((a, b) => b.tracks.length - a.tracks.length)
  return matches
})
const available = computed(
  () =>
    new Set(
      artists.value
        .filter((a) => !prefs.followed || following.value.has(a.name))
        .map((a) => a.letter),
    ),
)
// Keep the strip stable while a play or follow updates the listening history.
if (!prefs.picks) {
  const recent = player.recent.map((id) => songs.find((t) => t.id === id)?.artist).filter(Boolean)

  prefs.picks = [
    ...new Set([...recent.slice(0, 5), ...following.value, ...Object.keys(featuredArt)]),
  ]
}
const pickNames = prefs.picks
const personalArtists = computed(() =>
  [...following.value]
    .reverse()
    .map((name) => artists.value.find((a) => a.name === name))
    .filter(Boolean),
)
const personal = computed(() => prefs.personal && personalArtists.value.length > 0)
const railKey = computed(() => (personal.value ? 'followedRail' : 'rail'))
function toggleGallery(value) {
  prefs.personal = value
}
const picks = computed(() => {
  if (personal.value) return personalArtists.value
  const map = new Map(artists.value.map((a) => [a.name, a]))
  return [...new Set([...pickNames, ...map.keys()])]
    .map((name) => map.get(name))
    .filter(Boolean)
    .slice(0, 12)
})
watch(
  rail,
  (box, old) => {
    if (old) railResize?.unobserve(old)
    if (!box) return
    box.scrollLeft = prefs[railKey.value]
    if (!railResize && typeof ResizeObserver !== 'undefined') {
      railResize = new ResizeObserver(updateRailMetrics)
    }
    railResize?.observe(box)
    updateRailMetrics()
  },
  { flush: 'post' },
)
watch(
  () => picks.value.length,
  () => nextTick(updateRailMetrics),
)
onBeforeRouteLeave((to) => {
  if (!to.path.startsWith('/artists')) {
    prefs.picks = null
    prefs.rail = 0
    prefs.followedRail = 0
  }
})
function step(delta) {
  const box = rail.value
  if (box)
    box.scrollBy({
      left: delta * (box.children[0].offsetWidth + 16),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
}
async function openArtist(event, artist) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  event.preventDefault()
  const image = event.currentTarget.querySelector('img')
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    router.push(artist.link)
    return
  }
  image.style.viewTransitionName = 'artist-photo'
  const transition = document.startViewTransition(async () => {
    await router.push(artist.link)
    await nextTick()
  })
  transition.finished.finally(() => {
    image.style.viewTransitionName = ''
  })
}
const inSpace = computed(() => route.name === 'artist-tracks')
function openSpace() {
  const go = () =>
    router.push({ name: 'artist-tracks', query: route.query, params: { name: detail.value.name } })
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return go()
  document.startViewTransition(async () => {
    await go()
    await nextTick()
  })
}
const albums = computed(() => {
  const grouped = new Map()
  for (const t of detail.value?.tracks ?? []) {
    const key = t.album || t.cover
    if (!grouped.has(key))
      grouped.set(key, { key, name: t.album || t.title, cover: t.cover, tracks: [] })
    grouped.get(key).tracks.push(t)
  }
  return [...grouped.values()]
})
const popular = computed(() => prefs.ranks.has(route.params.name))
function togglePopular() {
  const name = detail.value.name
  if (popular.value) prefs.ranks.delete(name)
  else
    prefs.ranks.set(
      name,
      new Map(detail.value.tracks.map((t) => [t.id, player.listenCounts[t.id] || 0])),
    )
}
const hasPlays = computed(() => detail.value?.tracks.some((t) => player.listenCounts[t.id]))
const visible = computed(() => {
  const tracks =
    detail.value?.tracks.filter(
      (t) =>
        (!album.value || album.value === (t.album || t.cover)) &&
        [t.title, t.english, t.album].join(' ').toLowerCase().includes(query.value),
    ) ?? []
  const ranks = prefs.ranks.get(route.params.name)
  if (ranks) tracks.sort((a, b) => (ranks.get(b.id) || 0) - (ranks.get(a.id) || 0))
  return tracks
})
const selection = computed(() => detail.value && { ...detail.value, tracks: visible.value })
function matches(artist) {
  return (
    artist.tracks.length === player.queue.length &&
    artist.tracks.every((t, i) => t.id === player.queue[i])
  )
}
function play(artist, track) {
  if (matches(artist) && (!track || player.id === track.id)) player.toggle()
  else
    player.select(
      (track || artist.tracks[0]).id,
      artist.tracks.map((t) => t.id),
    )
}
function showFollowed(value) {
  prefs.followed = value
  prefs.letter = ''
}
function filterLetter(key) {
  prefs.letter = prefs.letter === key ? '' : key
}
watch(query, () => {
  album.value = ''
  prefs.letter = ''
  if (!detail.value && query.value) prefs.followed = false
  window.scrollTo(0, 0)
})
</script>
<template>
  <section
    v-if="inSpace && detail && visible.length"
    class="artist-room"
    :aria-label="detail.name + '的歌曲'"
  >
    <TrackViews
      :key="detail.name"
      :tracks="visible"
      :memory-key="'artist-' + detail.name"
      :artist-art="detail.art"
      back-label="返回歌手主页"
      :play-label="matches(selection) && player.playing ? '暂停播放' : '播放全部'"
      @back="router.push({ ...detail.link, query: route.query })"
      @play="play(selection, $event)"
      @all="play(selection)"
    >
      <div class="artist-page">
        <ArtistRows :tracks="visible" @play="play(selection, $event)" @more="selected = $event" />
      </div>
    </TrackViews>
    <TrackActions v-if="selected" :song="selected" @close="selected = null" />
  </section>
  <section v-else-if="inSpace && detail" class="artist-page">
    <RouterLink data-page-back class="artist-back" :to="{ ...detail.link, query: route.query }">
      <ArrowLeft />
      返回歌手主页
    </RouterLink>
    <SearchEmpty>没有匹配的曲目</SearchEmpty>
  </section>
  <section v-else class="artist-page">
    <RouterLink
      v-if="route.params.name"
      :to="route.query.via === 'search' ? '/library' : '/artists'"
      data-page-back
      class="artist-back"
    >
      <ArrowLeft :size="18" />
      {{ route.query.via === 'search' ? '返回搜索' : '全部歌手' }}
    </RouterLink>
    <p v-if="route.params.name && !detail" class="artist-missing">曲库里找不到这位歌手</p>
    <section v-if="detail" class="artist-hero">
      <img class="wash" :src="detail.art" alt="" />
      <img class="portrait" :src="detail.art" alt="" />
      <div class="artist-info">
        <h1>{{ detail.name }}</h1>
        <div class="artist-actions">
          <button data-compact-action :disabled="!visible.length" @click="play(selection)">
            <Pause v-if="matches(selection) && player.playing" />
            <Play v-else />
            <span class="action-label">
              {{
                matches(selection)
                  ? player.playing
                    ? '暂停播放'
                    : '继续播放'
                  : album || query
                    ? '播放所选'
                    : '播放全部'
              }}
            </span>
          </button>
          <button :aria-pressed="following.has(detail.name)" @click="follow(detail.name)">
            <Check v-if="following.has(detail.name)" />
            <Plus v-else />
            {{ following.has(detail.name) ? '已关注' : '关注' }}
          </button>
        </div>
      </div>
    </section>
    <template v-if="!route.params.name">
      <section v-if="!query && picks.length" class="artist-feature">
        <div class="gallery-tabs" role="group" aria-label="歌手画廊">
          <button :aria-pressed="!personal" @click="toggleGallery(false)">歌手精选</button>
          <button
            v-if="personalArtists.length"
            :aria-pressed="personal"
            @click="toggleGallery(true)"
          >
            我关注的
          </button>
        </div>
        <div
          id="artist-rail"
          ref="rail"
          :key="railKey"
          v-horizontal-swipe="{ step, enabled: () => picks.length > 1 }"
          class="portrait-rail"
          :class="{
            'fade-start': railMetrics.scrollLeft > 2,
            'fade-end':
              railMetrics.scrollLeft + railMetrics.clientWidth < railMetrics.scrollWidth - 2,
          }"
          @scroll="onRailScroll"
          @keydown.left.prevent="step(-1)"
          @keydown.right.prevent="step(1)"
        >
          <article v-for="artist in picks" :key="artist.name">
            <a :href="router.resolve(artist.link).href" @click="openArtist($event, artist)">
              <img :src="artist.art" alt="" draggable="false" />
              <strong>{{ artist.name }}</strong>
            </a>
            <button
              :aria-label="(matches(artist) && player.playing ? '暂停 ' : '播放 ') + artist.name"
              @click="play(artist)"
            >
              <Pause v-if="matches(artist) && player.playing" />
              <Play v-else />
            </button>
          </article>
        </div>
        <div
          v-if="hasRailOverflow"
          ref="scrollTrack"
          class="rail-scrollbar"
          :class="{ dragging: draggingRail }"
          role="scrollbar"
          aria-controls="artist-rail"
          aria-orientation="horizontal"
          tabindex="0"
          aria-label="左右拖动浏览歌手画廊"
          :aria-valuenow="Math.round(scrollProgress * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
          :style="{
            '--thumb-width': thumbRatio * 100 + '%',
            '--thumb-left': scrollProgress * (1 - thumbRatio) * 100 + '%',
          }"
          @keydown.left.prevent="step(-1)"
          @keydown.right.prevent="step(1)"
          @pointerdown="startTrackDrag"
          @pointermove="moveTrackDrag"
          @pointerup="stopTrackDrag"
          @pointercancel="stopTrackDrag"
          @lostpointercapture="stopTrackDrag"
        >
          <div class="rail-scrollbar-track">
            <span class="rail-scrollbar-thumb"></span>
          </div>
        </div>
      </section>
      <header class="artist-heading">
        <h2>
          {{ query ? '搜索结果' : '歌手' }}
          <small>{{ directory.length }}</small>
        </h2>
        <div class="artist-tabs">
          <button :aria-pressed="!prefs.followed" @click="showFollowed(false)">全部</button>
          <button :aria-pressed="prefs.followed" @click="showFollowed(true)">已关注</button>
        </div>
        <select v-model="prefs.byCount" aria-label="歌手排序">
          <option :value="false">按名称</option>
          <option :value="true">按曲目数</option>
        </select>
      </header>
      <nav v-if="!query && available.size" class="letters" aria-label="按首字母筛选">
        <button
          v-for="key in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'"
          :key="key"
          :disabled="!available.has(key)"
          :aria-pressed="prefs.letter === key"
          @click="filterLetter(key)"
        >
          {{ key }}
        </button>
      </nav>
      <div class="artist-directory">
        <article v-for="artist in directory" :key="artist.name">
          <a :href="router.resolve(artist.link).href" @click="openArtist($event, artist)">
            <span class="artist-sleeve"><img :src="artist.art" alt="" loading="lazy" /></span>
            <span>
              <b>{{ artist.name }}</b>
              <small>{{ artist.tracks.length }} 首</small>
            </span>
          </a>
          <button
            class="quick-play"
            :aria-label="(matches(artist) && player.playing ? '暂停 ' : '播放 ') + artist.name"
            @click="play(artist)"
          >
            <Pause v-if="matches(artist) && player.playing" />
            <Play v-else />
          </button>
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
        <button v-if="prefs.followed" @click="showFollowed(false)">查看全部歌手</button>
      </div>
    </template>
    <template v-if="detail">
      <header class="artist-heading">
        <h2>
          {{ query ? '搜索结果' : album ? '所选作品' : '歌曲' }}
          <small>{{ visible.length }}</small>
        </h2>
        <button v-if="album" @click="album = ''">显示全部</button>
        <button v-if="hasPlays" :aria-pressed="popular" @click="togglePopular">
          {{ popular ? '恢复原序' : '常听优先' }}
        </button>
        <button v-if="!query && !album" class="see-tracks" @click="openSpace">
          查看全部
          <ChevronRight :size="16" />
        </button>
      </header>
      <ArtistRows
        :tracks="query || album ? visible : visible.slice(0, 4)"
        @play="play(selection, $event)"
        @more="selected = $event"
      />
      <div v-if="!query && albums.length > 1" class="releases">
        <h2>{{ detail.tracks.every((t) => t.album) ? '专辑' : '作品封面' }}</h2>
        <div>
          <button
            v-for="record in albums"
            :key="record.key"
            :aria-pressed="album === record.key"
            @click="album = album === record.key ? '' : record.key"
          >
            <img :src="record.cover" alt="" />
            <b>
              {{
                record.tracks.length > 1 && !record.tracks[0].album
                  ? record.tracks.length + ' 首曲目'
                  : record.name
              }}
            </b>
          </button>
        </div>
      </div>
      <SearchEmpty v-if="!visible.length">没有匹配的曲目</SearchEmpty>
      <TrackActions v-if="selected" :song="selected" @close="selected = null" />
    </template>
  </section>
</template>
<style src="../artists.css"></style>
