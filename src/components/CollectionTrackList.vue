<script setup>
import { ref } from 'vue'
import { Disc3, Ellipsis } from 'lucide-vue-next'
import { time } from '../persistence'

defineProps({
  tracks: { type: Array, required: true },
  currentId: { type: String, default: '' },
  playing: Boolean,
})
const emit = defineEmits(['play'])
const expandedId = ref(null)
</script>

<template>
  <div class="collection-columns" aria-hidden="true">
    <span>#</span>
    <span>标题</span>
    <span class="collection-artist-heading">歌手</span>
    <span>操作</span>
    <span>时长</span>
  </div>
  <ol class="collection-tracks" role="list">
    <li
      v-for="(track, index) in tracks"
      :key="track.id"
      class="collection-track"
      data-track-row
      :class="{ 'is-current': track.id === currentId }"
      @keydown.esc="expandedId = null"
    >
      <button
        type="button"
        class="collection-track-play"
        :aria-current="track.id === currentId ? 'true' : undefined"
        :aria-label="
          (playing && track.id === currentId ? '暂停 ' : '播放 ') +
          track.title +
          ' · ' +
          track.artist
        "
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
        <span class="collection-track-title">
          <span class="collection-track-art">
            <img v-if="track.cover" :src="track.cover" alt="" loading="lazy" decoding="async" />
            <Disc3 v-else aria-hidden="true" />
          </span>
          <span class="collection-track-meta">
            <strong :title="track.title">{{ track.title }}</strong>
            <span :title="track.artist">{{ track.artist }}</span>
          </span>
        </span>
        <span class="collection-track-artist" :title="track.artist">
          {{ track.artist || '—' }}
        </span>
      </button>
      <div class="collection-track-actions">
        <slot name="heart" :track="track"></slot>
        <button
          type="button"
          class="collection-icon collection-more"
          aria-label="更多操作"
          :aria-expanded="expandedId === track.id"
          @click="expandedId = expandedId === track.id ? null : track.id"
        >
          <Ellipsis aria-hidden="true" />
        </button>
      </div>
      <div
        class="collection-extra"
        :class="{ 'is-open': expandedId === track.id }"
        @click="expandedId = null"
      >
        <slot name="actions" :track="track"></slot>
      </div>
      <time class="collection-track-duration" :datetime="'PT' + Math.floor(track.duration) + 'S'">
        {{ time(track.duration).padStart(5, '0') }}
      </time>
    </li>
  </ol>
</template>
