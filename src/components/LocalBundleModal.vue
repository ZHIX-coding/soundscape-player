<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { Archive, Check, Download, FileArchive, Upload } from 'lucide-vue-next'
import Modal from './Modal.vue'
import { songs } from '../data/songs'
import {
  buildMigrationZip,
  formatBytes,
  inspectBundleZip,
  restoreBundleZip,
  triggerBlobDownload,
} from '../data/bundle'
import { useMusic, usePlayer } from '../stores/music'

const props = defineProps({
  initialFile: { type: Object, default: null },
  initialTab: { type: String, default: '' },
})
const emit = defineEmits(['close', 'restored'])

const music = useMusic()
const player = usePlayer()

const byId = computed(() => new Map(songs.map((s) => [s.id, s])))
const localSongs = computed(() => songs.filter((s) => s.id.startsWith('local-')))

const audioSources = computed(() => {
  const items = []
  const favCatalogIds = music.favorites.filter(
    (id) => !String(id).startsWith('local-') && byId.value.has(id),
  )
  if (favCatalogIds.length) {
    items.push({
      id: 'favorites',
      name: '我喜欢的音乐',
      ids: favCatalogIds,
    })
  }
  for (const list of music.lists) {
    const ids = list.songIds.filter((id) => !String(id).startsWith('local-') && byId.value.has(id))
    if (ids.length) {
      items.push({
        id: list.id,
        name: list.name,
        ids,
      })
    }
  }
  return items
})

const selectedSources = ref(new Set(audioSources.value.map((src) => src.id)))

const selectedCatalogIds = computed(() => {
  const ids = []
  for (const src of audioSources.value) {
    if (selectedSources.value.has(src.id)) ids.push(...src.ids)
  }
  return [...new Set(ids)]
})

function toggleSource(id) {
  const next = new Set(selectedSources.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedSources.value = next
}

const totalStatCount = computed(() =>
  Math.max(
    player.recent.length,
    Object.values(player.listenCounts).filter((n) => Number(n) > 0).length,
  ),
)

const tab = ref(
  props.initialFile
    ? 'import'
    : props.initialTab ||
        (localSongs.value.length || audioSources.value.length ? 'export' : 'import'),
)

// Export options
const expTracks = ref(localSongs.value.length > 0)
const expCollection = ref(true)
const expStats = ref(true)

watch(
  () => localSongs.value.length,
  (len) => {
    if (!len) expTracks.value = false
  },
)

const totalPackedTrackCount = computed(
  () => (expTracks.value ? localSongs.value.length : 0) + selectedCatalogIds.value.length,
)

const estimatedBytes = computed(() => {
  let bytes = expTracks.value
    ? localSongs.value.reduce((sum, s) => sum + (Number(s.fileSize) || 0), 0)
    : 0
  for (const id of selectedCatalogIds.value) {
    const song = byId.value.get(id)
    // Built-in MP3s are ~128kbps (~16KB/sec) + ~100KB cover
    if (song) bytes += Math.round((Number(song.duration) || 180) * 16500 + 100000)
  }
  return bytes
})

const canExport = computed(
  () =>
    totalPackedTrackCount.value > 0 ||
    (expCollection.value && (music.lists.length > 0 || music.favorites.length > 0)) ||
    (expStats.value && totalStatCount.value > 0),
)

// Import state
const zipInput = ref(null)
const inspected = shallowRef(null)
const impTracks = ref(true)
const impCollection = ref(true)
const impStats = ref(true)

const busy = ref(false)
const stepDone = ref(0)
const stepTotal = ref(0)
const error = ref('')
const resultNote = ref('')

function switchTab(next) {
  tab.value = next
  error.value = ''
}

async function loadZipFile(file) {
  if (!file || busy.value) return
  error.value = ''
  resultNote.value = ''
  inspected.value = null
  busy.value = true
  try {
    const info = await inspectBundleZip(file)
    inspected.value = info
    impTracks.value = info.summary.trackCount > 0
    impCollection.value = info.summary.hasCollection
    impStats.value = info.summary.hasStats
  } catch (e) {
    error.value = e.message || '无法读取该压缩包，请确认选择了有效的 .zip 文件'
  } finally {
    busy.value = false
  }
}

function onPickFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (file) loadZipFile(file)
}

