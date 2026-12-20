<script setup>
import { computed, ref, shallowRef, onUnmounted } from 'vue'
import { Camera, FileMusic, RotateCcw, Trash2, Check } from 'lucide-vue-next'
import Modal from './Modal.vue'
import { editSongs, deleteImports } from '../data/local'
import { readLyrics, isLyricCredit } from '../data/lrc'
import { useMusic, usePlayer } from '../stores/music'
import { time } from '../persistence'

const props = defineProps({
  tracks: { type: Array, required: true },
  batch: Boolean,
  deleting: Boolean,
})
const emit = defineEmits(['close', 'saved'])
const music = useMusic(),
  player = usePlayer()
const tracks = [...props.tracks],
  song = tracks[0],
  ids = tracks.map((t) => t.id)
const local = ids.every((id) => id.startsWith('local-'))
const image = shallowRef(null),
  preview = ref(''),
  lines = shallowRef(null),
  lyricFile = ref('')
const error = ref(''),
  busy = ref(false),
  confirm = ref(props.deleting ? 'delete' : '')
const sample = computed(() =>
  (lines.value || song.lyrics || []).filter((line) => !isLyricCredit(line)),
)
const patch = computed(() => {
  const fields = {}
  if (image.value) fields.image = image.value
  if (lines.value) {
    fields.lyrics = lines.value
    fields.plainLyrics = ''
  }
  return fields
})
const dirty = computed(() => Object.keys(patch.value).length > 0)
const labels = {
  discard: '放弃修改',
  reset: '恢复原版',
  delete: '移除本地歌曲',
  bulk: '确认批量修改',
}
function clearCover() {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  image.value = null
}
onUnmounted(clearCover)
async function pick(e, cover) {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file || busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (cover) {
      if (file.size > 12 * 1024 * 1024) throw new Error('请选择 12 MB 以内的封面')
      const bitmap = await createImageBitmap(file).catch(() => {
        throw new Error('无法读取图片，请使用 JPG、PNG 或 WebP')
      })
      bitmap.close()
      clearCover()
      image.value = file
      preview.value = URL.createObjectURL(file)
    } else {
      if (file.size > 1024 * 1024) throw new Error('请选择 1 MB 以内的 LRC 歌词')
      const parsed = await readLyrics(file)
      if (!parsed.some((line) => !isLyricCredit(line) && line.start < song.duration))
        throw new Error('歌曲时长内没有可显示的歌词，请检查 LRC 文件')
      lines.value = parsed
      lyricFile.value = file.name
    }
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
function close() {
  if (busy.value) return
  if (props.deleting) return emit('close')
  if (confirm.value) confirm.value = ''
  else if (dirty.value) confirm.value = 'discard'
  else emit('close')
}
async function save() {
  if (busy.value) return
  if (confirm.value === 'discard') return emit('close')
  if (!confirm.value) {
    if (!dirty.value) return
    if (props.batch) {
      confirm.value = 'bulk'
      return
    }
  }
  busy.value = true
  error.value = ''
  try {
    const action = confirm.value
    if (action === 'delete') await deleteImports(ids, player)
    else await editSongs(ids, action === 'reset' ? null : patch.value)
    music.notify(
      action === 'delete'
        ? '已移除 ' + ids.length + ' 首本地歌曲'
        : action === 'reset'
          ? '已恢复原版'
          : '已更新 ' + ids.length + ' 首歌曲',
    )
    emit('saved')
  } catch (e) {
    error.value = e.message || '保存失败，请重试'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <Modal
    panel-class="music-editor"
    :title="labels[confirm] || (batch ? '批量换封面' : '封面与歌词')"
    @close="close"
  >
    <form @submit.prevent="save">
      <template v-if="confirm">
        <div v-if="tracks.length === 1" class="edit-summary">
          <img :src="song.cover" alt="" />
          <div>
            <strong>{{ song.title }}</strong>
            <small>{{ song.artist }}</small>
          </div>
        </div>
        <div v-else class="edit-review">
          <strong>已选择 {{ tracks.length }} 首歌曲</strong>
          <ul tabindex="0" aria-label="所选歌曲">
            <li v-for="track in tracks" :key="track.id">
              <img :src="track.cover" alt="" loading="lazy" />
              <span>{{ track.title }} · {{ track.artist }}</span>
              <small v-if="track.id === player.id">当前曲目</small>
            </li>
          </ul>
        </div>
        <p v-if="confirm === 'delete'">
          将从当前浏览器、歌单、收藏和播放队列移除。电脑中的原文件不受影响。{{
            ids.includes(player.id) ? '当前播放的歌曲也会移除。' : ''
          }}此操作无法撤销。
        </p>
        <p v-else-if="confirm === 'reset'">恢复原有的封面和歌词，已保存的修改将丢失。</p>
        <p v-else-if="confirm === 'bulk'">将为所选 {{ ids.length }} 首歌曲替换同一张封面。</p>
        <p v-else>尚未保存的修改将丢失。</p>
      </template>
      <fieldset v-else :disabled="busy">
        <div class="edit-top">
          <label class="cover-edit">
            <img :src="preview || song.cover" alt="封面预览" />
            <span>
              <Camera :size="15" />
              换封面
            </span>
            <input
              aria-label="替换封面"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              @change="pick($event, true)"
            />
          </label>
          <div>
            <strong>{{ batch ? '已选 ' + ids.length + ' 首' : song.title }}</strong>
            <small>
              {{ batch ? '所选歌曲将共用一张封面' : song.artist + ' · ' + time(song.duration) }}
            </small>
            <button v-if="image" type="button" class="edit-link" @click="clearCover">
              撤销封面替换
            </button>
          </div>
        </div>
        <div v-if="!batch" class="edit-lyrics">
          <div>
            <strong>同步歌词</strong>
            <label class="edit-link">
              <FileMusic :size="16" />
              选择 LRC
              <input
                aria-label="替换歌词"
                type="file"
                accept=".lrc"
                @change="pick($event, false)"
              />
            </label>
          </div>
          <small v-if="lines">{{ lyricFile }} · {{ lines.length }} 行</small>
          <div v-if="sample.length" class="lyric-sample" tabindex="0">
            <div v-for="(line, i) in sample" :key="i">
              <time>{{ time(line.start) }}</time>
              {{ line.text }}
            </div>
          </div>
          <small v-else>{{ song.plainLyrics ? '已有纯文本歌词' : '暂无歌词' }}</small>
          <button v-if="lines" type="button" class="edit-link" @click="lines = null">
            撤销歌词替换
          </button>
        </div>
        <small>仅保存到当前浏览器，原文件保持不变。</small>
        <div class="edit-secondary">
          <button v-if="tracks.some((t) => t.edited)" type="button" @click="confirm = 'reset'">
            <RotateCcw :size="15" />
            恢复原版
          </button>
          <button v-if="local" type="button" class="danger" @click="confirm = 'delete'">
            <Trash2 :size="15" />
            移除本地歌曲
          </button>
        </div>
      </fieldset>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="edit-footer">
        <button type="button" :disabled="busy" @click="close">
          {{ confirm ? '返回' : '取消' }}
        </button>
        <button
          class="solid"
          :class="{ destructive: confirm === 'delete' }"
          :disabled="busy || (!confirm && !dirty)"
        >
          <Check v-if="!confirm" :size="17" />
          {{ busy ? '处理中…' : labels[confirm] || '保存修改' }}
        </button>
      </div>
    </form>
  </Modal>
</template>
