<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { Bookmark, Search, X } from 'lucide-vue-next'
import { useMusic } from '../stores/music'

const emit = defineEmits(['reset'])
const search = defineModel({ type: String, required: true })
const music = useMusic()
const field = ref(null)
const formatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const clock = ref(formatter.format(new Date()))
let timer

function focusSearch(event) {
  if (
    event.key !== '/' ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.target.closest?.(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
    )
  )
    return
  event.preventDefault()
  field.value.focus()
}

function clearSearch() {
  search.value = ''
  field.value.focus()
}

function resetGallery() {
  search.value = ''
  emit('reset')
}

onMounted(() => {
  timer = window.setInterval(() => (clock.value = formatter.format(new Date())), 1000)
  window.addEventListener('keydown', focusSearch)
})
onUnmounted(() => {
  window.clearInterval(timer)
  window.removeEventListener('keydown', focusSearch)
})
</script>

<template>
  <header class="home-topbar">
    <button type="button" class="home-logo" aria-label="Soundscape 首页" @click="resetGallery">
      <span aria-hidden="true"></span>
      SOUNDSCAPE
    </button>
    <form class="home-search" role="search" @submit.prevent>
      <Search aria-hidden="true" />
      <input
        ref="field"
        v-model="search"
        type="search"
        aria-label="搜索曲库"
        aria-keyshortcuts="/"
        placeholder="Search tracks, artists, or moods…"
        autocomplete="off"
        @keydown.esc.prevent="clearSearch"
      />
      <button v-if="search" type="button" aria-label="清除搜索" @click="clearSearch">
        <X aria-hidden="true" />
      </button>
    </form>
    <div class="home-topbar-actions">
      <RouterLink class="home-collections" to="/my">
        <Bookmark aria-hidden="true" />
        <span>收藏 · {{ music.favorites.length }}</span>
      </RouterLink>
      <div class="home-clock">
        <span aria-hidden="true"></span>
        <time :datetime="clock">{{ clock }}</time>
      </div>
    </div>
  </header>
</template>
