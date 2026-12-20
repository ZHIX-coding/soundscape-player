<script setup>
import { computed, inject } from 'vue'
import { ChevronRight, ListMusic } from 'lucide-vue-next'
import { normalizeSearch } from '../search'
import { useMusic } from '../stores/music'
import { featuredArt } from '../data/artistArt'
import { useSearchHistory } from '../stores/searchHistory'
const props = defineProps({
  query: { type: String, required: true },
  matches: { type: Array, required: true },
})
const music = useMusic(),
  history = useSearchHistory(),
  filters = inject('filters')
const links = computed(() => {
  const q = normalizeSearch(props.query)
  if (!q) return []
  const artists = new Map()
  for (const song of props.matches) {
    if (!normalizeSearch(song.artist).includes(q)) continue
    if (!artists.has(song.artist) || song.portrait || featuredArt[song.artist] === song.id)
      artists.set(song.artist, song.portrait || song.cover)
  }
  return [
    ...Array.from(artists, ([name, image]) => ({
      name,
      image,
      to: { name: 'artist', params: { name } },
    })).slice(0, 3),
    ...music.lists
      .filter((list) => normalizeSearch(list.name).includes(q))
      .slice(0, 3)
      .map((list) => ({ name: list.name, to: { name: 'collection', params: { id: list.id } } })),
  ]
})
</script>
<template>
  <div class="query-links">
    <span role="status">{{ matches.length }} 首</span>
    <button v-if="filters.genre" @click="filters.genre = ''">{{ filters.genre }} ×</button>
    <RouterLink
      v-for="item in links"
      :key="item.to.name + (item.to.params.id || item.name)"
      :to="{ ...item.to, query: { via: 'search' } }"
      @click="history.remember(query)"
    >
      <img v-if="item.image" :src="item.image" alt="" />
      <ListMusic v-else :size="16" />
      <b>{{ item.name }}</b>
      <ChevronRight :size="14" />
    </RouterLink>
  </div>
</template>
<style>
body:has(.home-gallery .home-results.query-page) .home-topbar,
body:has(.home-gallery .home-results.query-page) .home-topbar:focus-within {
  inset: max(16px, env(safe-area-inset-top)) auto auto 50%;
  width: min(480px, calc(100% - 290px));
  transform: translateX(-50%);
}
.query-page {
  --query-offset: 124px;
}
body:has(.home-gallery .home-results.query-page) .home-search {
  min-height: 46px;
  width: 100%;
  gap: 7px;
  padding-inline: 14px 6px;
}
body:has(.query-page .space-field) .home-search {
  background: #19181bc9;
  backdrop-filter: blur(22px);
  border-color: #ffffff24;
  box-shadow: 0 6px 20px #0001;
  color: white;
}
body:has(.query-page .space-field) .home-search :is(input, svg, .home-filter-trigger) {
  color: inherit;
}
body:has(.query-page .space-field) .home-search > button:hover {
  background: #ffffff18;
}
.query-links {
  position: fixed;
  top: max(70px, calc(env(safe-area-inset-top) + 54px));
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 14px;
  width: max-content;
  max-width: calc(100% - 28px);
  overflow: auto;
  scrollbar-width: none;
  font-size: 13px;
  height: 38px;
  white-space: nowrap;
  color: #585854;
}
.query-page:has(.space-field) .query-links {
  color: #fff;
}
.query-links > * {
  flex: none;
}
.query-links a,
.query-links button {
  display: flex;
  align-items: center;
  gap: 7px;
  border-radius: 24px;
  padding: 4px 10px 4px 5px;
  background: #1414140a;
  color: inherit;
}
.query-links button {
  padding: 7px 10px;
}
.query-page:has(.space-field) .query-links > * {
  background: #171618a6;
  backdrop-filter: blur(14px);
}
.query-page:has(.space-field) .query-links span {
  padding: 7px 12px;
  border-radius: 18px;
}
.query-links a:hover {
  opacity: 0.8;
}
.query-links b {
  max-width: 155px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 550;
}
.query-links img {
  width: 25px;
  height: 25px;
  object-fit: cover;
  border-radius: 50%;
}
.query-page .space-field .space-pan .space-grid {
  padding-top: max(var(--query-offset), calc(50dvh - var(--size) * 1.28));
}
.query-page .space-field.short .space-pan .space-grid {
  padding-top: max(var(--query-offset), calc(50dvh - var(--size) / 2));
}
.query-page .space-field.pair .space-pan .space-grid {
  padding-top: max(var(--query-offset), calc(50dvh - var(--size)));
}
.query-page .track-views:not(:has(.space-field)) {
  padding-top: var(--query-offset);
}
.query-page :is(.space-song, .home-result) {
  scroll-margin-block: var(--query-offset) 112px;
}
.query-page .space-song:focus-visible {
  outline: 3px solid white;
  outline-offset: -4px;
}
.query-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 75dvh;
  gap: 14px;
  text-align: center;
}
.query-empty h2,
.query-empty p {
  margin: 0;
}
.query-empty p,
.query-empty > svg {
  color: #767672;
}
.query-empty button {
  padding: 11px 18px;
  border-radius: 24px;
  background: #e9e9e6;
}
.query-empty button:first-child {
  position: fixed;
  top: 20px;
  left: 24px;
  width: 44px;
  height: 44px;
  padding: 9px;
  display: grid;
  place-items: center;
  z-index: 6;
}
.home-search .search-recent button.recall {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
}
.recall svg {
  opacity: 0.55;
  flex: none;
}
.recall span {
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (max-width: 700px) {
  body:has(.home-gallery .home-results.query-page) .home-topbar,
  body:has(.home-gallery .home-results.query-page) .home-topbar:focus-within {
    left: 57px;
    top: max(12px, env(safe-area-inset-top));
    transform: none;
    width: calc(100% - 160px);
  }
  body:has(.home-gallery .home-results.query-page) .home-search {
    gap: 1px;
    padding-inline: 10px 3px;
    min-height: 42px;
  }
  body:has(.home-gallery .home-results.query-page) .home-search > svg {
    display: none;
  }
  body:has(.home-gallery .home-results.query-page) .home-search input {
    font-size: 16px;
  }
  body:has(.home-gallery .home-results.query-page)
    .home-search
    :is(button[aria-label='清除搜索'], .home-filter-trigger) {
    flex-basis: 30px;
    width: 30px;
  }
  body:has(.home-gallery .home-results.query-page) .home-filter-panel {
    width: calc(100vw - 32px);
    right: -91px;
  }
  .query-page .floating-tools {
    inset-inline: 8px;
  }
  .query-page .floating-tools > div {
    gap: 4px;
  }
  .query-page .floating-tools button,
  .query-empty button:first-child {
    width: 40px;
    height: 42px;
  }
  .query-empty button:first-child {
    left: 8px;
    top: 12px;
  }
  .query-links {
    top: calc(max(12px, env(safe-area-inset-top)) + 48px);
    gap: 8px;
  }
  .query-page {
    --query-offset: calc(108px + env(safe-area-inset-top));
  }
}
</style>
