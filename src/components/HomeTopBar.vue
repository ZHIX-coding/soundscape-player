<script setup>
import { computed, watch, onMounted, onUnmounted, ref } from 'vue'
import {
  Compass,
  Mic2,
  Library,
  FolderOpen,
  PanelsTopLeft,
  Search,
  X,
  SlidersHorizontal,
} from 'lucide-vue-next'
import { useSearchHistory } from '../stores/searchHistory'
import { queueLocation } from '../browseOrigin'

import { useRoute } from 'vue-router'
import { songs } from '../data/songs'
const route = useRoute()
const history = useSearchHistory()
const historyOpen = ref(false)
const form = ref(null)
function submitSearch() {
  if (route.path === '/library') history.remember(search.value)
  historyOpen.value = false
  field.value.blur()
}
function recall(text) {
  search.value = text
  historyOpen.value = false
  field.value.blur()
}
const genres = computed(() => [
  ...new Set(
    songs
      .filter((s) => !s.id.startsWith('local-'))
      .map((s) => s.genre)
      .filter((name) => name && name !== '未分类'),
  ),
])
const placeholder = computed(() =>
  route.name === 'artist' || route.name === 'artist-tracks'
    ? '搜索该歌手的歌曲'
    : route.path === '/my'
      ? '搜索歌单'
      : route.name === 'collection'
        ? '搜索当前歌单'
        : route.path === '/artists'
          ? '搜索歌手'
          : '搜索曲名或歌手',
)
const genre = defineModel('genre', { type: String, required: true })
const order = defineModel('order', { type: String, required: true })
const active = computed(() => Boolean(genre.value || order.value))
const filters = ref(null)
const trigger = ref(null)
const open = ref(false)

watch(
  () => route.path,
  () => {
    historyOpen.value = false
    open.value = false
  },
)
function dismiss(event) {
  if (!form.value?.contains(event.target)) historyOpen.value = false
  if (open.value && !filters.value?.contains(event.target)) open.value = false
}

function closeFilters() {
  if (!open.value) return
  open.value = false
  trigger.value.focus()
}

function resetFilters() {
  genre.value = ''
  order.value = ''
  trigger.value.focus()
}
const search = defineModel({ type: String, required: true })
const field = ref(null)

function focusSearch(event) {
  if (
    event.key !== '/' ||
    document.querySelector('dialog[open]') ||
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

function escapeSearch() {
  historyOpen.value = false
  clearSearch()
}
function clearSearch() {
  search.value = ''
  field.value.focus()
}

defineExpose({ focusSearch: () => field.value?.focus({ preventScroll: true }) })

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
    <RouterLink class="home-logo" to="/library" aria-label="Soundscape 首页">
      <picture>
        <source media="(max-width: 860px)" srcset="../assets/soundscape-icon.png" />
        <img src="../assets/soundscape-logo.png" width="600" height="160" alt="" />
      </picture>
    </RouterLink>
    <form ref="form" class="home-search search-field" role="search" @submit.prevent="submitSearch">
      <Search aria-hidden="true" />
      <input
        ref="field"
        v-model="search"
        type="search"
        aria-label="搜索曲库"
        aria-keyshortcuts="/"
        :placeholder="placeholder"
        autocomplete="off"
        @focus="historyOpen = true"
        @input="historyOpen = false"
        @keydown.esc.prevent="escapeSearch"
      />
      <div
        v-if="
          historyOpen && !open && !search && route.path === '/library' && history.entries.length
        "
        class="home-popover search-recent"
      >
        <div>
          <b>最近搜索</b>
          <button type="button" @click="history.clear">清空</button>
        </div>
        <div v-for="text in history.entries" :key="text">
          <button type="button" @click="recall(text)">{{ text }}</button>
          <button type="button" :aria-label="'删除搜索记录 ' + text" @click="history.remove(text)">
            <X :size="15" />
          </button>
        </div>
      </div>
      <button v-if="search" type="button" aria-label="清除搜索" @click="clearSearch">
        <X aria-hidden="true" />
      </button>
      <div
        v-if="route.path === '/library'"
        ref="filters"
        class="home-filters"
        @keydown.esc.prevent="closeFilters"
      >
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
            <b>{{ genres.length ? '风格' : '排序方式' }}</b>
            <button v-if="active" type="button" @click="resetFilters">重置</button>
          </div>
          <div v-if="genres.length" class="home-options" role="group" aria-label="风格">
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
          <b v-if="genres.length">排序方式</b>
          <div class="home-options" role="group" aria-label="排序方式">
            <button
              v-for="(label, key) in { '': '默认', plays: '常听', title: '曲名', duration: '时长' }"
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
      <RouterLink class="home-nav-link" to="/library">
        <Compass aria-hidden="true" />
        发现
      </RouterLink>
      <RouterLink
        class="home-nav-link"
        :class="{ 'router-link-active': route.path.startsWith('/artists/') }"
        to="/artists"
      >
        <Mic2 aria-hidden="true" />
        歌手
      </RouterLink>
      <RouterLink
        class="home-nav-link"
        :class="{
          'router-link-active': route.path.startsWith('/playlist/') || route.name === 'collection',
        }"
        to="/my"
      >
        <Library aria-hidden="true" />
        歌单
      </RouterLink>
      <RouterLink class="home-nav-link" to="/local">
        <FolderOpen aria-hidden="true" />
        本地
      </RouterLink>
      <RouterLink
        class="home-nav-icon"
        :to="queueLocation(route.path)"
        aria-label="队列"
        title="队列"
      >
        <PanelsTopLeft aria-hidden="true" />
        <span>队列</span>
      </RouterLink>
    </nav>
  </header>
</template>
