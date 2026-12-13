<script setup>
import { computed, inject, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import {
  ArrowUpRight,
  Disc3,
  Heart,
  ListMinus,
  ListPlus,
  Maximize2,
  PanelsTopLeft,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-vue-next'
import CollectionShelf from '../components/CollectionShelf.vue'
import CollectionTrackList from '../components/CollectionTrackList.vue'
import Modal from '../components/Modal.vue'
import PlaylistForm from '../components/PlaylistForm.vue'
import { queueLocation } from '../browseOrigin'
import { songs } from '../data/songs'
import { useMusic, usePlayer } from '../stores/music'
import '../collection-gallery.css'

const music = useMusic()
const player = usePlayer()
const search = inject('search')
const field = useTemplateRef('field')
const activeId = ref('favorites')
const panel = ref('')
const pendingTrack = ref(null)
const pickerSearch = ref('')
const pickerFeedback = ref('')
const playerRoute = { path: '/player', query: { from: '/my' } }
const normalize = (value) => value.trim().toLowerCase()
const query = computed(() => normalize(search.value))
const trackMatches = (song, value) =>
  [song.title, song.artist, song.english, song.album]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(value)

const catalog = computed(() => new Map(songs.map((song) => [song.id, song])))
const resolveTracks = (ids) => ids.map((id) => catalog.value.get(id)).filter(Boolean)
const collections = computed(() => [
  { id: 'favorites', name: '我喜欢的音乐', tracks: resolveTracks(music.favorites) },
  ...music.lists.map((list) => ({ ...list, tracks: resolveTracks(list.songIds) })),
])
const active = computed(
  () => collections.value.find((item) => item.id === activeId.value) ?? collections.value[0],
)
const list = computed(() => music.lists.find((item) => item.id === active.value.id))
const playingCollection = computed(
  () =>
    player.playing &&
    active.value.tracks.length === player.queue.length &&
    active.value.tracks.every((track, index) => track.id === player.queue[index]),
)
const visibleTracks = computed(() =>
  query.value
    ? active.value.tracks.filter((song) => trackMatches(song, query.value))
    : active.value.tracks,
)
const favorites = computed(() => new Set(music.favorites))
const pickerTracks = computed(() =>
  songs.filter((song) => trackMatches(song, normalize(pickerSearch.value))),
)

function focusSearch(event) {
  if (
    event.key !== '/' ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    panel.value ||
    event.target.closest?.('input, textarea, select, [contenteditable]')
  )
    return
  event.preventDefault()
  field.value.focus()
}

onMounted(() => window.addEventListener('keydown', focusSearch))
onUnmounted(() => window.removeEventListener('keydown', focusSearch))

function clearSearch() {
  search.value = ''
  field.value.focus()
}

function play(id) {
  player.select(
    id,
    active.value.tracks.map((song) => song.id),
  )
}

function favorite(id) {
  music.favorite(id)
  music.notify(favorites.value.has(id) ? '已收藏曲目' : '已取消收藏')
}

function closePanel() {
  panel.value = ''
  pendingTrack.value = null
  pickerSearch.value = ''
  pickerFeedback.value = ''
}

function saved(id) {
  if (pendingTrack.value) music.add(id, pendingTrack.value.id)
  search.value = ''
  activeId.value = id
}

function addTrack(song) {
  music.add(list.value.id, song.id)
  pickerFeedback.value = `已添加「${song.title}」`
}

function openDestinations(track) {
  pendingTrack.value = track
  panel.value = 'destinations'
}

function addTo(id) {
  music.add(id, pendingTrack.value.id)
  closePanel()
}

function removeTrack(id) {
  list.value.songIds = list.value.songIds.filter((songId) => songId !== id)
  music.notify('已从歌单移除')
}

function deleteList() {
  const id = list.value.id
  music.lists = music.lists.filter((item) => item.id !== id)
  search.value = ''
  activeId.value = 'favorites'
  closePanel()
  music.notify('已删除歌单')
}
</script>

<template>
  <div class="collection-gallery">
    <header class="home-topbar collection-topbar">
      <RouterLink class="home-logo" to="/library" aria-label="Soundscape 首页">
        <img src="../assets/soundscape-logo.png" width="600" height="160" alt="" />
      </RouterLink>
      <form class="home-search" role="search" @submit.prevent>
        <Search aria-hidden="true" />
        <input
          ref="field"
          v-model="search"
          type="search"
          placeholder="搜索当前曲目"
          aria-label="搜索当前歌单的曲目"
          aria-keyshortcuts="/"
          autocomplete="off"
          @keydown.esc.prevent="clearSearch"
        />
        <button v-if="search" type="button" aria-label="清除搜索" @click="clearSearch">
          <X aria-hidden="true" />
        </button>
      </form>
      <nav class="home-topbar-actions" aria-label="主导航">
        <RouterLink class="home-nav-link" to="/artists">歌手</RouterLink>
        <RouterLink class="home-nav-link" to="/my">歌单</RouterLink>
        <RouterLink class="home-nav-link" to="/local">本地</RouterLink>
        <RouterLink
          class="home-nav-icon"
          :to="queueLocation('/my')"
          aria-label="拼图"
          title="拼图"
        >
          <PanelsTopLeft aria-hidden="true" />
        </RouterLink>
      </nav>
    </header>

    <div class="collection-content">
      <section aria-labelledby="collection-title">
        <CollectionShelf
          :collections="collections"
          :active-id="active.id"
          :playing="playingCollection"
          @select="activeId = $event"
        />
        <header class="collection-focus">
          <div aria-live="polite" aria-atomic="true">
            <h1 id="collection-title">{{ active.name }}</h1>
            <p v-if="list?.description">{{ list.description }}</p>
          </div>
          <div class="collection-tools">
            <button
              type="button"
              class="collection-button collection-primary"
              :disabled="!active.tracks.length"
              @click="play(active.tracks[0].id)"
            >
              <Play aria-hidden="true" />
              播放全部
            </button>
            <button type="button" class="collection-button" @click="panel = 'create'">
              <Plus aria-hidden="true" />
              新建歌单
            </button>
            <button v-if="list" type="button" class="collection-button" @click="panel = 'tracks'">
              <ListPlus aria-hidden="true" />
              添加曲目
            </button>
            <button
              v-if="list"
              type="button"
              class="collection-icon"
              aria-label="编辑歌单"
              title="编辑歌单"
              @click="panel = 'edit'"
            >
              <Pencil aria-hidden="true" />
            </button>
            <button
              v-if="list"
              type="button"
              class="collection-icon"
              aria-label="删除歌单"
              title="删除歌单"
              @click="panel = 'delete'"
            >
              <Trash2 aria-hidden="true" />
            </button>
          </div>
        </header>
      </section>

      <section class="collection-track-panel" aria-label="曲目">
        <CollectionTrackList
          v-if="visibleTracks.length"
          :key="active.id"
          :tracks="visibleTracks"
          :current-id="player.id"
          :playing="player.playing"
          @play="play"
        >
          <template #heart="{ track }">
            <button
              type="button"
              class="collection-icon collection-heart"
              :aria-pressed="favorites.has(track.id)"
              :aria-label="favorites.has(track.id) ? '取消收藏' : '收藏曲目'"
              :title="favorites.has(track.id) ? '取消收藏' : '收藏曲目'"
              @click="favorite(track.id)"
            >
              <Heart aria-hidden="true" />
            </button>
          </template>
          <template #actions="{ track }">
            <button
              type="button"
              class="collection-icon"
              aria-label="加入歌单"
              title="加入歌单"
              @click="openDestinations(track)"
            >
              <ListPlus aria-hidden="true" />
            </button>
            <button
              v-if="list"
              type="button"
              class="collection-icon"
              aria-label="从当前歌单移除"
              title="从当前歌单移除"
              @click="removeTrack(track.id)"
            >
              <ListMinus aria-hidden="true" />
            </button>
            <RouterLink
              class="collection-icon"
              :to="playerRoute"
              aria-label="进入播放页"
              title="进入播放页"
              @click="play(track.id)"
            >
              <Maximize2 aria-hidden="true" />
            </RouterLink>
          </template>
        </CollectionTrackList>
        <div v-else-if="query && active.tracks.length" class="collection-empty">
          <Search aria-hidden="true" />
          <h3>没有匹配的曲目</h3>
          <button type="button" class="collection-button" @click="clearSearch">清除搜索</button>
        </div>
        <div v-else class="collection-empty">
          <Disc3 v-if="list" aria-hidden="true" />
          <Heart v-else aria-hidden="true" />
          <h3>{{ list ? '歌单还没有曲目' : '还没有喜欢的曲目' }}</h3>
          <p>
            {{ list ? '从曲库挑选曲目加入歌单。' : '在曲库听到喜欢的歌时，点击播放器上的心形。' }}
          </p>
          <button
            v-if="list"
            type="button"
            class="collection-button collection-primary"
            @click="panel = 'tracks'"
          >
            <Plus aria-hidden="true" />
            添加曲目
          </button>
          <RouterLink v-else class="collection-button collection-primary" to="/library">
            去主页挑歌
            <ArrowUpRight aria-hidden="true" />
          </RouterLink>
        </div>
      </section>
    </div>

    <PlaylistForm
      v-if="panel === 'create' || (panel === 'edit' && list)"
      :key="panel"
      :list="panel === 'edit' ? list : null"
      gallery
      @saved="saved"
      @close="closePanel"
    />
    <Modal
      v-if="panel === 'delete' && list"
      title="删除歌单？"
      panel-class="collection-dialog"
      @close="closePanel"
    >
      <p>确认删除「{{ list.name }}」？</p>
      <div class="collection-tools">
        <button type="button" class="collection-button" autofocus @click="closePanel">取消</button>
        <button type="button" class="collection-button collection-primary" @click="deleteList">
          确认删除
        </button>
      </div>
    </Modal>
    <Modal
      v-if="panel === 'tracks' && list"
      title="添加曲目"
      panel-class="collection-dialog"
      @close="closePanel"
    >
      <input
        v-model="pickerSearch"
        class="collection-input"
        type="search"
        placeholder="搜索曲名或歌手"
        aria-label="搜索要添加的曲目"
        autofocus
      />
      <ul v-if="pickerTracks.length" class="collection-picker">
        <li v-for="song in pickerTracks" :key="song.id">
          <button
            type="button"
            class="collection-picker-item"
            :disabled="list.songIds.includes(song.id)"
            @click="addTrack(song)"
          >
            <img v-if="song.cover" :src="song.cover" alt="" loading="lazy" />
            <Disc3 v-else aria-hidden="true" />
            <span>
              <strong>{{ song.title }}</strong>
              <small>{{ song.artist }}</small>
            </span>
            <small v-if="list.songIds.includes(song.id)">已添加</small>
            <Plus v-else aria-hidden="true" />
          </button>
        </li>
      </ul>
      <p v-else class="collection-picker-empty">
        {{ pickerSearch ? '没有匹配的曲目' : '曲库暂时没有曲目' }}
      </p>
      <p class="collection-picker-status" role="status">{{ pickerFeedback }}</p>
      <button type="button" class="collection-button collection-primary" @click="closePanel">
        完成
      </button>
    </Modal>
    <Modal
      v-if="panel === 'destinations' && pendingTrack"
      title="加入歌单"
      panel-class="collection-dialog"
      @close="closePanel"
    >
      <p>选择要加入「{{ pendingTrack.title }}」的歌单。</p>
      <ul v-if="music.lists.length" class="collection-picker">
        <li v-for="target in music.lists" :key="target.id">
          <button
            type="button"
            class="collection-picker-item"
            :disabled="target.songIds.includes(pendingTrack.id)"
            @click="addTo(target.id)"
          >
            <Disc3 aria-hidden="true" />
            <strong>{{ target.name }}</strong>
            <small v-if="target.songIds.includes(pendingTrack.id)">已添加</small>
            <Plus v-else aria-hidden="true" />
          </button>
        </li>
      </ul>
      <button type="button" class="collection-button collection-primary" @click="panel = 'create'">
        <Plus aria-hidden="true" />
        新建歌单并添加
      </button>
    </Modal>
  </div>
</template>
