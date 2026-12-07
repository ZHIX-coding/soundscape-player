<script setup>
import { Disc3 } from 'lucide-vue-next'
import { time } from '../persistence'

defineProps({
  tracks: { type: Array, required: true },
  currentId: { type: String, default: '' },
  playing: Boolean,
})
const emit = defineEmits(['play'])
</script>

<template>
  <ol class="collection-tracks" role="list">
    <li
      v-for="(track, index) in tracks"
      :key="track.id"
      class="collection-track"
      :class="{ 'is-current': track.id === currentId }"
    >
      <button
        type="button"
        class="collection-track-play"
        :aria-current="track.id === currentId ? 'true' : undefined"
        :aria-label="'播放 ' + track.title + ' · ' + track.artist"
        @click="emit('play', track.id)"
      >
        <span class="collection-track-index" aria-hidden="true">
          <span v-if="playing && track.id === currentId" class="collection-track-meter">
            <i></i>
            <i></i>
            <i></i>
          </span>
          <template v-else>{{ String(index + 1).padStart(2, '0') }}</template>
        </span>
        <span class="collection-track-art">
          <img v-if="track.cover" :src="track.cover" alt="" loading="lazy" decoding="async" />
          <Disc3 v-else aria-hidden="true" />
        </span>
        <span class="collection-track-meta">
          <strong :title="track.title">{{ track.title }}</strong>
          <span :title="track.artist">{{ track.artist }}</span>
        </span>
        <span class="collection-track-album" :title="track.album">
          {{ track.album || '未知专辑' }}
        </span>
        <time class="collection-track-duration" :datetime="'PT' + Math.floor(track.duration) + 'S'">
          {{ time(track.duration) }}
        </time>
      </button>
      <div class="collection-track-actions">
        <slot name="actions" :track="track"></slot>
      </div>
    </li>
  </ol>
</template>
