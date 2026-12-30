<script setup>
import {
  defineAsyncComponent,
  computed,
  inject,
  ref,
  shallowRef,
  nextTick,
  onMounted,
  onUnmounted,
} from 'vue'
import {
  Archive,
  ListChecks,
  FolderOpen,
  Upload,
  Play,
  Pause,
  LayoutGrid,
  ArrowDownWideNarrow,
  FileAudio,
} from 'lucide-vue-next'
import { songs } from '../data/songs'
import { usePlayer } from '../stores/music'
import ImportTrack from '../components/ImportTrack.vue'
import ArtistRows from '../components/ArtistRows.vue'
import BatchManager from '../components/BatchManager.vue'
import TrackActions from '../components/TrackActions.vue'
import TrackViews from '../components/TrackViews.vue'
import SearchEmpty from '../components/SearchEmpty.vue'
const LocalBundleModal = defineAsyncComponent(() => import('../components/LocalBundleModal.vue'))
const player = usePlayer(),
  search = inject('search'),
  view = inject('localView')
const managing = ref(false)
const bundleOpen = ref(false)
const bundleTab = ref('')
const bundleFile = shallowRef(null)

function openBundle(tab = '', file = null) {
  bundleTab.value = tab
  bundleFile.value = file
  bundleOpen.value = true
}

function closeBundle() {
  bundleOpen.value = false
  bundleFile.value = null
}
const files = shallowRef(null),
  folder = ref(null),
  selected = ref(null),
  dragging = ref(false)
