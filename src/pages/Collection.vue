<script setup>
import ReorderGrip from '../components/ReorderGrip.vue'
import { computed, inject, ref } from 'vue'
import {
  Pin,
  Merge,
  ArrowUpRight,
  ArrowLeft,
  Check,
  Pause,
  ListOrdered,
  ArrowUp,
  ArrowDown,
  Disc3,
  Download,
  Heart,
  ListMinus,
  ListPlus,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import PlaylistOrganizer from '../components/PlaylistOrganizer.vue'
import CollectionShelf from '../components/CollectionShelf.vue'
import TrackViews from '../components/TrackViews.vue'
import CollectionTrackList from '../components/CollectionTrackList.vue'
import Modal from '../components/Modal.vue'
import PlaylistForm from '../components/PlaylistForm.vue'

import { songs } from '../data/songs'
import { usePlaylistDownload } from '../usePlaylistDownload'
import { useMusic, usePlayer } from '../stores/music'

const route = useRoute()
const router = useRouter()
const music = useMusic()
const player = usePlayer()
const search = inject('search')
const clearSearch = inject('clearSearch')
const activeId = inject('activeCollection')
const panel = ref('')
const { exportingZip, downloadPlaylist } = usePlaylistDownload(() => active.value)
const pickerSearch = ref('')
const selected = ref(new Set())
const draft = ref([])
const existing = computed(() => new Set(list.value?.songIds))
function toggleSong(id) {
  if (selected.value.has(id)) selected.value.delete(id)
  else selected.value.add(id)
}
const undoStack = ref([])
function snapshot() {
  if (undoStack.value.length >= 30) undoStack.value.shift()
  undoStack.value.push([...draft.value])
}
function removeDraft(index) {
  snapshot()
  draft.value.splice(index, 1)
}
function sortDraft(field) {
  snapshot()
  if (field === 'reverse') draft.value.reverse()
  else draft.value.sort((a, b) => a[field].localeCompare(b[field], 'zh-CN', { numeric: true }))
}
function manage() {
  undoStack.value = []
  draft.value = [...active.value.tracks]
  panel.value = 'manage'
}
function move(index, delta) {
  snapshot()
  const [track] = draft.value.splice(index, 1)
  draft.value.splice(index + delta, 0, track)
}
function commitOrder() {
  list.value.songIds = draft.value.map((track) => track.id)
  closePanel()
  music.notify('已保存曲目顺序和更改')
}
const normalize = (value) => value.trim().toLowerCase()
const query = computed(() => normalize(search.value))
const trackMatches = (song, value) =>
  [song.title, song.artist, song.english, song.album]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(value)

const suggestions = computed(() => {
  const seen = new Set()
  const picks = []
  for (const song of songs) {
    if (seen.has(song.artist)) continue
    seen.add(song.artist)
    picks.push(song)
    if (picks.length === 6) break
  }
  return picks
})
const catalog = computed(() => new Map(songs.map((song) => [song.id, song])))
const resolveTracks = (ids) => ids.map((id) => catalog.value.get(id)).filter(Boolean)
const collections = computed(() => [
  { id: 'favorites', name: '我喜欢的音乐', tracks: resolveTracks(music.favorites) },
  ...[...music.lists]
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
    .map((list) => ({ ...list, tracks: resolveTracks(list.songIds) })),
])
const active = computed(
  () =>
    collections.value.find((item) => item.id === (route.params.id || activeId.value)) ??
    collections.value[0],
)
const list = computed(() => music.lists.find((item) => item.id === active.value.id))
const playingCollection = computed(() => player.playing && sameQueue.value)
const duration = computed(() =>
  Math.round(active.value.tracks.reduce((sum, song) => sum + (Number(song.duration) || 0), 0) / 60),
)
const sameQueue = computed(
  () =>
    active.value.tracks.length === player.queue.length &&
    active.value.tracks.every((track, index) => track.id === player.queue[index]),
)
const visibleTracks = computed(() =>
  query.value
    ? active.value.tracks.filter((song) => trackMatches(song, query.value))
    : active.value.tracks,
)
const pickerTracks = computed(() =>
  songs.filter((song) => trackMatches(song, normalize(pickerSearch.value))),
)

function play(id) {
  if (sameQueue.value && id === player.id) {
    if (!player.playing) player.toggle()
    return
  }
  player.select(
    id,
    active.value.tracks.map((song) => song.id),
    '歌单 · ' + active.value.name,
  )
}

function closePanel() {
  panel.value = ''
  pickerSearch.value = ''
  selected.value.clear()
  undoStack.value = []
  draft.value = []
}

function pinActive() {
  music.pinList(list.value.id)
  closePanel()
}
function mergeInto(id) {
  activeId.value = id
  panel.value = 'merge'
}
function saved(id) {
  search.value = ''
  activeId.value = id
}

function addSelected() {
  const ids = [...selected.value].filter((id) => !existing.value.has(id))
  list.value.songIds.push(...ids)
  search.value = ''
  closePanel()
  music.notify('已添加 ' + ids.length + ' 首曲目')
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
  router.replace('/my')
  closePanel()
  music.notify('已删除歌单')
}
function enter(id) {
  if (!route.params.id) search.value = ''
  activeId.value = id
  if (route.params.id !== id) router.push({ name: 'collection', params: { id } })
}
const matches = computed(() =>
  collections.value.filter((c) => normalize(c.name).includes(query.value)),
)
</script>
<template>
  <div v-if="!route.params.id" class="home-gallery">
    <CollectionShelf
      :collections="matches"
      :active-id="active.id"
      @create="panel = 'create'"
      @organize="panel = 'organize'"
      @merge="mergeInto"
      @pin="music.pinList"
      @select="activeId = $event"
      @enter="enter"
    />
  </div>
  <div v-else-if="active.id !== route.params.id" class="library-empty">
    <p>找不到这张歌单</p>
    <RouterLink class="pill" data-page-back to="/my">返回歌单</RouterLink>
  </div>
  <div v-else class="collection-gallery">
    <div class="collection-content">
      <section aria-labelledby="collection-title">
        <div class="collection-return">
          <RouterLink
            :data-page-back="!visibleTracks.length || undefined"
            :to="route.query.via === 'search' ? '/library' : '/my'"
          >
            <ArrowLeft :size="18" />
            {{ route.query.via === 'search' ? '返回搜索' : '我的歌单' }}
          </RouterLink>
        </div>
        <header class="collection-focus">
          <div aria-live="polite" aria-atomic="true">
            <h1 id="collection-title">{{ active.name }}</h1>
            <p>
              {{ active.tracks.length }} 首
              <span v-if="duration">· 约 {{ duration }} 分钟</span>
              <span v-if="query">· 找到 {{ visibleTracks.length }} 首</span>
            </p>
            <p v-if="list?.description">{{ list.description }}</p>
            <p v-else-if="!active.tracks.length">
              {{ list ? '从曲库挑选第一首歌。' : '轻点歌曲旁的心形，就能在这里重听。' }}
            </p>
          </div>
          <div class="collection-tools">
            <button
              v-if="active.tracks.length"
              data-compact-action
              type="button"
              class="collection-button collection-primary"
              @click="sameQueue ? player.toggle() : play(active.tracks[0].id)"
            >
              <Pause v-if="playingCollection" />
              <Play v-else />
              <span class="action-label">
                {{
                  playingCollection
                    ? '暂停播放'
                    : sameQueue && active.tracks.length
                      ? '继续播放'
                      : '播放全部'
                }}
              </span>
            </button>

            <RouterLink
              v-if="!list && !active.tracks.length"
              class="collection-button collection-primary"
              to="/library"
            >
              去发现音乐
              <ArrowUpRight />
            </RouterLink>
            <button
              v-if="list"
              type="button"
              class="collection-button"
              :class="{ 'collection-primary': !active.tracks.length }"
              @click="panel = 'tracks'"
            >
              <ListPlus aria-hidden="true" />
              添加曲目
            </button>
            <button
              v-if="active.tracks.length"
              type="button"
              class="collection-icon"
              :disabled="exportingZip"
              :aria-label="exportingZip ? '正在打包…' : '下载歌单 ZIP'"
              data-hint
              @click="downloadPlaylist"
            >
              <Download aria-hidden="true" />
            </button>
            <button
              v-if="list && active.tracks.length"
              class="collection-icon"
              data-hint
              aria-label="管理曲目"
              @click="manage"
            >
              <ListOrdered />
            </button>
            <button
              v-if="list"
              type="button"
              class="collection-icon"
              aria-label="编辑歌单"
              data-hint
              @click="panel = 'edit'"
            >
              <Pencil aria-hidden="true" />
            </button>
            <button
              v-if="list"
              type="button"
              class="collection-icon"
              aria-label="删除歌单"
              data-hint
              @click="panel = 'delete'"
            >
              <Trash2 aria-hidden="true" />
            </button>
          </div>
        </header>
      </section>

      <section class="collection-track-panel" aria-label="曲目">
        <TrackViews
          v-if="visibleTracks.length"
          :tracks="visibleTracks"
          :memory-key="'list-' + active.id"
          :removable="!!list"
          :play-in-context="play"
          :tools="!!list"
          :back-label="route.query.via === 'search' ? '返回搜索' : '返回歌单'"
          @tools="panel = 'tools'"
          @back="router.push(route.query.via === 'search' ? '/library' : '/my')"
          @all="
            player.select(
              visibleTracks[0].id,
              visibleTracks.map((t) => t.id),
              '歌单 · ' + active.name,
            )
          "
          @remove="removeTrack"
          @play="
            (track) => (sameQueue && track.id === player.id ? player.toggle() : play(track.id))
          "
        >
          <template #actions>
            <button
              type="button"
              :disabled="exportingZip"
              :aria-label="exportingZip ? '正在打包…' : '下载歌单 ZIP'"
              data-hint
              @click="downloadPlaylist"
            >
              <Download :size="19" />
            </button>
          </template>
          <template #default="{ more }">
            <CollectionTrackList
              :key="active.id"
              :tracks="visibleTracks"
              :current-id="sameQueue ? player.id : ''"
              :playing="player.playing"
              @more="more"
              @play="(id) => (sameQueue && id === player.id ? player.toggle() : play(id))"
            />
          </template>
        </TrackViews>
        <div v-else-if="query && active.tracks.length" class="collection-empty">
          <Search aria-hidden="true" />
          <h3>没有匹配的曲目</h3>
          <button type="button" class="collection-button" @click="clearSearch">清除搜索</button>
        </div>
        <div v-else-if="songs.length" class="collection-start">
          <h3>从这些歌曲开始</h3>
          <div>
            <button
              v-for="track in suggestions"
              :key="track.id"
              :aria-label="(list ? '加入歌单 ' : '收藏 ') + track.title"
              @click="list ? music.add(list.id, track.id) : music.favorite(track.id)"
            >
              <img :src="track.cover" alt="" />
              <span>
                <b>{{ track.title }}</b>
                <small>{{ track.artist }}</small>
              </span>
              <Plus v-if="list" />
              <Heart v-else />
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
  <PlaylistOrganizer
    v-if="panel === 'organize' || panel === 'merge'"
    :items="collections"
    :merging="panel === 'merge'"
    :initial="active.id"
    @close="closePanel"
  />
  <Modal v-if="panel === 'tools' && list" :title="active.name" @close="closePanel">
    <p v-if="list.description">{{ list.description }}</p>
    <button class="menu-item" @click="panel = 'tracks'">
      <ListPlus />
      添加曲目
    </button>
    <button class="menu-item" @click="manage">
      <ListOrdered />
      管理曲目
    </button>
    <button class="menu-item" @click="pinActive">
      <Pin />
      {{ list.pinned ? '取消置顶' : '置顶歌单' }}
    </button>
    <button class="menu-item" @click="panel = 'merge'">
      <Merge />
      合并歌单
    </button>
    <button class="menu-item" @click="panel = 'edit'">
      <Pencil />
      编辑歌单
    </button>
    <button class="menu-item danger" @click="panel = 'delete'">
      <Trash2 />
      删除歌单
    </button>
  </Modal>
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
          :disabled="existing.has(song.id)"
          :aria-pressed="selected.has(song.id)"
          @click="toggleSong(song.id)"
        >
          <img v-if="song.cover" :src="song.cover" alt="" loading="lazy" />
          <Disc3 v-else aria-hidden="true" />
          <span>
            <strong>{{ song.title }}</strong>
            <small>{{ song.artist }}</small>
          </span>
          <small v-if="existing.has(song.id)">已添加</small>
          <Check v-else-if="selected.has(song.id)" />
          <Plus v-else aria-hidden="true" />
        </button>
      </li>
    </ul>
    <p v-else class="collection-picker-empty">
      {{ pickerSearch ? '没有匹配的曲目' : '曲库暂时没有曲目' }}
    </p>
    <div class="picker-footer">
      <span role="status">已选 {{ selected.size }} 首</span>
      <button class="collection-button" @click="closePanel">取消</button>
      <button
        class="collection-button collection-primary"
        :disabled="!selected.size"
        @click="addSelected"
      >
        完成
      </button>
    </div>
  </Modal>
  <Modal
    v-if="panel === 'manage' && list"
    title="管理曲目"
    panel-class="collection-dialog"
    @close="closePanel"
  >
    <div class="draft-tools">
      <button :disabled="draft.length < 2" @click="sortDraft('title')">按歌名</button>
      <button :disabled="draft.length < 2" @click="sortDraft('artist')">按歌手</button>
      <button :disabled="draft.length < 2" @click="sortDraft('reverse')">倒序</button>
      <button :disabled="!undoStack.length" @click="draft = undoStack.pop()">撤销</button>
    </div>
    <ul class="collection-picker">
      <li v-for="(song, index) in draft" :key="song.id" class="order-row">
        <ReorderGrip v-if="draft.length > 1" @move="move(index, $event)" />
        <img :src="song.cover" alt="" />
        <span>
          {{ song.title }}
          <small>{{ song.artist }}</small>
        </span>
        <button
          class="collection-icon"
          :aria-label="'上移 ' + song.title"
          :disabled="!index"
          @click="move(index, -1)"
        >
          <ArrowUp />
        </button>
        <button
          class="collection-icon"
          :aria-label="'下移 ' + song.title"
          :disabled="index === draft.length - 1"
          @click="move(index, 1)"
        >
          <ArrowDown />
        </button>
        <button
          class="collection-icon"
          :aria-label="'移除 ' + song.title"
          @click="removeDraft(index)"
        >
          <ListMinus />
        </button>
      </li>
    </ul>
    <div class="picker-footer">
      <span>保留 {{ draft.length }} 首</span>
      <button class="collection-button" @click="closePanel">取消</button>
      <button class="collection-button collection-primary" @click="commitOrder">保存</button>
    </div>
  </Modal>
</template>