function onDropZip(event) {
  const file = event.dataTransfer?.files?.[0]
  if (file) loadZipFile(file)
}

onMounted(() => {
  if (props.initialFile) loadZipFile(props.initialFile)
})

async function handleExport() {
  if (busy.value || !canExport.value) return
  busy.value = true
  error.value = ''
  resultNote.value = ''
  stepDone.value = 0
  stepTotal.value = 0
  try {
    const { blob, fileName, trackCount } = await buildMigrationZip({
      includeTracks: expTracks.value && localSongs.value.length > 0,
      catalogTrackIds: selectedCatalogIds.value,
      includeCollection: expCollection.value,
      includeStats: expStats.value,
      music,
      player,
      onProgress(done, total) {
        stepDone.value = done
        stepTotal.value = total
      },
    })
    triggerBlobDownload(blob, fileName)
    music.notify(
      trackCount
        ? `已打包导出 ${trackCount} 首歌曲压缩包（${formatBytes(blob.size)}）`
        : '已导出歌单与统计配置包',
    )
    resultNote.value = `已开始下载 ${fileName}（共 ${trackCount} 首歌曲 · ${formatBytes(blob.size)}）`
  } catch (e) {
    error.value = e.message || '打包导出失败，请重试'
  } finally {
    busy.value = false
  }
}

const canRestore = computed(() => {
  const info = inspected.value
  if (!info) return false
  if (info.kind === 'archive') return info.summary.trackCount > 0
  return (
    (impTracks.value && info.summary.trackCount > 0) ||
    (impCollection.value && info.summary.hasCollection) ||
    (impStats.value && info.summary.hasStats)
  )
})