const catalog = computed(() =>
  songs
    .filter((t) => t.id.startsWith('local-'))
    .sort((a, b) => (b.importedAt || 0) - (a.importedAt || 0)),
)
const matches = computed(() => {
  const terms = search.value.trim().toLowerCase().split(/\s+/)
  const list = catalog.value.filter((t) => {
    const text = [t.title, t.artist, t.album, t.fileName].join(' ').toLowerCase()
    return terms.every((q) => text.includes(q))
  })
  if (view.order === 'plays')
    list.sort(
      (a, b) => (Number(player.listenCounts[b.id]) || 0) - (Number(player.listenCounts[a.id]) || 0),
    )
  if (view.order === 'duration') list.sort((a, b) => a.duration - b.duration)
  if (['title', 'artist'].includes(view.order))
    list.sort((a, b) => a[view.order].localeCompare(b[view.order], 'zh-CN'))
  return list
})
const duration = computed(() => {
  const total = Math.round(catalog.value.reduce((sum, t) => sum + t.duration, 0))
  if (total < 60) return total + ' 秒'
  const mins = Math.floor(total / 60)
  return (mins >= 60 ? Math.floor(mins / 60) + ' 小时 ' : '') + (mins % 60) + ' 分钟'
})
const playing = computed(() => player.playing && player.isSameQueue(matches.value.map((t) => t.id)))
function play(song) {
  if (!song && playing.value) return player.toggle()
  player.playFromList((song || matches.value[0]).id, matches.value, { source: '本地音乐' })
}
function changeView(space) {
  if (space) view.top = window.scrollY
  view.space = space
  nextTick(() => window.scrollTo(0, space ? 0 : view.top))
}
function chooseFolder(e) {
  if (e.target.files.length) files.value = Array.from(e.target.files)
  e.target.value = ''
}
function over(e) {
  if (!e.dataTransfer?.types?.includes('Files')) return
  e.preventDefault()
  if (files.value || document.querySelector('dialog[open]')) return
  dragging.value = true
}
function clearDrag() {
  dragging.value = false
}
function leave(e) {
  if (
    !e.relatedTarget ||
    e.clientX <= 0 ||
    e.clientY <= 0 ||
    e.clientX >= window.innerWidth ||
    e.clientY >= window.innerHeight
  )
    dragging.value = false
}
function drop(e) {
  dragging.value = false
  if (!e.dataTransfer?.files?.length) return
  e.preventDefault()
  if (files.value || document.querySelector('dialog[open]')) return
  const dropped = Array.from(e.dataTransfer.files)
  if (dropped.length === 1 && /\.zip$/i.test(dropped[0].name)) {
    openBundle('import', dropped[0])
    return
  }
  files.value = dropped
}
const events = { dragover: over, dragleave: leave, drop, dragend: clearDrag, blur: clearDrag }
onMounted(() => {
  for (const [event, fn] of Object.entries(events)) window.addEventListener(event, fn)
})
onUnmounted(() => {
  for (const [event, fn] of Object.entries(events)) window.removeEventListener(event, fn)
})
const trackViews = inject('trackViews')
function imported() {
  const state = trackViews.get('local')
  if (state) {
    state.space = true
    state.x = null
  }
  search.value = ''
  view.order = 'recent'
  view.top = 0
  view.space = true
  nextTick(() => window.scrollTo(0, 0))
}
</script>
<template>
  <section v-if="view.space && matches.length" aria-label="本地音乐">
    <TrackViews
      memory-key="local"
      compact-gallery
      :tracks="matches"
      back-label="返回本地音乐"
      :play-label="playing ? '暂停播放' : '播放全部'"
      @back="changeView(false)"
      @play="play"
      @all="play"
    >
      <template #actions>
        <button aria-label="打包与迁移" data-hint @click="openBundle('export')">
          <Archive :size="19" />
        </button>
        <button aria-label="导入歌曲" data-hint @click="files = []">
          <Upload :size="19" />
        </button>
      </template>
      <div class="artist-page">
        <ArtistRows show-artist :tracks="matches" @play="play" @more="selected = $event" />
      </div>
    </TrackViews>
  </section>
  <section v-else class="local-library" :class="{ 'local-start': !catalog.length }">
    <header class="record-head">
      <div class="local-sleeve" aria-hidden="true">
        <div class="local-vinyl"></div>
        <img v-if="catalog.length" :src="catalog[0].cover" alt="" />
        <div v-else class="local-paper">
          <svg viewBox="0 0 200 200" fill="none">
            <g stroke="#fff9eb" stroke-width="1.3">
              <ellipse
                v-for="i in 26"
                :key="i"
                cx="100"
                cy="100"
                rx="82"
                ry="34"
                :transform="'rotate(' + i * 6.92 + ' 100 100)'"
              />
            </g>
          </svg>
        </div>
      </div>
      <div class="record-copy">
        <h1>本地音乐</h1>
        <p v-if="catalog.length">{{ catalog.length }} 首 · {{ duration }}</p>
        <p v-else>拖入音乐文件，自动匹配同名封面和歌词</p>
        <div class="record-actions">
          <button class="primary" @click="files = []">
            <Upload />
            导入歌曲
          </button>
          <button @click="folder.click()">
            <FolderOpen />
            选择文件夹
          </button>
          <button @click="openBundle()">
            <Archive />
            打包与迁移
          </button>
          <input ref="folder" hidden type="file" webkitdirectory multiple @change="chooseFolder" />
        </div>
        <small v-if="!catalog.length">仅保存在当前浏览器</small>
      </div>
    </header>
    <template v-if="catalog.length">
      <div v-if="matches.length" class="local-tools">
        <button data-compact-action :aria-label="playing ? '暂停播放' : '播放全部'" @click="play()">
          <Pause v-if="playing" fill="currentColor" />
          <Play v-else fill="currentColor" />
          <span class="action-label">{{ playing ? '暂停播放' : '播放全部' }}</span>
        </button>
        <label>
          <ArrowDownWideNarrow />
          <select v-model="view.order" aria-label="排序">
            <option value="recent">最近导入</option>
            <option value="plays">按常听</option>
            <option value="artist">按歌手</option>
            <option value="title">按曲名</option>
            <option value="duration">按时长</option>
          </select>
        </label>
        <button aria-label="打包与迁移" data-hint @click="openBundle('export')">
          <Archive />
        </button>
        <button aria-label="批量管理" data-hint @click="managing = true">
          <ListChecks />
        </button>
        <button aria-label="空间视图" data-hint @click="changeView(true)">
          <LayoutGrid />
        </button>
      </div>
      <div v-if="matches.length" class="artist-page">
        <ArtistRows show-artist :tracks="matches" @play="play" @more="selected = $event" />
      </div>
      <SearchEmpty v-else>没有匹配的本地音乐</SearchEmpty>
    </template>
  </section>
  <BatchManager v-if="managing" :tracks="matches" @close="managing = false" />
  <div v-if="dragging" class="drop-overlay">
    <FileAudio />
    松开即可预览导入内容
  </div>
  <TrackActions v-if="selected" :song="selected" @close="selected = null" />
  <ImportTrack v-if="files" :files="files" @close="files = null" @imported="imported" />
  <LocalBundleModal
    v-if="bundleOpen"
    :initial-tab="bundleTab"
    :initial-file="bundleFile"
    @close="closeBundle"
    @restored="imported"
  />
