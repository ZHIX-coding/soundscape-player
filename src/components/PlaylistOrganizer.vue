<script setup>
import { computed, ref } from 'vue'
import { ArrowUp, ArrowDown, Pin, Check } from 'lucide-vue-next'
import { useMusic } from '../stores/music'
import Modal from './Modal.vue'
import PlaylistArtwork from './PlaylistArtwork.vue'
import ReorderGrip from './ReorderGrip.vue'
const props = defineProps({
  items: { type: Array, required: true },
  initial: { type: String, required: true },
  merging: Boolean,
})
const emit = defineEmits(['close'])
const music = useMusic()
const lists = computed(() => props.items.filter((item) => item.id !== 'favorites'))
const target = ref(props.initial === 'favorites' ? '' : props.initial)
const name = ref('')
const error = ref('')
const selected = ref([])
const destination = computed(() => lists.value.find((item) => item.id === target.value))
const sources = computed(() => props.items.filter((item) => item.id !== target.value))
const summary = computed(() => {
  const seen = new Set(destination.value?.songIds || [])
  const added = []
  let skipped = 0
  for (const item of sources.value) {
    if (!selected.value.includes(item.id)) continue
    for (const track of item.tracks) {
      if (seen.has(track.id)) skipped++
      else {
        seen.add(track.id)
        added.push(track.id)
      }
    }
  }
  return { added, skipped }
})
function changeTarget() {
  error.value = ''
  selected.value = selected.value.filter((id) => id !== target.value)
  if (target.value !== props.initial && !selected.value.includes(props.initial))
    selected.value.push(props.initial)
}
function commit() {
  const { added } = summary.value
  if (!added.length) return
  if (destination.value) {
    const list = music.lists.find((item) => item.id === target.value)
    list.songIds = [...list.songIds, ...added]
  } else {
    error.value = music.putList(null, name.value, '', '', added)
    if (error.value) return
  }
  music.notify('已合并 ' + added.length + ' 首，原歌单已保留')
  emit('close')
}
function canMove(i, delta) {
  const other = lists.value[i + delta]
  return other && !!other.pinned === !!lists.value[i].pinned
}
</script>
<template>
  <Modal
    :title="merging ? '合并歌单' : '整理歌单'"
    panel-class="collection-dialog"
    @close="emit('close')"
  >
    <template v-if="merging">
      <label>
        合并到
        <select v-model="target" @change="changeTarget">
          <option value="">新建歌单</option>
          <option v-for="item in lists" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>
      <input
        v-if="!target"
        v-model.trim="name"
        maxlength="24"
        aria-label="新歌单名称"
        placeholder="新歌单名称"
        @input="error = ''"
      />
      <p v-if="error" role="alert">{{ error }}</p>
      <p>选择要加入的歌单，原歌单会保留</p>
      <div class="collection-picker">
        <button
          v-for="item in sources"
          :key="item.id"
          class="source-list"
          :aria-pressed="selected.includes(item.id)"
          @click="
            selected = selected.includes(item.id)
              ? selected.filter((id) => id !== item.id)
              : [...selected, item.id]
          "
        >
          <PlaylistArtwork :item="item" />
          <span>
            {{ item.name }}
            <small>{{ item.tracks.length }} 首</small>
          </span>
          <Check v-if="selected.includes(item.id)" :size="18" />
        </button>
      </div>
      <div class="picker-footer">
        <span role="status">
          新增 {{ summary.added.length }} 首 · 跳过重复 {{ summary.skipped }} 首
        </span>
        <button
          class="collection-button collection-primary"
          :disabled="!summary.added.length || (!target && !name)"
          @click="commit"
        >
          确认合并
        </button>
      </div>
    </template>
    <template v-else>
      <p v-if="!lists.length">还没有自建歌单</p>
      <template v-else>
        <p>置顶和普通歌单各自排序，更改自动保存</p>
        <ul class="collection-picker">
          <li v-for="(item, i) in lists" :key="item.id" class="order-row">
            <ReorderGrip v-if="lists.length > 1" @move="music.moveList(item.id, $event)" />
            <PlaylistArtwork class="thumb" :item="item" />
            <span>
              {{ item.name }}
              <small>{{ item.pinned ? '已置顶 · ' : '' }}{{ item.tracks.length }} 首</small>
            </span>
            <button
              class="collection-icon"
              :aria-label="item.pinned ? '取消置顶' : '置顶歌单'"
              @click="music.pinList(item.id)"
            >
              <Pin :fill="item.pinned ? 'currentColor' : 'none'" />
            </button>
            <button
              class="collection-icon"
              :aria-label="'上移 ' + item.name"
              :disabled="!canMove(i, -1)"
              @click="music.moveList(item.id, -1)"
            >
              <ArrowUp />
            </button>
            <button
              class="collection-icon"
              :aria-label="'下移 ' + item.name"
              :disabled="!canMove(i, 1)"
              @click="music.moveList(item.id, 1)"
            >
              <ArrowDown />
            </button>
          </li>
        </ul>
      </template>
    </template>
  </Modal>
</template>
<style scoped>
select {
  display: block;
  width: 100%;
  background: #f1f1ee;
  color: inherit;
  border: none;
  border-radius: 12px;
  padding: 12px;
  margin: 8px 0 12px;
  font: inherit;
}
.source-list {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  text-align: left;
  border-radius: 12px;
  padding: 9px;
}
.source-list:hover,
.source-list[aria-pressed='true'] {
  background: #efefeb;
}
.source-list span:nth-child(2) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.source-list small {
  display: block;
  margin-top: 3px;
}
.source-list .playlist-art,
.order-row .thumb {
  flex: 0 0 38px;
  width: 38px;
  height: 38px;
}
.picker-footer {
  margin-top: 16px;
}
</style>
