<script setup>
import { computed, ref, shallowRef } from 'vue'
import { Heart, ListPlus, ListMusic, Pencil, Check, Trash2 } from 'lucide-vue-next'
import { useMusic, usePlayer } from '../stores/music'
import { findTracks } from '../search'
import Modal from './Modal.vue'
import SongEditor from './SongEditor.vue'
import PlaylistForm from './PlaylistForm.vue'
const props = defineProps({ tracks: { type: Array, required: true } })
const emit = defineEmits(['close'])
const music = useMusic(),
  player = usePlayer()
const selected = ref(new Set()),
  term = ref(''),
  mode = ref(''),
  editing = shallowRef([])
const shown = computed(() => findTracks(props.tracks, term.value, true))
const chosen = computed(() => props.tracks.filter((t) => selected.value.has(t.id)))
const all = computed(() => shown.value.length && shown.value.every((t) => selected.value.has(t.id)))
const local = computed(() => chosen.value.every((t) => t.id.startsWith('local-')))
function toggleAll() {
  const remove = all.value
  for (const t of shown.value)
    if (remove) selected.value.delete(t.id)
    else selected.value.add(t.id)
}
function finish(text) {
  music.notify(text)
  emit('close')
}
function add(id) {
  const list = music.lists.find((l) => l.id === id)
  if (!list) return
  const fresh = chosen.value.map((t) => t.id).filter((id) => !list.songIds.includes(id))
  list.songIds.push(...fresh)
  finish(
    fresh.length ? '已添加 ' + fresh.length + ' 首到「' + list.name + '」' : '所选歌曲已在歌单中',
  )
}
function favorite() {
  const prev = music.favorites.length
  music.favorites = [...new Set([...music.favorites, ...selected.value])]
  const count = music.favorites.length - prev
  finish(count ? '已收藏 ' + count + ' 首歌曲' : '所选歌曲已收藏')
}
function enqueue() {
  const count = player.enqueueMany([...selected.value])
  finish(count ? '已加入队列 ' + count + ' 首' : '所选歌曲已在队列中')
}
function edit(action) {
  editing.value = chosen.value
  mode.value = action
}
</script>
<template>
  <SongEditor
    v-if="mode === 'edit' || mode === 'delete'"
    :tracks="editing"
    :batch="editing.length > 1"
    :deleting="mode === 'delete'"
    @close="mode = ''"
    @saved="emit('close')"
  />
  <PlaylistForm v-else-if="mode === 'create'" @close="mode = 'lists'" @saved="add" />
  <Modal v-else-if="mode === 'lists'" title="添加到歌单" @close="mode = ''">
    <button class="menu-item" @click="mode = 'create'">
      <ListPlus />
      新建歌单并添加
    </button>
    <button v-for="list in music.lists" :key="list.id" class="menu-item" @click="add(list.id)">
      {{ list.name }} · {{ list.songIds.length }} 首
    </button>
  </Modal>
  <Modal v-else title="批量管理" panel-class="batch-manager" @close="emit('close')">
    <input
      v-model="term"
      class="batch-find"
      type="search"
      aria-label="筛选待管理歌曲"
      placeholder="筛选曲名、歌手或专辑"
    />
    <div class="batch-status">
      <button :disabled="!shown.length" @click="toggleAll">
        {{ all ? '取消全选' : term ? '全选结果' : '全选' }}
      </button>
      <span role="status">已选 {{ chosen.length }} / {{ tracks.length }} 首</span>
      <button :disabled="!chosen.length" @click="selected.clear()">清空选择</button>
    </div>
    <div class="batch-songs">
      <button
        v-for="t in shown"
        :key="t.id"
        :aria-pressed="selected.has(t.id)"
        @click="selected.has(t.id) ? selected.delete(t.id) : selected.add(t.id)"
      >
        <img :src="t.cover" loading="lazy" alt="" />
        <span>
          <b>{{ t.title }}</b>
          <small>{{ t.artist }}</small>
        </span>
        <i><Check v-if="selected.has(t.id)" :size="16" /></i>
      </button>
      <p v-if="!shown.length">没有匹配的歌曲</p>
    </div>
    <div class="batch-actions">
      <button :disabled="!chosen.length" @click="favorite">
        <Heart />
        收藏
      </button>
      <button :disabled="!chosen.length" @click="enqueue">
        <ListMusic />
        加入队列
      </button>
      <button :disabled="!chosen.length" @click="mode = 'lists'">
        <ListPlus />
        加入歌单
      </button>
      <button :disabled="!chosen.length" @click="edit('edit')">
        <Pencil />
        换封面
      </button>
      <button
        v-if="local && tracks.some((t) => t.id.startsWith('local-'))"
        class="danger"
        :disabled="!chosen.length"
        @click="edit('delete')"
      >
        <Trash2 />
        移除
      </button>
    </div>
  </Modal>
</template>
