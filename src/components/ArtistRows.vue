<script setup>
import FavoriteButton from './FavoriteButton.vue'
import { MoreHorizontal } from 'lucide-vue-next'
import { time } from '../persistence'
import { usePlayer } from '../stores/music'
defineProps({ showArtist: Boolean, tracks: { type: Array, required: true } })
const emit = defineEmits(['play', 'more'])
const player = usePlayer()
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
      <FavoriteButton :song="song" />
      <button data-hint
        aria-haspopup="dialog"
        :aria-label="song.title + ' 更多操作'"
        @click="emit('more', song)"
      >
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
