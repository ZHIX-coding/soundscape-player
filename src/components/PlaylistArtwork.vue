<script setup>
import { computed } from 'vue'
const props = defineProps({ item: { type: Object, required: true } })
const art = computed(() => {
  if (props.item.theme?.startsWith('data:image/jpeg;base64,')) return [props.item.theme]
  if (props.item.theme || props.item.id === 'favorites') return []
  const covers = [...new Set(props.item.tracks?.map((t) => t.cover).filter(Boolean))]
  return covers.slice(0, 4)
})
</script>
<template>
  <span
    class="playlist-art"
    :class="{ mosaic: art.length > 1 }"
    :data-theme="
      item.id === 'favorites'
        ? 'rose'
        : item.theme?.startsWith('data:')
          ? 'photo'
          : item.theme || 'pine'
    "
    aria-hidden="true"
  >
    <template v-if="art.length">
      <img v-for="cover in art" :key="cover" :src="cover" alt="" draggable="false" />
    </template>
    <svg v-else-if="item.id === 'favorites'" viewBox="0 0 160 160" fill="white">
      <path
        d="M80 124C69 116 31 90 31 64C31 36 64 27 80 49C96 27 129 36 129 64C129 90 91 116 80 124Z"
      />
    </svg>
    <svg v-else viewBox="0 0 160 160" fill="none">
      <circle
        :cx="item.theme === 'dune' ? 50 : 104"
        :cy="item.theme === 'rose' ? 80 : 60"
        :r="item.theme === 'rose' ? 51 : 32"
        fill="#fff3d6"
      />
      <g v-if="item.theme === 'night'" fill="#fff9">
        <circle v-for="n in 17" :key="n" :cx="(n * 79) % 157" :cy="(n * n * 11) % 78" r=".7" />
      </g>
      <g stroke="currentColor" stroke-width="1.25">
        <path
          v-for="n in 41"
          :key="n"
          :d="
            'M-5 ' +
            (42 + n * 3.2) +
            ' Q47 ' +
            ((item.theme === 'dune' ? 74 : 117) + n * 1.63) +
            ' 85 ' +
            (96 + n * 2) +
            ' T170 ' +
            ((item.theme === 'rose' ? 95 : 62) + n * 2.95)
          "
        />
      </g>
    </svg>
  </span>
</template>
<style scoped>
.playlist-art {
  display: grid;
  place-items: center;
  flex: none;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 10%;
  background: linear-gradient(145deg, #d5e9ca, #77b8a1 48%, #357976);
  color: #154b48;
  position: relative;
}
.playlist-art[data-theme='rose'] {
  background:
    radial-gradient(circle at 74% 28%, #ffc4af, transparent 58%),
    linear-gradient(145deg, #ffb096, #ce3559);
  color: #982041;
}
.playlist-art[data-theme='night'] {
  background: linear-gradient(160deg, #142348, #737fc5 52%, #ecc7c9);
  color: #1b2245;
}
.playlist-art[data-theme='dune'] {
  background: linear-gradient(150deg, #fbd794, #f28d57 58%, #bc422c);
  color: #812816;
}
.playlist-art.mosaic img {
  height: 100%;
  min-height: 0;
  min-width: 0;
  aspect-ratio: auto;
}
.playlist-art.mosaic:has(img:nth-child(3)) {
  grid-template-rows: 1fr 1fr;
}
.playlist-art.mosaic:has(img:nth-child(3):last-child) img:first-child {
  grid-row: span 2;
}
.playlist-art.mosaic {
  grid-template-columns: 1fr 1fr;
}
.playlist-art img,
.playlist-art svg {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
