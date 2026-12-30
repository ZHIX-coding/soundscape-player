<script setup>
import { onMounted, onBeforeUnmount, computed, provide, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAppearance } from './stores/appearance'
import { read, save } from './persistence'
import { catalogNotice } from './data/remote'
import HomeTopBar from './components/HomeTopBar.vue'
import FloatingBall from './components/FloatingBall.vue'
import GlobalPlayer from './components/GlobalPlayer.vue'
import ShortcutHelp from './components/ShortcutHelp.vue'
import { installMediaSession, installPlaybackShortcuts } from './mediaControls'
import { useMusic, usePlayer } from './stores/music'
const m = useMusic(),
  player = usePlayer(),
  appearance = useAppearance(),
  route = useRoute(),
  helpOpen = ref(false),
  searches = reactive(new Map()),
  search = computed({
    get: () => searches.get(route.path) ?? '',
    set: (value) => searches.set(route.path, value),
  }),
  field = ref(null)
// Only the submitted discovery query survives a reload in this tab.
const queryKey = 'soundscape.v1.discoveryQuery'
try {
  const saved = sessionStorage.getItem(queryKey)
  if (saved) searches.set('/library', saved)
} catch {
  // Storage may be blocked in a private browser.
}
watch(
  () => searches.get('/library'),
  (query) => {
    try {
      if (query) sessionStorage.setItem(queryKey, query)
      else sessionStorage.removeItem(queryKey)
    } catch {
      // The in-memory search remains available.
    }
  },
)
provide('search', search)
provide('focusSearch', () => field.value?.focusSearch())
function clearSearch() {
  search.value = ''
  field.value?.focusSearch()
}
provide('clearSearch', clearSearch)
const browsing = computed(() => !['/queue', '/player'].includes(route.path))
const filters = reactive({ genre: '', order: '' })
provide('filters', filters)
provide(
  'artistView',
  reactive({
    letter: '',
    rail: 0,
    followedRail: 0,
    personal: false,
    ranks: new Map(),
    picks: null,
    followed: false,
    byCount: false,
  }),
)
provide('localView', reactive({ order: 'recent', space: true, top: 0 }))
provide('discovery', reactive({ paused: false, list: false }))
const activeCollection = ref(read('activeCollection', 'favorites'))
watch(activeCollection, (id) => {
  searches.delete('/my')
  save('activeCollection', id)
})
provide('activeCollection', activeCollection)
provide('trackViews', reactive(new Map()))
provide('openShortcuts', () => {
  helpOpen.value = true
})

function dismissLayer(event) {
  if (
    event.key !== 'Escape' ||
    event.isComposing ||
    event.defaultPrevented ||
    document.querySelector('dialog[open]')
  )
    return
  const details = document.querySelector('details[open]')
  if (details) {
    event.preventDefault()
    details.open = false
    details.querySelector('summary')?.focus()
    return
  }
  if (event.target?.closest?.('input,textarea,select,[contenteditable=true]')) return
  const back = document.querySelector('#main-content [data-page-back]')
  if (back) {
    event.preventDefault()
    back.click()
  }
}

let disposeMedia = () => {}
let disposeShortcuts = () => {}
onMounted(() => {
  if (catalogNotice.value && player.song && !m.message) m.notify(catalogNotice.value)
  document.addEventListener('keydown', dismissLayer)
  disposeMedia = installMediaSession(player)
  disposeShortcuts = installPlaybackShortcuts({ player, music: m, helpOpen })
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', dismissLayer)
  disposeMedia()
  disposeShortcuts()
})
</script>
<template>
  <a class="skip-link" href="#main-content" @click.prevent="$refs.main.focus()">跳到主要内容</a>
  <HomeTopBar
    v-if="browsing"
    ref="field"
    v-model="search"
    v-model:genre="filters.genre"
    v-model:order="filters.order"
  />
  <main
    id="main-content"
    ref="main"
    :data-reduced="appearance.reduceMotion || undefined"
    :class="{ 'wall-main': route.path === '/queue', 'home-main': browsing }"
    tabindex="-1"
  >
    <RouterView :key="route.path" />
    <p v-if="route.matched.at(-1)?.path.includes('pathMatch')" class="empty">
      页面不存在。
      <RouterLink to="/library">返回曲库</RouterLink>
    </p>
  </main>
  <GlobalPlayer :compact="route.path === '/queue'" :now-playing="route.path === '/player'" />
  <FloatingBall />
  <ShortcutHelp v-if="helpOpen" @close="helpOpen = false" />
  <Transition>
    <div v-if="m.message" class="toast" role="status">{{ m.message }}</div>
  </Transition>
</template>
