<script setup>
import { computed } from 'vue'
import { Heart } from 'lucide-vue-next'
import { useMusic } from '../stores/music'
const props = defineProps({ song: { type: Object, default: null }, current: Boolean })
const music = useMusic()
const liked = computed(() => music.favorites.includes(props.song?.id))
const label = computed(
  () =>
    (liked.value ? '取消收藏' : '收藏') + (props.current ? '当前曲目' : ' ' + props.song?.title),
)
</script>
<template>
  <button
    type="button"
    class="favorite-button"
    :disabled="!song"
    :aria-label="label" data-hint
    :aria-pressed="liked"
    @click="music.favorite(song.id)"
  >
    <Heart aria-hidden="true" :size="19" :fill="liked ? 'currentColor' : 'none'" />
  </button>
</template>
<style scoped>
.favorite-button {
  display: inline-grid;
  place-items: center;
}
.favorite-button[aria-pressed='true'] svg {
  color: #e14b68;
}
@media (prefers-reduced-motion: no-preference) {
  .favorite-button:active svg {
    transform: scale(0.84);
  }
  .favorite-button svg {
    transition:
      transform 0.16s,
      color 0.18s;
  }
}
</style>