async function handleRestore() {
  if (busy.value || !inspected.value || !canRestore.value) return
  busy.value = true
  error.value = ''
  resultNote.value = ''
  stepDone.value = 0
  stepTotal.value = inspected.value.summary.trackCount
  try {
    const res = await restoreBundleZip(
      inspected.value,
      {
        importTracks: impTracks.value,
        importCollection: impCollection.value,
        importStats: impStats.value,
        music,
        player,
      },
      (done, total) => {
        stepDone.value = done
        stepTotal.value = total
      },
    )
    const parts = []
    if (res.importedTracks) parts.push(`导入 ${res.importedTracks} 首歌曲`)
    if (res.skippedTracks) parts.push(`匹配已有曲目 ${res.skippedTracks} 首`)
    if (res.mergedPlaylists) parts.push(`同步 ${res.mergedPlaylists} 个歌单`)
    const summaryText = parts.length ? parts.join('，') : '已同步备份数据'
    music.notify(summaryText)
    if (res.importedTracks) emit('restored')
    emit('close')
  } catch (e) {
    error.value = e.message || '导入迁移包失败，请检查文件是否完整'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Modal title="打包导出与跨设备迁移" panel-class="bundle-modal" @close="!busy && emit('close')">
    <div class="bundle-panel">
      <div class="bundle-tabs" role="tablist" aria-label="迁移操作">
        <button
          type="button"
          role="tab"
          :aria-selected="tab === 'export'"
          :class="{ active: tab === 'export' }"
          :disabled="busy"
          @click="switchTab('export')"
        >
          <Download :size="15" />
          导出 .zip 包
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="tab === 'import'"
          :class="{ active: tab === 'import' }"
          :disabled="busy"
          @click="switchTab('import')"
        >
          <Upload :size="15" />
          导入还原
        </button>
      </div>

      <div v-if="tab === 'export'" class="bundle-section">
        <div class="bundle-stats" aria-label="当前准备打包内容">
          <div class="bundle-stat">
            <small>打包歌曲数</small>
            <strong>
              {{ totalPackedTrackCount }}
              <span>首</span>
            </strong>
          </div>
          <div class="bundle-stat">
            <small>收藏 / 歌单</small>
            <strong>{{ music.favorites.length }} / {{ music.lists.length }}</strong>
          </div>
          <div class="bundle-stat">
            <small>预计大小</small>
            <strong>{{ totalPackedTrackCount ? formatBytes(estimatedBytes) : '< 10 KB' }}</strong>
          </div>
        </div>

        <div class="bundle-checks" role="group" aria-label="选择要装入压缩包的内容">
          <label v-if="localSongs.length" class="bundle-check">
            <input v-model="expTracks" type="checkbox" :disabled="busy" />
            <div>
              <b>本地上传的歌曲文件（{{ localSongs.length }} 首）</b>
              <small>导出音频本体、封面图片与同步 LRC 歌词文件</small>
            </div>
          </label>

          <div v-if="audioSources.length" class="source-group">
            <div class="source-head">
              <b>导出收藏与歌单里的内置歌曲（MP3 + 封面 + LRC）</b>
              <small>勾选后会把对应歌曲的真实音频、封面和歌词打包进 tracks/ 文件夹</small>
            </div>
            <div class="source-pills">
              <button
                v-for="src in audioSources"
                :key="src.id"
                type="button"
                class="source-pill"
                :aria-pressed="selectedSources.has(src.id)"
                :disabled="busy"
                @click="toggleSource(src.id)"
              >
                <Check v-if="selectedSources.has(src.id)" :size="13" />
                {{ src.name }}
                <span>{{ src.ids.length }} 首</span>
              </button>
            </div>
          </div>
          <p v-else-if="!localSongs.length" class="empty-tracks-tip">
            提示：先在曲库给喜欢的歌点红心、建歌单，或在「本地」导入音频后，即可将真实 MP3
            歌曲打包进 .zip。
          </p>

          <label class="bundle-check">
            <input v-model="expCollection" type="checkbox" :disabled="busy" />
            <div>
              <b>附带歌单编排与收藏清单</b>
              <small>
                {{ music.favorites.length }} 首收藏 ·
                {{ music.lists.length }} 个歌单，供另一台声境一键还原
              </small>
            </div>
          </label>

          <label class="bundle-check">
            <input v-model="expStats" type="checkbox" :disabled="busy" />
            <div>
              <b>附带听歌次数与最近播放统计</b>
              <small>共 {{ totalStatCount }} 条播放记录</small>
            </div>
          </label>
        </div>

        <p v-if="error" class="bundle-error" role="alert">{{ error }}</p>
        <p v-if="resultNote" class="bundle-ok" role="status">
          <Check :size="15" />
          {{ resultNote }}
        </p>

        <div class="bundle-footer">
          <small v-if="busy && stepTotal">正在打包文件 {{ stepDone }} / {{ stepTotal }}…</small>
          <small v-else-if="busy">正在读取音频与封面资源…</small>
          <button
            type="button"
            class="solid bundle-submit"
            :disabled="busy || !canExport"
            @click="handleExport"
          >
            <Archive :size="16" />
            {{
              busy
                ? '正在生成压缩包…'
                : totalPackedTrackCount
                  ? `打包下载 ${totalPackedTrackCount} 首歌 (.zip)`
                  : '仅导出歌单配置 (.zip)'
            }}
          </button>
        </div>
      </div>

      <div v-else class="bundle-section">
        <div class="bundle-drop" @dragover.prevent @drop.prevent="onDropZip">
          <input
            ref="zipInput"
            hidden
            type="file"
            accept=".zip,application/zip"
            @change="onPickFile"
          />
          <FileArchive :size="28" class="bundle-drop-icon" />
          <p v-if="inspected">
            <b>{{ inspected.fileName }}</b>
            <small>{{ formatBytes(inspected.fileSize) }}</small>
          </p>
          <p v-else>
            <b>拖入 .zip 迁移包，或点击选择文件</b>
            <small>支持声境导出的迁移包，也支持直接导入含 MP3 / LRC / 封面的普通 .zip 压缩包</small>
          </p>
          <button type="button" class="bundle-pick" :disabled="busy" @click="zipInput.click()">
            {{ inspected ? '重新选择 .zip' : '选择 .zip 文件' }}
          </button>
        </div>

        <p v-if="error" class="bundle-error" role="alert">{{ error }}</p>

        <div v-if="inspected" class="bundle-preview">
          <div class="preview-head">
            <span>
              {{
                inspected.kind === 'bundle' ? '已识别：声境跨设备迁移包' : '已识别：普通音频压缩包'
              }}
            </span>
          </div>

          <div v-if="inspected.kind === 'bundle'" class="bundle-checks">
            <label v-if="inspected.summary.trackCount" class="bundle-check">
              <input v-model="impTracks" type="checkbox" :disabled="busy" />
              <div>
                <b>还原包内歌曲（{{ inspected.summary.trackCount }} 首）</b>
                <small>自动恢复音频、封面与同步歌词，内置或已存在的相同曲目自动跳过</small>
              </div>
            </label>

            <label v-if="inspected.summary.hasCollection" class="bundle-check">
              <input v-model="impCollection" type="checkbox" :disabled="busy" />
              <div>
                <b>
                  合并收藏与歌单（{{ inspected.summary.favoriteCount }} 首收藏 ·
                  {{ inspected.summary.playlistCount }} 个歌单）
                </b>
                <small>同名歌单自动合并去重，不会覆盖删除你现有的歌单曲目</small>
              </div>
            </label>

            <label v-if="inspected.summary.hasStats" class="bundle-check">
              <input v-model="impStats" type="checkbox" :disabled="busy" />
              <div>
                <b>同步听歌统计（{{ inspected.summary.statCount }} 条记录）</b>
                <small>合并历史有效播放次数与最近播放列表</small>
              </div>
            </label>
          </div>

          <p v-else class="archive-note">
            共检测到
            <b>{{ inspected.summary.trackCount }}</b>
            首音频
            <template v-if="inspected.summary.coverCount">
              · {{ inspected.summary.coverCount }} 张同名封面
            </template>
            <template v-if="inspected.summary.lrcCount">
              · {{ inspected.summary.lrcCount }} 份同名 LRC 歌词
            </template>
          </p>

          <div class="bundle-footer">
            <small v-if="busy && stepTotal">正在导入 {{ stepDone }} / {{ stepTotal }}…</small>
            <button
              type="button"
              class="solid bundle-submit"
              :disabled="busy || !canRestore"
              @click="handleRestore"
            >
              <Upload :size="16" />
              {{ busy ? '正在还原数据…' : '确认导入还原' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.bundle-panel {
  --line-subtle: #14141614;
  --label-ink: #76767c;
  --value-ink: #161618;
  --tabs-bg: #eff0f2;
  --tab-ink: #5e5e64;
  --tab-active-bg: #18181a;
  --tab-active-ink: #ffffff;
  --surface-subtle: #f6f7f9;
  --border-dashed: #cfd1d8;
}

.bundle-tabs {
  display: inline-grid;
  grid-template-columns: auto auto;
  gap: 3px;
  padding: 3px;
  margin-bottom: 16px;
  border-radius: 999px;
  background: var(--tabs-bg);
}

.bundle-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 16px;
  border-radius: 999px;
  font-size: 13.5px;
  font-weight: 550;
  color: var(--tab-ink);
  transition:
    background 160ms ease,
    color 160ms ease;
}

.bundle-tabs button:hover:not(.active, :disabled) {
  background: #1414160a;
  color: var(--value-ink);
  filter: none;
}

.bundle-tabs button.active {
  background: var(--tab-active-bg);
  color: var(--tab-active-ink);
  font-weight: 650;
  box-shadow: 0 2px 6px #1414161f;
}

.bundle-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 4px 0 15px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--line-subtle);
}

.bundle-stat {
  padding: 0 12px;
  min-width: 0;
}

.bundle-stat:first-child {
  padding-left: 2px;
}

.bundle-stat + .bundle-stat {
  border-left: 1px solid var(--line-subtle);
}

.bundle-stat small {
  display: block;
  font-size: 12px;
  color: var(--label-ink);
  margin-bottom: 4px;
}

.bundle-stat strong {
  display: block;
  font-size: 19px;
  font-weight: 700;
  color: var(--value-ink);
  letter-spacing: -0.02em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bundle-stat strong span {
  margin-left: 3px;
  font-size: 12px;
  font-weight: 500;
  color: var(--label-ink);
}

.bundle-checks {
  display: grid;
  gap: 2px;
}

.bundle-check {
  display: flex !important;
  align-items: flex-start;
  gap: 11px;
  margin: 0 !important;
  padding: 11px 4px;
  border-bottom: 1px solid var(--line-subtle);
  cursor: pointer;
}

.bundle-check input[type='checkbox'] {
  width: 16px !important;
  height: 16px;
  margin: 3px 0 0 !important;
  flex: none;
  accent-color: #18181a;
}

.bundle-check b,
.source-head b {
  display: block;
  font-size: 13.5px;
  color: var(--value-ink);
  line-height: 1.4;
}

.bundle-check small,
.source-head small {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  color: var(--label-ink);
  line-height: 1.5;
}

.source-group {
  padding: 11px 4px 13px;
  border-bottom: 1px solid var(--line-subtle);
}

.source-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 10px;
}

.source-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid #dcdde2;
  background: #ffffff;
  color: var(--tab-ink);
  font-size: 12.5px;
  font-weight: 550;
}

