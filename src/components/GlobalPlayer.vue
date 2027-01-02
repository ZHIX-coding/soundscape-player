<script setup>
import ReorderGrip from './ReorderGrip.vue'
import { ref, computed, inject, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import {
  BookmarkPlus,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Keyboard,
  PictureInPicture2,
  ListMusic,
  PanelsTopLeft,
  ChevronUp,
  Repeat,
  ListOrdered,
  Shuffle,
  Repeat1,
  X,
  ChevronDown,
  Trash2,
  LocateFixed,
  SlidersHorizontal,
} from 'lucide-vue-next'
import { playerFromQueue, queueFromPlayer, queueLocation } from '../browseOrigin'
import { useMusic, usePlayer } from '../stores/music'
import { lyricAt } from '../data/lrc'
import { time } from '../persistence'
import { vHorizontalSwipe } from '../horizontalSwipe'
import Modal from './Modal.vue'
import { useFloatingBall } from '../stores/floatingBall'
import HomeFloatingDock from './HomeFloatingDock.vue'
defineProps({ compact: Boolean, nowPlaying: Boolean })
const route = useRoute()
const fb = useFloatingBall()
const p = usePlayer(),
  openShortcuts = inject('openShortcuts', () => {}),
  panel = ref('')
function togglePipFromSettings() {
  panel.value = ''
  fb.triggerFromButton()
}
const music = useMusic()
const savedQueue = ref(null)
const savedName = computed(
  () =>
    savedQueue.value &&
    music.lists.find((item) => item.id === savedQueue.value && p.isSameQueue(item.songIds))?.name,
)
const saveQueueLabel = computed(() => {
  if (!savedName.value) return '保存队列为歌单'
  return music.collectionSaved ? '已保存为歌单' : '歌单仅在当前页面保留'
})
function saveQueue() {
  if (savedName.value || !p.queue.length) return
  const base = '听歌记录 ' + new Date().toLocaleDateString('zh-CN')
  const names = new Set(music.lists.map((item) => item.name))
  let name = base
  for (let i = 2; names.has(name); i++) name = base + ' · ' + i
  const error = music.putList(null, name, '', '', p.queue)
  if (error) return music.notify(error)
  savedQueue.value = music.lists.at(-1).id
}
const preview = ref(null)
function previewSeek(event) {
  const range = event.currentTarget.getBoundingClientRect()
  if (!range.width || !p.song) return
  const x = Math.min(range.right, Math.max(range.left, event.clientX))
  const at = (p.duration * (x - range.left)) / range.width
  const bounds = event.currentTarget.closest('footer')?.getBoundingClientRect()
  if (!bounds) return
  preview.value = {
    at,
    x: Math.min(bounds.width - 84, Math.max(84, x - bounds.left)),
    text: lyricAt(p.song?.lyrics, at),
  }
}
const confirmingClear = ref(false)
const clearButton = ref(null)
const cancelButton = ref(null)
const discoverLink = ref(null)
const queueList = ref(null)
let queueScrollBeforeClear = 0
const progress = computed(() =>
  p.duration > 0 ? Math.min(100, (p.position / p.duration) * 100) : 0,
)
const canSwipe = () => p.queue.length > 1
const queuedTracks = computed(() => p.queuedTracks)
function locateCurrentTrack() {
  const list = queueList.value
  const row = list?.querySelector('.queue-row.current')
  if (!row) return
  list.scrollTop +=
    row.getBoundingClientRect().top -
    list.getBoundingClientRect().top -
    (list.clientHeight - row.offsetHeight) / 2
}
function revealQueueFocus(event) {
  const list = queueList.value
  const row = event.target.closest('.queue-row')
  if (!list || !row) return
  const view = list.getBoundingClientRect()
  const item = row.getBoundingClientRect()
  if (item.top < view.top) list.scrollTop -= view.top - item.top
  else if (item.bottom > view.bottom) list.scrollTop += item.bottom - view.bottom
}
async function moveInQueue(id, offset, button) {
  p.move(id, offset)
  await nextTick()
  if (!button.isConnected) return
  const target = button.disabled ? button.closest('.queue-row').querySelector('.track') : button
  target.focus({ preventScroll: true })
}
async function removeFromQueue(id, button) {
  const row = button.closest('.queue-row')
  const neighbor = row.nextElementSibling ?? row.previousElementSibling
  p.remove(id)
  await nextTick()
  neighbor?.querySelector('.track')?.focus({ preventScroll: true })
}
function closePanel() {
  if (confirmingClear.value) {
    cancelClear()
    return
  }
  panel.value = ''
}
async function requestClear() {
  queueScrollBeforeClear = queueList.value?.scrollTop ?? 0
  confirmingClear.value = true
  await nextTick()
  cancelButton.value?.focus()
}
async function cancelClear() {
  confirmingClear.value = false
  await nextTick()
  if (queueList.value) queueList.value.scrollTop = queueScrollBeforeClear
  clearButton.value?.focus({ preventScroll: true })
}
async function confirmClear() {
  p.clearQueue()
  confirmingClear.value = false
  await nextTick()
  discoverLink.value?.$el?.focus()
}
function changeTrack(offset) {
  if (canSwipe()) p.step(offset)
}
function cycle() {
  p.cycleMode()
}
</script>
<template>
  <HomeFloatingDock
    v-if="!compact && !nowPlaying"
    :player-route="{ path: '/player', query: { from: route.path } }"
    @queue="panel = '列表'"
  />
  <footer
    v-else-if="p.song"
    class="dock"
    :class="{ 'queue-dock': compact, 'now-dock': nowPlaying }"
    aria-label="播放控制"
  >
    <div v-if="!compact" class="timeline">
      <small>{{ time(p.position) }}</small>
      <input
        type="range"
        min="0"
        :max="p.duration"
        step="0.1"
        :value="p.position"
        :style="{ '--progress': progress + '%' }"
        aria-label="播放进度"
        :aria-valuetext="time(p.position) + ' / ' + time(p.duration)"
        @pointermove="previewSeek"
        @pointerleave="preview = null"
        @pointerup="$event.pointerType === 'touch' && (preview = null)"
        @pointercancel="preview = null"
        @blur="preview = null"
        @input="p.seek($event.target.value)"
      />
      <output v-if="preview" class="seek-tip" :style="{ left: preview.x + 'px' }">
        {{ time(preview.at) }} {{ preview.text }}
      </output>
      <small>{{ time(p.duration) }}</small>
    </div>
    <div class="dock-controls">
      <RouterLink
        v-if="!nowPlaying"
        v-horizontal-swipe="{ step: changeTrack, enabled: canSwipe }"
        class="track dock-track"
        :class="{ swipeable: canSwipe() }"
        :to="
          compact ? playerFromQueue(route.query) : { path: '/player', query: { from: route.path } }
        "
        aria-label="正在播放"
        :aria-description="canSwipe() ? '左右滑动、拖动或按方向键切换歌曲' : undefined"
        data-hint
        @keydown.left.prevent="changeTrack(-1)"
        @keydown.right.prevent="changeTrack(1)"
      >
        <img :src="p.song.cover" alt="" />
        <span>
          <b>{{ p.song.title }}</b>
          <small>{{ p.song.artist }}</small>
        </span>
        <ChevronUp :size="14" />
      </RouterLink>
      <div class="transport">
        <button class="icon" aria-label="上一首" @click="p.step(-1)"><SkipBack /></button>
        <button class="play" :aria-label="p.playing ? '暂停' : '播放'" @click="p.toggle">
          <Pause v-if="p.playing" />
          <Play v-else />
        </button>
        <button class="icon" aria-label="下一首" @click="p.step(1)"><SkipForward /></button>
      </div>
      <button
        v-if="nowPlaying"
        class="icon mobile-playback-settings"
        aria-label="播放设置"
        data-hint
        @click="panel = '播放设置'"
      >
        <SlidersHorizontal />
      </button>
      <div v-if="!compact" class="actions">
        <button class="icon wide-only" :aria-label="p.mode" data-hint @click="cycle">
          <Shuffle v-if="p.mode === '随机播放'" />
          <Repeat1 v-else-if="p.mode === '单曲循环'" />
          <ListOrdered v-else-if="p.mode === '顺序播放'" />
          <Repeat v-else />
        </button>
        <button class="icon wide-only" aria-label="音量" data-hint @click="panel = '音量'">
          <Volume2 v-if="p.volume" />
          <VolumeX v-else />
        </button>
        <button
          type="button"
          class="icon wide-only"
          aria-label="快捷键 (?)"
          data-hint
          @click="openShortcuts"
        >
          <Keyboard />
        </button>
        <button
          v-if="fb.pipSupported"
          class="icon wide-only dock-pip-btn"
          data-pip-toggle
          data-hint
          :class="{ 'is-pip-live': fb.pipActive }"
          :aria-label="fb.pipActive ? '收回桌面置顶悬浮窗' : '桌面置顶悬浮窗'"
          :aria-expanded="fb.confirmingPip"
          :aria-pressed="fb.pipActive"
          @click="fb.triggerFromButton"
        >
          <PictureInPicture2 />
        </button>
        <button class="icon" aria-label="队列列表" data-hint @click="panel = '列表'">
          <ListMusic />
        </button>
        <RouterLink class="icon" :to="queueFromPlayer(route.query)" aria-label="队列拼贴" data-hint>
          <PanelsTopLeft />
        </RouterLink>
      </div>
    </div>
  </footer>
  <button
    v-if="compact"
    class="wall-round wall-queue-button"
    aria-label="队列列表"
    data-hint
    @click="panel = '列表'"
  >
    <ListMusic />
  </button>
  <Modal
    v-if="panel"
    :title="panel"
    :panel-class="panel === '列表' ? 'queue-panel' : 'playback-panel'"
    @close="closePanel"
    @opened="locateCurrentTrack"
  >
    <template v-if="panel === '列表'" #heading>
      <h2>
        播放列表
        <span class="queue-count">{{ queuedTracks.length }} 首</span>
      </h2>
    </template>
    <template v-if="panel === '列表' && !confirmingClear && queuedTracks.length" #header-actions>
      <button
        type="button"
        class="icon"
        data-hint
        :aria-label="saveQueueLabel"
        :disabled="!!savedName"
        @click="saveQueue"
      >
        <BookmarkPlus :fill="savedName ? 'currentColor' : 'none'" />
      </button>
      <button
        class="icon"
        type="button"
        aria-label="定位当前曲目"
        data-hint
        @click="locateCurrentTrack"
      >
        <LocateFixed aria-hidden="true" />
      </button>
    </template>
    <label v-if="!confirmingClear" :class="{ 'queue-volume': panel === '列表' }">
      音量 {{ Math.round(p.volume * 100) }}%
      <input
        v-model.number="p.volume"
        type="range"
        min="0"
        max="1"
        step=".01"
        aria-label="调节音量"
      />
    </label>
    <div v-if="panel === '播放设置' && fb.pipSupported" class="pip-setting-row">
      <span>桌面悬浮窗</span>
      <button type="button" class="pill" data-pip-toggle @click="togglePipFromSettings">
        {{ fb.pipActive ? '收回小窗' : '开启小窗' }}
      </button>
    </div>
    <label v-if="panel === '播放设置'">
      播放模式
      <select v-model="p.mode">
        <option v-for="mode in p.modes" :key="mode">{{ mode }}</option>
      </select>
    </label>
    <template v-if="panel === '列表'">
      <div v-if="confirmingClear" class="queue-clear-confirm">
        <p>清空播放队列并停止当前播放？</p>
        <div class="queue-tools">
          <button ref="cancelButton" class="pill" type="button" @click="cancelClear">取消</button>
          <button class="pill queue-clear" type="button" @click="confirmClear">确认清空</button>
        </div>
      </div>
      <template v-else>
        <div class="queue-tools">
          <button v-if="compact" class="pill" @click="panel = ''">拼贴</button>
          <RouterLink v-else class="pill" :to="queueLocation(route.path)" @click="panel = ''">
            拼贴
          </RouterLink>
          <button class="pill" @click="cycle">{{ p.mode }}</button>
          <button
            v-if="queuedTracks.length"
            ref="clearButton"
            class="pill queue-clear queue-clear-trigger"
            type="button"
            @click="requestClear"
          >
            <Trash2 aria-hidden="true" />
            清空队列
          </button>
        </div>
        <div v-if="!queuedTracks.length" class="queue-panel-empty">
          <p>播放队列为空</p>
          <RouterLink ref="discoverLink" class="pill" to="/library" @click="panel = ''">
            去发现
          </RouterLink>
        </div>
        <template v-else>
          <div v-if="savedName" role="status" class="queue-origin">
            {{ music.collectionSaved ? '已保存至「' + savedName + '」' : saveQueueLabel }}
          </div>
          <div v-else-if="p.source || p.interruption" class="queue-origin">
            {{
              p.interruption
                ? p.pending.length
                  ? '搜索试听 · 接下来播放插播曲目'
                  : '搜索试听 · 结束后续播原曲'
                : '来自' + p.source
            }}
          </div>
          <label class="mobile-seek">
            进度 {{ time(p.position) }}
            <input
              type="range"
              :max="p.duration"
              :value="p.position"
              @input="p.seek($event.target.value)"
            />
          </label>
          <div
            ref="queueList"
            class="queue-list"
            role="region"
            aria-label="播放队列曲目"
            @focusin="revealQueueFocus"
          >
            <div
              v-for="(song, i) in queuedTracks"
              :key="song.id"
              class="queue-row"
              :data-track-id="song.id"
              :class="{ current: p.id === song.id }"
            >
              <ReorderGrip v-if="queuedTracks.length > 1" @move="p.move(song.id, $event)" />
              <button
                class="menu-item track"
                :aria-current="p.id === song.id ? 'true' : undefined"
                @click="p.select(song.id)"
              >
                <img :src="song.cover" alt="" loading="lazy" decoding="async" />
                <span>
                  <b>{{ song.title }}</b>
                  <small>{{ p.id === song.id ? '当前曲目 · ' : '' }}{{ song.artist }}</small>
                </span>
              </button>
              <button
                v-if="p.pending.includes(song.id)"
                class="pending-cancel"
                :aria-label="'取消插播 ' + song.title"
                data-hint
                @click="p.cancelNext(song.id)"
              >
                {{ p.pending[0] === song.id ? '下一首' : '插播' }} ×
              </button>
              <button
                class="icon"
                :aria-label="'上移 ' + song.title"
                :disabled="i === 0"
                @click="moveInQueue(song.id, -1, $event.currentTarget)"
              >
                <ChevronUp />
              </button>
              <button
                class="icon"
                :aria-label="'下移 ' + song.title"
                :disabled="i === queuedTracks.length - 1"
                @click="moveInQueue(song.id, 1, $event.currentTarget)"
              >
                <ChevronDown />
              </button>
              <button
                v-if="song.id !== p.id"
                class="icon"
                aria-label="移出队列"
                @click="removeFromQueue(song.id, $event.currentTarget)"
              >
                <X />
              </button>
            </div>
          </div>
        </template>
      </template>
    </template>
  </Modal>
</template>
