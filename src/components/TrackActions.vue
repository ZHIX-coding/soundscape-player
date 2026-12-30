<script setup>
import { inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { playerFromQueue } from '../browseOrigin'
import { Maximize2, SkipForward, Check, Heart, ListPlus, Plus, Trash2 } from 'lucide-vue-next'
import { useMusic, usePlayer } from '../stores/music'
import SongEditor from './SongEditor.vue'
import { albumLink } from '../data/releases'
import { Pencil, Disc3 } from 'lucide-vue-next'
import Modal from './Modal.vue'
import PlaylistForm from './PlaylistForm.vue'

const props = defineProps({
  song: { type: Object, required: true },
  removable: Boolean,
  playInContext: { type: Function, default: null },
})
const emit = defineEmits(['close', 'remove'])
const route = useRoute(),
  router = useRouter()
function openAlbum() {
  emit('close')
  router.push(albumLink(props.song))
}
function expand() {
  if (props.playInContext) props.playInContext(props.song.id)
  else if (player.id !== props.song.id) player.select(props.song.id)
  else if (!player.playing) player.toggle()
  emit('close')
  router.push(
    route.path === '/queue'
      ? playerFromQueue(route.query)
      : { path: '/player', query: { from: route.path } },
  )
}
function favorite() {
  music.favorite(props.song.id)
  emit('close')
}
const music = useMusic()
const player = usePlayer()
const activeCollection = inject('activeCollection')
const editing = ref(false)
const creating = ref(false)
let trigger
onMounted(() => {
  trigger = document.activeElement
})
onBeforeUnmount(() => trigger?.focus({ preventScroll: true }))

function addTo(id) {
  music.add(id, props.song.id)
  activeCollection.value = id
  emit('close')
}
function next() {
  player.playNext(props.song.id)
  emit('close')
}
function enqueue() {
  player.enqueue(props.song.id)
  emit('close')
}
function remove() {
  emit('remove', props.song.id)
  emit('close')
}
</script>

<template>
  <SongEditor v-if="editing" :tracks="[song]" @close="editing = false" @saved="emit('close')" />
  <Modal v-else-if="!creating" :title="song.title" panel-class="track-menu" @close="emit('close')">
    <template #heading>
      <div class="menu-heading">
        <img :src="song.cover" alt="" />
        <div>
          <h2>{{ song.title }}</h2>
          <small>{{ song.artist }}</small>
        </div>
      </div>
    </template>
    <button class="menu-item" :aria-pressed="music.favorites.includes(song.id)" @click="favorite">
      <Heart :fill="music.favorites.includes(song.id) ? 'currentColor' : 'none'" />
      {{ music.favorites.includes(song.id) ? '取消收藏' : '收藏歌曲' }}
    </button>
    <button v-if="player.id && player.id !== song.id" class="menu-item" @click="next">
      <SkipForward />
      下一首播放
    </button>
    <button class="menu-item" :disabled="player.queue.includes(song.id)" @click="enqueue">
      <Check v-if="player.queue.includes(song.id)" />
      <ListPlus v-else />
      {{ player.queue.includes(song.id) ? '已在播放队列' : '加入播放队列' }}
    </button>
    <button v-if="route.path !== '/player'" class="menu-item" @click="expand">
      <Maximize2 />
      进入播放页
    </button>
    <button v-if="song.album && route.name !== 'album'" class="menu-item" @click="openAlbum">
      <Disc3 />
      查看专辑
    </button>
    <button class="menu-item" @click="editing = true">
      <Pencil />
      封面与歌词
    </button>
    <h3>添加到歌单</h3>
    <button
      v-for="list in music.lists"
      :key="list.id"
      class="menu-item row"
      :disabled="list.songIds.includes(song.id)"
      @click="addTo(list.id)"
    >
      {{ list.name }}
      <small v-if="list.songIds.includes(song.id)">已添加</small>
    </button>
    <button class="menu-item" @click="creating = true">
      <Plus />
      新建歌单并添加
    </button>
    <button v-if="removable" class="menu-item danger" @click="remove">
      <Trash2 />
      从歌单移除
    </button>
  </Modal>
  <PlaylistForm v-else @close="creating = false" @saved="addTo" />
</template>

<style scoped>
.menu-heading {
  display: flex;
  gap: 14px;
  align-items: center;
  min-width: 0;
}
.menu-heading img {
  width: 54px;
  height: 54px;
  border-radius: 9px;
  object-fit: cover;
  flex: none;
}
.menu-heading div {
  min-width: 0;
}
.menu-heading h2,
.menu-heading small {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0;
}
.menu-heading h2 {
  font-size: 18px;
}
.menu-heading small {
  margin-top: 4px;
  opacity: 0.7;
}
.track-menu .menu-item {
  border-radius: 10px;
  min-height: 44px;
  gap: 14px;
}
.track-menu .menu-item:hover:not(:disabled) {
  background: color-mix(in srgb, currentColor 7%, transparent);
}
.track-menu .menu-item[aria-pressed='true'] svg {
  color: #df4966;
}
.track-menu .menu-item svg {
  width: 19px;
  height: 19px;
  flex: none;
}
.track-menu h3 {
  border-top: 1px solid var(--line);
  padding: 16px 8px 0;
}
</style>
