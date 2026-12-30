<script setup>
import { computed, watch, onMounted, onUnmounted, ref } from 'vue'
import {
  History,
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
import { featuredArt } from '../data/artistArt'
import { songs } from '../data/songs'
const route = useRoute()
const history = useSearchHistory()
const historyOpen = ref(false)
const form = ref(null)
function submitSearch() {
  if (route.path === '/library') {
    search.value = draft.value.trim()
    draft.value = search.value
    history.remember(search.value)
  }
  historyOpen.value = false
  field.value.blur()
}
function recall(text) {
  draft.value = text
  history.remember(text)
  search.value = text
  historyOpen.value = false
  field.value.blur()
}
const suggestions = computed(() => {
  const featured = new Map()
  for (const song of songs) {
    if (
      song.id === featuredArt[song.artist] ||
      (!song.id.startsWith('local-') && !featured.has(song.artist))
    )
      featured.set(song.artist, song)
  }
  return Array.from(featured.values()).slice(0, 4)
})
const genres = computed(() => [
  ...new Set(
    songs
      .filter((s) => !s.id.startsWith('local-'))
      .map((s) => s.genre)
      .filter((name) => name && name !== '未分类'),
  ),
])
const placeholder = computed(() =>
  route.name === 'album'
    ? '搜索专辑内歌曲'
    : route.name === 'artist' || route.name === 'artist-tracks'
      ? '搜索该歌手的歌曲'
      : route.path === '/my'
        ? '搜索歌单'
        : route.name === 'collection'
          ? '搜索当前歌单'
          : route.path === '/artists'
            ? '搜索歌手'
            : route.path === '/local'
              ? '搜索本地音乐'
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
const draft = ref('')
watch(
  [() => route.path, search],
  () => {
    draft.value = search.value
  },
  { immediate: true },
)
const inputText = computed({
  get: () => (route.path === '/library' ? draft.value : search.value),
  set: (value) => {
    if (route.path === '/library') draft.value = value
    else search.value = value
  },
})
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

function arrowKeys(event) {
  if (draft.value !== search.value) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') navigate(event)
}
function navigate(event) {
  if (
    event.isComposing ||
    route.path !== '/library' ||
    open.value ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey
  )
    return
  const items = [...document.querySelectorAll('.home-popover .recall,.query-page .home-result')]
  if (!items.length) return
  const current = items.indexOf(event.target)
  if (current === -1 && event.target !== field.value) return
  event.preventDefault()
  const index = current + (event.key === 'ArrowDown' ? 1 : -1)
  if (index < 0) field.value.focus({ preventScroll: true })
  else if (items[index]) {
    items[index].focus({ preventScroll: true })
    items[index].scrollIntoView({ block: 'nearest', inline: 'center' })
  }
}
function escapeSearch() {
  if (draft.value !== search.value) {
    draft.value = search.value
    return
  }
  if (!search.value) {
    field.value.blur()
    historyOpen.value = false
    return
  }
  historyOpen.value = false
  clearSearch()
}
function clearSearch() {
  draft.value = ''
  search.value = ''
  field.value.focus()
}

defineExpose({ focusSearch: () => field.value?.focus({ preventScroll: true }) })

onMounted(() => {
  document.addEventListener('keydown', arrowKeys)
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
  window.addEventListener('keydown', focusSearch)
})
onUnmounted(() => {
  document.removeEventListener('keydown', arrowKeys)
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
      <button
        v-if="route.path === '/library'"
        type="submit"
        class="submit-query"
        aria-label="提交搜索"
        data-hint
      >
        <Search :size="21" />
      </button>
      <Search v-else aria-hidden="true" />
      <input
        ref="field"
        v-model="inputText"
        enterkeyhint="search"
        type="search"
        aria-label="搜索曲库"
        aria-keyshortcuts="/"
        :placeholder="placeholder"
        autocomplete="off"
        @focus="historyOpen = true"
        @click="historyOpen = true"
        @input="historyOpen = false"
        @keydown.esc.prevent.stop="!$event.isComposing && escapeSearch()"
      />
      <div
        v-if="
          historyOpen && !open && !inputText && route.path === '/library' && history.entries.length
        "
        class="home-popover search-recent"
      >
        <div>
          <b>最近搜索</b>
          <button type="button" @click="history.clear">清空</button>
        </div>
        <div v-for="text in history.entries" :key="text">
          <button type="button" class="recall" @click="recall(text)">
            <History :size="16" />
            <span>{{ text }}</span>
          </button>
          <button type="button" :aria-label="'删除搜索记录 ' + text" @click="history.remove(text)">
            <X :size="15" />
          </button>
        </div>
      </div>
      <div
        v-else-if="
          historyOpen && !open && !inputText && route.path === '/library' && suggestions.length
        "
        class="home-popover search-picks"
      >
        <b>试试这些歌手</b>
        <button
          v-for="song in suggestions"
          :key="song.id"
          class="recall"
          type="button"
          @click="recall(song.artist)"
        >
          <img :src="song.portrait || song.cover" alt="" />
          <span>{{ song.artist }}</span>
        </button>
      </div>
      <button v-if="inputText || search" type="button" aria-label="清除搜索" @click="clearSearch">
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
          data-hint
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
      <RouterLink class="home-nav-icon" :to="queueLocation(route.path)" aria-label="队列" data-hint>
        <PanelsTopLeft aria-hidden="true" />
        <span>队列</span>
      </RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.home-search .submit-query {
  flex: 0 0 32px;
  width: 32px;
  color: #363632;
}
.home-search:has(.submit-query) {
  padding-left: 9px;
  gap: 5px;
}
.home-search .submit-query:hover {
  background: #eaeae7;
}

.search-picks {
  inset: calc(100% + 8px) 0 auto;
  max-height: 46dvh;
  overflow: auto;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 14px;
}
.search-picks b {
  grid-column: 1/-1;
  font-size: 13px;
  color: #74746d;
  margin: 2px 5px 6px;
}
.home-search .search-picks button {
  display: flex;
  justify-content: start;
  gap: 9px;
  text-align: left;
  height: 46px;
  min-width: 0;
  border-radius: 10px;
  padding: 5px;
  font-size: 14px;
}
.search-picks img {
  height: 34px;
  width: 34px;
  object-fit: cover;
  border-radius: 50%;
  flex: none;
}
@media (max-width: 540px) {
  .search-picks {
    grid-template-columns: 1fr;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .search-picks,
  .search-recent {
    animation: search-open 0.18s ease-out;
  }
  @keyframes search-open {
    from {
      opacity: 0;
      transform: translateY(-5px);
    }
  }
}
</style>
