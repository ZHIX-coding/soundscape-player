<script setup>
import { computed, inject } from 'vue'
import { Heart, Maximize2, Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-vue-next'
import { time } from '../persistence'
import { useMusic, usePlayer } from '../stores/music'

defineProps({ playerRoute: { type: Object, required: true }, inShell: Boolean })

const galleryDockInShell = inject('galleryDockInShell', false)
const music = useMusic()
const player = usePlayer()
const favorite = computed(() => music.favorites.includes(player.id))
const duration = computed(() => (Number.isFinite(player.duration) ? player.duration : 0))
const progress = computed(() =>
  duration.value > 0 ? Math.min(100, (player.position / duration.value) * 100) : 0,
)
</script>

<template>
  <footer v-if="inShell || !galleryDockInShell" class="home-dock" aria-label="播放与收藏">
    <div class="home-dock-track">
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
      <button
        type="button"
        class="home-icon home-dock-heart"
        aria-label="收藏当前曲目"
        :aria-pressed="favorite"
        :disabled="!player.song"
        @click="music.favorite(player.id)"
      >
        <Heart aria-hidden="true" />
      </button>
      <RouterLink v-if="player.song" class="home-icon" :to="playerRoute" aria-label="展开播放页">
        <Maximize2 aria-hidden="true" />
      </RouterLink>
    </div>
    <div class="home-seek" :style="{ '--home-progress': progress + '%' }">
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
