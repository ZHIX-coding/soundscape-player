<script setup>
import { computed, ref, watch } from 'vue'
import {
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  ListMusic,
  Volume2,
  VolumeX,
  PanelsTopLeft,
  PictureInPicture2,
} from 'lucide-vue-next'
import RecentButton from './RecentButton.vue'
import FavoriteButton from './FavoriteButton.vue'
import { queueLocation } from '../browseOrigin'
import { vHorizontalSwipe } from '../horizontalSwipe'
import { lyricAt } from '../data/lrc'
import { time } from '../persistence'
import { useFloatingBall } from '../stores/floatingBall'
import { usePlayer } from '../stores/music'

const props = defineProps({
  playerRoute: { type: Object, required: true },
})
const origin = computed(() => props.playerRoute.query.from)
const volumeOpen = ref(false)
const volumeBox = ref(null)
const volumeButton = ref(null)
const emit = defineEmits(['queue'])
function closeVolume() {
  volumeOpen.value = false
  volumeButton.value?.focus()
}
watch(origin, () => {
  volumeOpen.value = false
  clearSeekHover()
})
watch(volumeOpen, (open, _, onCleanup) => {
  if (!open) return
  function dismiss(event) {
    if (volumeOpen.value && !volumeBox.value?.contains(event.target)) volumeOpen.value = false
  }
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
  onCleanup(() => {
    document.removeEventListener('pointerdown', dismiss)
    document.removeEventListener('focusin', dismiss)
  })
})

const player = usePlayer()
const fb = useFloatingBall()
const volumePercent = computed(() => Math.round(player.volume * 100))
const duration = computed(() => (Number.isFinite(player.duration) ? player.duration : 0))
const progress = computed(() =>
  duration.value > 0 ? Math.min(100, (player.position / duration.value) * 100) : 0,
)
const hoverRatio = ref(null)
const tooltipPercent = computed(() =>
  hoverRatio.value === null ? progress.value : hoverRatio.value * 100,
)
const tooltipTime = computed(() =>
  hoverRatio.value === null ? player.position : hoverRatio.value * duration.value,
)

const previewLine = computed(() =>
  hoverRatio.value === null ? '' : lyricAt(player.song?.lyrics, tooltipTime.value),
)
watch(() => player.id, clearSeekHover)
function trackSeekHover(event) {
  if (!duration.value) return
  const rect = event.currentTarget.getBoundingClientRect()
  if (!rect.width) return
  hoverRatio.value = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
}

function clearSeekHover() {
  hoverRatio.value = null
}
</script>

<template>
  <footer class="home-dock" aria-label="播放与收藏">
    <RouterLink
      v-if="player.song"
      v-horizontal-swipe="{ step: player.step, enabled: () => player.queue.length > 1 }"
      aria-label="正在播放"
      class="home-dock-track is-link"
      :to="playerRoute"
    >
      <img :src="player.song.cover" alt="" />
      <span class="home-dock-meta">
        <b>{{ player.song.title }}</b>
        <span>{{ player.song.artist }}</span>
      </span>
    </RouterLink>
    <div v-else class="home-dock-track">
      <img v-if="player.song" :src="player.song.cover" alt="" />
      <span v-else class="home-dock-placeholder" aria-hidden="true"><Music2 /></span>
      <span class="home-dock-meta">
        <b>{{ player.song?.title || '暂无曲目' }}</b>
        <span v-if="player.song">{{ player.song.artist }}</span>
      </span>
    </div>
    <div class="home-dock-transport">
      <button
        type="button"
        class="home-icon"
        aria-label="上一首"
        :disabled="!player.song"
        @click="player.step(-1)"
      >
        <SkipBack aria-hidden="true" />
      </button>
      <button
        type="button"
        class="home-icon home-dock-play"
        :aria-label="player.playing ? '暂停' : '播放'"
        :disabled="!player.song"
        @click="player.toggle"
      >
        <Pause v-if="player.playing" aria-hidden="true" />
        <Play v-else aria-hidden="true" />
      </button>
      <button
        type="button"
        class="home-icon"
        aria-label="下一首"
        :disabled="!player.song"
        @click="player.step(1)"
      >
        <SkipForward aria-hidden="true" />
      </button>
    </div>
    <div class="home-dock-actions">
      <FavoriteButton class="home-icon home-dock-heart" current :song="player.song" />
      <button class="home-icon" aria-label="队列列表" data-hint @click="emit('queue')">
        <ListMusic />
      </button>
      <RouterLink class="home-icon" :to="queueLocation(origin)" aria-label="队列拼贴" data-hint>
        <PanelsTopLeft aria-hidden="true" />
      </RouterLink>
      <div ref="volumeBox" class="home-volume" @keydown.esc.prevent="closeVolume">
        <button
          ref="volumeButton"
          type="button"
          class="home-icon"
          aria-label="音量"
          data-hint
          :aria-expanded="volumeOpen"
          @click="volumeOpen = !volumeOpen"
        >
          <Volume2 v-if="player.volume" />
          <VolumeX v-else />
        </button>
        <div
          v-if="volumeOpen"
          class="home-popover home-volume-panel"
          :style="{ '--vol': volumePercent + '%' }"
        >
          <div class="home-volume-track">
            <div class="home-volume-rail">
              <span class="home-volume-fill"></span>
              <span class="home-volume-thumb"></span>
            </div>
            <input
              v-model.number="player.volume"
              type="range"
              min="0"
              max="1"
              step="0.01"
              aria-label="调节音量"
            />
          </div>
          <span>{{ volumePercent }}%</span>
        </div>
      </div>
      <RecentButton />
      <button
        v-if="fb.pipSupported"
        type="button"
        class="home-icon home-dock-pip"
        :class="{ 'is-pip-live': fb.pipActive }"
        data-pip-toggle
        :aria-label="fb.pipActive ? '收回桌面置顶悬浮窗' : '桌面置顶悬浮窗'"
        aria-description="悬浮于所有应用最上层"
        :aria-pressed="fb.pipActive"
        :aria-expanded="fb.confirmingPip"
        data-hint
        @click="fb.triggerFromButton($event)"
      >
        <PictureInPicture2 aria-hidden="true" />
      </button>
    </div>
    <div
      class="home-seek"
      :style="{
        '--home-progress': progress + '%',
        '--home-tip': tooltipPercent + '%',
      }"
      @pointermove="trackSeekHover"
      @pointerleave="clearSeekHover"
      @pointercancel="clearSeekHover"
      @pointerup="$event.pointerType === 'touch' && clearSeekHover()"
    >
      <span v-if="duration" class="home-seek-tip" aria-hidden="true">
        <b v-if="previewLine">{{ previewLine }}</b>
        {{ time(tooltipTime) }} / {{ time(duration) }}
      </span>
      <input
        type="range"
        min="0"
        :max="duration"
        step="0.1"
        :value="Math.min(duration, player.position)"
        :disabled="!duration"
        aria-label="播放进度"
        :aria-valuetext="time(player.position) + ' / ' + time(duration)"
        @input="player.seek($event.target.value)"
      />
    </div>
  </footer>
</template>
