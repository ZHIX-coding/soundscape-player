<script setup>
import StageAudioBackdrop from './StageAudioBackdrop.vue'
import { coverPalette, fallbackPalette } from '../soundfield'
import { ref } from 'vue'
import PosterArtwork from './PosterArtwork.vue'
import AlbumBackdrop from './AlbumBackdrop.vue'
const emit = defineEmits(['accent'])
defineProps({
  cover: { type: String, required: true },
  mode: { type: String, required: true },
  reduceMotion: Boolean,
})

const palette = ref(fallbackPalette)
function sampleCover({ target: image }) {
  const layer = image.closest('.now-wash')
  if (!layer) return
  if (layer.classList.contains('album-wash-leave-active')) return
  palette.value = coverPalette(image)
  const [primary, secondary, accent] = palette.value
  emit('accent', accent)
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
        <StageAudioBackdrop v-if="mode === 'spectrum'" :palette="palette" :reduced="reduceMotion" />
      </div>
    </Transition>
  </div>
</template>
