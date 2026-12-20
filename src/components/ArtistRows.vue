<script setup>
import { Heart, MoreHorizontal } from 'lucide-vue-next'
import { time } from '../persistence'
import { useMusic, usePlayer } from '../stores/music'
defineProps({ showArtist: Boolean, tracks: { type: Array, required: true } })
const emit = defineEmits(['play', 'more'])
const player = usePlayer(),
  music = useMusic()
</script>
<template>
  <div class="artist-rows">
    <div
      v-for="(song, i) in tracks"
      :key="song.id"
      class="artist-song"
      data-track-row
      :class="{ active: song.id === player.id }"
    >
      <button class="artist-choose" @click="emit('play', song)">
        <small>{{ String(i + 1).padStart(2, '0') }}</small>
        <img :src="song.cover" alt="" />
        <span v-if="showArtist" class="row-meta">
          <b>{{ song.title }}</b>
          <small>{{ song.artist }}</small>
        </span>
        <b v-else>{{ song.title }}</b>
        <time>{{ time(song.duration) }}</time>
      </button>
      <button
        :aria-label="'收藏 ' + song.title"
        :aria-pressed="music.favorites.includes(song.id)"
        @click="music.favorite(song.id)"
      >
        <Heart />
      </button>
      <button :aria-label="song.title + ' 更多操作'" @click="emit('more', song)">
        <MoreHorizontal />
      </button>
    </div>
  </div>
</template>
<style scoped>
.row-meta {
  min-width: 0;
  display: grid;
  gap: 4px;
}
.row-meta small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