.source-pill:hover:not(:disabled) {
  border-color: #a3a5af;
  filter: none;
}

.source-pill[aria-pressed='true'] {
  background: var(--tab-active-bg);
  border-color: var(--tab-active-bg);
  color: var(--tab-active-ink);
}

.source-pill span {
  opacity: 0.72;
  font-size: 11.5px;
}

.empty-tracks-tip {
  margin: 6px 0 !important;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--surface-subtle);
  color: var(--label-ink);
  font-size: 12.5px;
  line-height: 1.55;
}

.bundle-drop {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 22px 16px;
  text-align: center;
  border: 1.5px dashed var(--border-dashed);
  border-radius: 14px;
  background: var(--surface-subtle);
}

.bundle-drop input[hidden] {
  display: none;
}

.bundle-drop-icon {
  color: var(--label-ink);
}

.bundle-drop p {
  margin: 0 !important;
  display: grid;
  gap: 4px;
}

.bundle-drop b {
  font-size: 14px;
  color: var(--value-ink);
  overflow-wrap: anywhere;
}

.bundle-drop small {
  font-size: 12px;
  color: var(--label-ink);
  line-height: 1.5;
}

.bundle-pick {
  padding: 7px 16px;
  border-radius: 999px;
  border: 1px solid var(--border-dashed);
  background: #ffffff;
  color: var(--value-ink);
  font-size: 13px;
  font-weight: 550;
}

.bundle-pick:hover:not(:disabled) {
  border-color: #9fa2ad;
  filter: none;
}

.bundle-preview {
  margin-top: 14px;
}

.preview-head {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--label-ink);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line-subtle);
}

.archive-note {
  margin: 12px 0 4px !important;
  font-size: 13.5px;
  color: var(--value-ink);
}

.bundle-error {
  margin: 12px 0 0 !important;
  font-size: 13px;
  color: #b4233c;
}

.bundle-ok {
  margin: 12px 0 0 !important;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #1c6b43;
}

.bundle-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 16px;
}

.bundle-footer small {
  margin-right: auto;
  font-size: 12.5px;
  color: var(--label-ink);
  font-variant-numeric: tabular-nums;
}

.bundle-submit {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 13.5px;
  font-weight: 600;
}
</style>
