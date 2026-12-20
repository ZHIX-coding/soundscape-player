<script setup>
import { coverPalette } from '../soundfield'
import PosterArtwork from './PosterArtwork.vue'
import AlbumBackdrop from './AlbumBackdrop.vue'
defineProps({
  cover: { type: String, required: true },
  mode: { type: String, required: true },
  reduceMotion: Boolean,
})

function sampleCover({ target: image }) {
  const layer = image.closest('.now-wash')
  if (!layer) return
  const [primary, secondary, accent] = coverPalette(image)
  layer.style.setProperty('--cover-color', primary)
  layer.style.setProperty('--cover-shadow', secondary)
  layer.style.setProperty('--poster-accent', accent)
}
</script>

<template>
  <div class="now-backdrop" aria-hidden="true">
    <AlbumBackdrop v-if="mode === 'album'" :cover="cover" @cover-load="sampleCover" />
    <Transition v-else name="album-wash">
      <div :key="mode + ':' + cover" class="now-wash" :class="'background-' + mode">
        <PosterArtwork
          v-if="mode === 'refraction'"
          :cover="cover"
          :reduce-motion="reduceMotion"
          @cover-load="sampleCover"
        />
        <img v-else :src="cover" alt="" @load="sampleCover" />
      </div>
    </Transition>
  </div>
</template>
