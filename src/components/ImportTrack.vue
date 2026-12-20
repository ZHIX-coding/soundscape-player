<script setup>
import { watch, onMounted, ref, shallowRef, computed } from 'vue'
import { FolderOpen, Upload } from 'lucide-vue-next'
import { songs } from '../data/songs'
import Modal from './Modal.vue'
import { importSong } from '../data/local'
import { usePlayer, useMusic } from '../stores/music'
const props = defineProps({ files: { type: Array, default: () => [] } })
onMounted(() => choose(props.files))
const emit = defineEmits(['close', 'imported'])
const audio = ref(null),
  lrc = ref(null),
  image = ref(null),
  title = ref(''),
  artist = ref(''),
  busy = ref(false),
  error = ref('')
const p = usePlayer(),
  m = useMusic()
const embedded = shallowRef({})
const preview = ref('')
watch(
  () => audio.value && (image.value || embedded.value.image),
  (file, _, cleanup) => {
    const url = file ? URL.createObjectURL(file) : ''
    preview.value = url
    if (url) cleanup(() => URL.revokeObjectURL(url))
  },
)
const reading = ref(false)
const queue = ref([])
const stopping = ref(false)
const progress = ref(0)
const report = ref('')
const inputs = ref(null)
const directory = ref(null)
const available = computed(() => queue.value.filter((row) => !row.status))
function fileKey(file) {
  return (file.webkitRelativePath || file.name).replace(/\.[^.]+$/, '').toLowerCase()
}
function pick({ target }) {
  choose(target.files)
  target.value = ''
}
function choose(files) {
  if (busy.value) return
  const all = Array.from(files)
  if (!all.length) return
  const audioFiles = all.filter(
    (f) => f.type.startsWith('audio/') || /\.(mp3|flac|m4a|wav|ogg|aac|opus)$/i.test(f.name),
  )
  const images = new Map(),
    lyrics = new Map()
  for (const f of all) {
    if (/\.lrc$/i.test(f.name)) lyrics.set(fileKey(f), f)
    if (/\.(png|jpe?g|webp)$/i.test(f.name)) images.set(fileKey(f), f)
  }
  const known = new Set(
    songs.filter((s) => s.id.startsWith('local-')).map((s) => s.fileName + '|' + s.fileSize),
  )
  queue.value = audioFiles.map((file) => {
    const key = file.name + '|' + file.size
    const duplicate = known.has(key)
    known.add(key)
    return {
      file,
      image: images.get(fileKey(file)),
      lrc: lyrics.get(fileKey(file)),
      status: duplicate ? '重复文件' : '',
    }
  })
  error.value = audioFiles.length ? '' : '没有找到支持的音频文件'
  progress.value = 0
  report.value = ''
  audio.value = null
  reading.value = false
  if (queue.value.length === 1 && !queue.value[0].status) {
    const row = queue.value[0]
    image.value = row.image
    lrc.value = row.lrc
    loadSingle(row.file)
  }
}
async function batch() {
  if (busy.value) return
  busy.value = true
  stopping.value = false
  const pending = available.value
  progress.value = 0
  let success = 0
  try {
    for (const row of pending) {
      if (stopping.value) break
      const { file } = row
      try {
        const { readEmbedded } = await import('../data/embedded')
        const tags = await readEmbedded(file).catch(() => ({}))
        const parts = file.name.replace(/\.[^.]+$/, '').split(' - ')
        const fallback = parts.pop()
        await importSong({
          ...row,
          embedded: tags,
          title: tags.title || fallback,
          artist: tags.artist || parts.join(' - '),
        })
        row.status = '已导入'
        success++
      } catch (e) {
        row.status = e.message || '导入失败'
      }
      progress.value++
    }
    if (success) emit('imported')
    report.value =
      '已导入 ' +
      success +
      ' 首，跳过重复 ' +
      queue.value.filter((row) => row.status === '重复文件').length +
      ' 首，失败 ' +
      (progress.value - success) +
      ' 首' +
      (stopping.value ? '，已停止' : '')
  } finally {
    busy.value = false
  }
}
async function loadSingle(chosen) {
  audio.value = chosen
  const file = audio.value
  embedded.value = {}
  reading.value = false
  if (!audio.value) return
  const pieces = audio.value.name.replace(/\.[^.]+$/, '').split(' - ')
  title.value = pieces.pop()
  artist.value = pieces.join(' - ')
  const initialTitle = title.value,
    initialArtist = artist.value
  reading.value = true
  try {
    const { readEmbedded } = await import('../data/embedded')
    const tags = await readEmbedded(file)
    if (audio.value !== file) return
    embedded.value = tags
    if (title.value === initialTitle && tags.title) title.value = tags.title
    if (artist.value === initialArtist && tags.artist) artist.value = tags.artist
  } catch {
    // Browser-playable audio can still be imported when its tags are unreadable.
  } finally {
    if (audio.value === file) reading.value = false
  }
}
async function submit() {
  if (busy.value || reading.value) return
  busy.value = true
  error.value = ''
  try {
    const song = await importSong({
      file: audio.value,
      embedded: embedded.value,
      image: image.value,
      lrc: lrc.value,
      title: title.value,
      artist: artist.value,
    })
    emit('imported')
    emit('close')
    m.notify('已导入「' + song.title + '」')
    await p.select(song.id)
  } catch (e) {
    error.value = e.message || '未能保存这首歌，请重试。'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <Modal title="导入本地歌曲" @close="!busy && emit('close')">
    <div
      v-show="!audio"
      class="import-drop"
      @dragover.prevent
      @drop.prevent="choose($event.dataTransfer.files)"
    >
      <input
        ref="inputs"
        hidden
        type="file"
        multiple
        accept="audio/*,.mp3,.flac,.m4a,.wav,.ogg,.lrc,.png,.jpg,.jpeg,.webp"
        @change="pick"
      />
      <input ref="directory" hidden type="file" multiple webkitdirectory @change="pick" />
      <div class="import-buttons">
        <button type="button" class="solid" :disabled="busy" @click="inputs.click()">
          <Upload :size="17" />
          选择文件
        </button>
        <button type="button" class="pill" :disabled="busy" @click="directory.click()">
          <FolderOpen :size="17" />
          选择文件夹
        </button>
      </div>
      <p>也可拖入多首歌曲，自动匹配同名封面和 LRC 歌词。</p>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="queue.length && !audio" class="batch-review">
      <p role="status">
        {{
          report ||
          (busy
            ? '已处理 ' + progress + ' 首'
            : '待导入 ' + available.length + ' 首 · 共选中 ' + queue.length + ' 首')
        }}
      </p>
      <ul>
        <li v-for="(row, i) in queue" :key="i">
          <b>{{ row.file.name }}</b>
          <small>
            {{
              row.status ||
              [row.image ? '封面' : '', row.lrc ? '歌词' : ''].filter(Boolean).join(' · ')
            }}
          </small>
        </li>
      </ul>
      <button v-if="busy" class="pill" :disabled="stopping" @click="stopping = true">
        {{ stopping ? '正在停止' : '停止导入' }}
      </button>
      <button v-else-if="available.length" class="solid" :disabled="busy" @click="batch">
        确认导入
      </button>
      <button v-else class="solid" @click="emit('close')">完成</button>
    </div>
    <form v-else-if="audio" :key="audio.name" class="import-form" @submit.prevent="submit">
      <div class="import-preview">
        <img v-if="preview" :src="preview" alt="待导入封面" />
        <div>
          <b>{{ audio.name }}</b>
          <small role="status">
            {{
              reading
                ? '正在读取音频信息…'
                : [
                    preview ? '已匹配封面' : '使用默认封面',
                    lrc
                      ? '已匹配 LRC'
                      : embedded.lyrics?.length
                        ? '内嵌同步歌词'
                        : embedded.plainLyrics
                          ? '内嵌歌词'
                          : '未找到歌词',
                  ].join(' · ')
            }}
          </small>
        </div>
      </div>
      <label>
        歌名
        <input v-model="title" required maxlength="160" />
      </label>
      <label>
        歌手
        <input v-model="artist" placeholder="选填" />
      </label>
      <details>
        <summary>添加或更换封面与歌词</summary>
        <label>
          同步歌词（选填） {{ lrc?.name }}
          <input type="file" accept=".lrc" @change="lrc = $event.target.files[0]" />
        </label>
        <label>
          封面（选填） {{ image?.name }}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            @change="image = $event.target.files[0]"
          />
        </label>
      </details>
      <button class="solid" :disabled="busy || reading">
        {{ busy ? '正在导入…' : '导入并播放' }}
      </button>
    </form>
    <p v-else class="import-hint">音乐仅保存在当前浏览器。文件名和大小均相同的音频会跳过。</p>
  </Modal>
</template>

<style scoped>
.import-drop {
  padding: 26px 12px;
  text-align: center;
  border: 1px dashed #c6c6bc;
  border-radius: 18px;
  background: #f7f7f4;
  margin-bottom: 16px;
}
.import-buttons {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
.import-buttons button {
  display: flex;
  align-items: center;
  gap: 6px;
  border-radius: 25px;
}
.import-drop p,
.import-hint,
.batch-review p {
  font-size: 13px;
  color: #686864;
  line-height: 1.6;
  margin: 12px 0 0;
}
.batch-review ul {
  padding: 0;
  max-height: 36dvh;
  overflow: auto;
}
.batch-review li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid #14141415;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.batch-review small {
  max-width: 50%;
  flex: none;
}
.import-form {
  overflow-wrap: anywhere;
}
.import-drop input[hidden] {
  display: none;
}

.import-preview {
  display: flex;
  gap: 16px;
  align-items: center;
  margin: 14px 0 20px;
}
.import-preview img {
  width: 78px;
  height: 78px;
  object-fit: cover;
  border-radius: 9px;
  flex: none;
}
.import-preview b {
  font-size: 15px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.import-preview small {
  display: block;
  font-size: 13px;
  margin-top: 6px;
  color: #696964;
}
.import-form summary {
  cursor: pointer;
  font-size: 14px;
  padding: 12px 0;
}
.import-form details {
  margin: 8px 0 15px;
}
.import-form input[type='file'] {
  max-width: 100%;
}
.import-form .solid {
  width: 100%;
}
</style>