</template>
<style scoped>
.local-library {
  width: min(1100px, 92%);
  margin: auto;
  padding: 32px 0 136px;
  color: var(--home-ink);
}
.local-start {
  min-height: calc(100dvh - var(--home-header));
  display: grid;
  place-items: center;
  text-align: center;
  padding-block: 42px 122px;
}
.record-head {
  display: flex;
  align-items: center;
  gap: clamp(36px, 6vw, 84px);
}
.local-start .record-head {
  flex-direction: column;
  gap: clamp(28px, 5vh, 58px);
}
.local-sleeve {
  width: clamp(164px, 19vw, 224px);
  aspect-ratio: 1.31;
  position: relative;
  flex: none;
  isolation: isolate;
}
.local-start .local-sleeve {
  width: clamp(186px, min(36dvh, 54vw), 328px);
  transform: rotate(-6deg);
}
.local-sleeve img {
  width: 76.33588%;
}
.local-sleeve img,
.local-paper,
.local-vinyl {
  position: absolute;
  inset: 0 auto 0 0;
  width: auto;
  height: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 4px;
  box-shadow:
    0 12px 22px -8px #291d1940,
    0 2px 4px #27140a22;
}
.local-paper {
  background:
    linear-gradient(100deg, #0002, transparent 4%),
    radial-gradient(circle at 12% 90%, #621938, transparent 60%),
    linear-gradient(37deg, #61202e, #d44c32 55%, #ffac68);
  box-shadow:
    inset 2px 0 #fff3,
    0 16px 28px -9px #7c271841,
    0 2px 3px #471c151f;
}
.local-paper svg {
  width: 100%;
  height: 100%;
}
.local-vinyl {
  left: 23%;
  border-radius: 50%;
  z-index: -1;
  background:
    radial-gradient(
      circle,
      #eee 1.2%,
      #232121 1.6%,
      #ae4125 2%,
      #e56740 29%,
      #181718 29.5%,
      transparent 31%
    ),
    repeating-radial-gradient(circle, #fff1 0 0.5px, transparent 0.9px 2px),
    repeating-conic-gradient(
      from -16deg,
      #141414,
      #383838 22deg,
      #121212 53deg,
      #1c1c1c 96deg,
      #494949 125deg,
      #131313 158deg,
      #141414 180deg
    );
  border: 3px solid #1a1919;
}
.record-copy h1 {
  font-size: clamp(34px, 4.1vw, 54px);
  letter-spacing: -0.045em;
  line-height: 1.2;
  margin: 0;
}
.local-start h1 {
  font-size: clamp(30px, 4vw, 42px);
  line-height: 1.18;
  letter-spacing: -0.035em;
}
.record-copy p {
  color: #696964;
  line-height: 1.55;
  margin: 10px 0 24px;
  font-size: 15px;
  line-height: 1.6;
}
.record-copy small {
  display: block;
  color: #73736e;
  margin-top: 20px;
  font-size: 12px;
}
.record-actions,
.local-library button,
.local-tools,
.local-tools label {
  display: flex;
  align-items: center;
  gap: 9px;
}
.local-start .record-actions {
  justify-content: center;
}
.local-library button,
.local-tools label {
  font-size: 14px;
  font-weight: 550;
  color: inherit;
  min-height: 42px;
  justify-content: center;
}
.record-actions button {
  min-height: 44px;
  padding: 0 19px;
  border-radius: 30px;
  background: #eaeae7;
}
.record-actions .primary {
  background: #191918;
  color: white;
}
.local-library button svg,
.local-tools svg {
  width: 17px;
  height: 17px;
}
.local-tools {
  margin: 40px 0 8px;
  gap: 18px;
  border-bottom: 1px solid #14141415;
  padding-bottom: 8px;
}
.local-tools label {
  margin-left: auto;
  color: #64645e;
  gap: 5px;
}
.local-tools select {
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  padding: 8px 0;
  width: auto;
}
.local-tools button:last-child {
  width: 40px;
}
.local-tools button:last-child svg {
  width: 20px;
  height: 20px;
}
.local-library .artist-page {
  width: 100%;
  padding: 0;
}
.drop-overlay {
  position: fixed;
  inset: 12px;
  z-index: 2000;
  pointer-events: none;
  border-radius: 24px;
  background: #f6f6f4dd;
  backdrop-filter: blur(18px);
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 24px;
  font-size: 22px;
  border: 2px dashed #888;
}
.drop-overlay svg {
  width: 52px;
  height: 52px;
}
@media (prefers-reduced-motion: no-preference) {
  .local-vinyl,
  .record-actions button {
    transition: transform 0.45s cubic-bezier(0.2, 0.75, 0.28, 1);
  }
  .record-head:hover .local-vinyl,
  .record-head:focus-within .local-vinyl {
    transform: translateX(12%) rotate(28deg);
  }
  .record-actions button:hover {
    transform: translateY(-2px);
  }
}
@media (max-width: 630px) {
  .record-head {
    flex-direction: column;
    text-align: center;
    gap: 24px;
  }
  .local-sleeve {
    width: min(48vw, 21dvh);
  }
  .record-actions {
    justify-content: center;
  }
  .record-actions button {
    padding-inline: 14px;
    gap: 6px;
  }
  .record-copy p {
    font-size: 14px;
    margin: 8px 0 18px;
  }
  .local-tools {
    margin-top: 24px;
    gap: 8px;
  }
  .local-start {
    padding-block: 32px 110px;
  }
}

@media (max-width: 520px) {
  .local-start .record-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: min(100%, 340px);
    margin-inline: auto;
  }
  .record-actions button {
    padding-inline: 4px;
    white-space: nowrap;
    min-height: 46px;
  }
  .record-actions .primary {
    grid-column: 1 / -1;
  }
  .local-start {
    padding-block: clamp(12px, 4dvh, 32px) var(--home-clearance);
  }
}
@media (max-width: 520px) and (max-height: 660px) {
  .local-start {
    gap: 14px;
    padding-top: 12px;
  }
  .local-start .local-sleeve {
    width: clamp(105px, calc(100dvh - 448px), 186px);
  }
  .record-copy p {
    margin-block: 5px 12px;
  }
}
</style>
