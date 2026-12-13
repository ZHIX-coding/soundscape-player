<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { PanelsTopLeft, Search, X, SlidersHorizontal } from 'lucide-vue-next'
import { queueLocation } from '../browseOrigin'

defineProps({ genres: { type: Array, required: true } })
const emit = defineEmits(['reset', 'resetFilters'])
const genre = defineModel('genre', { type: String, required: true })
const order = defineModel('order', { type: String, required: true })
const active = computed(() => Boolean(genre.value || order.value))
const filters = ref(null)
const trigger = ref(null)
const open = ref(false)

function dismiss(event) {
  if (open.value && !filters.value.contains(event.target)) open.value = false
}

function closeFilters() {
  if (!open.value) return
  open.value = false
  trigger.value.focus()
}

function resetFilters() {
  emit('resetFilters')
  trigger.value.focus()
}
const search = defineModel({ type: String, required: true })
const field = ref(null)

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
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
  window.addEventListener('keydown', focusSearch)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
  window.removeEventListener('keydown', focusSearch)
})
</script>

<template>
  <header class="home-topbar">
    <button type="button" class="home-logo" aria-label="Soundscape 首页" @click="resetGallery">
      <img src="../assets/soundscape-logo.png" width="600" height="160" alt="" />
    </button>
    <form class="home-search" role="search" @submit.prevent>
      <Search aria-hidden="true" />
      <input
        ref="field"
        v-model="search"
        type="search"
        aria-label="搜索曲库"
        aria-keyshortcuts="/"
        placeholder="搜索曲目、歌手或风格…"
        autocomplete="off"
        @keydown.esc.prevent="clearSearch"
      />
      <button v-if="search" type="button" aria-label="清除搜索" @click="clearSearch">
        <X aria-hidden="true" />
      </button>
      <div ref="filters" class="home-filters" @keydown.esc.prevent="closeFilters">
        <button
          ref="trigger"
          type="button"
          class="home-filter-trigger"
          :class="{ active }"
          aria-label="筛选与排序"
          title="筛选与排序"
          :aria-expanded="open"
          @click="open = !open"
        >
          <SlidersHorizontal aria-hidden="true" />
        </button>
        <div v-if="open" class="home-popover home-filter-panel">
          <div class="home-filter-heading">
            <b>风格</b>
            <button v-if="active" type="button" @click="resetFilters">重置</button>
          </div>
          <div class="home-options" role="group" aria-label="风格">
            <button
              v-for="name in ['', ...genres]"
              :key="name"
              type="button"
              :aria-pressed="genre === name"
              @click="genre = name"
            >
              {{ name || '全部' }}
            </button>
          </div>
          <b>排序方式</b>
          <div class="home-options" role="group" aria-label="排序方式">
            <button
              v-for="(label, key) in { '': '默认', title: '曲名', duration: '时长' }"
              :key="key"
              type="button"
              :aria-pressed="order === key"
              @click="order = key"
            >
              {{ label }}
            </button>
          </div>
        </div>
      </div>
    </form>
    <nav class="home-topbar-actions" aria-label="主导航">
      <RouterLink class="home-nav-link" to="/artists">歌手</RouterLink>
      <RouterLink class="home-nav-link" to="/my">歌单</RouterLink>
      <RouterLink class="home-nav-link" to="/local">本地</RouterLink>
      <RouterLink
        class="home-nav-icon"
        :to="queueLocation('/library')"
        aria-label="拼图"
        title="拼图"
      >
        <PanelsTopLeft aria-hidden="true" />
      </RouterLink>
    </nav>
  </header>
</template>
