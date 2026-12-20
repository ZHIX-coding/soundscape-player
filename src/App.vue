<script setup>
import { computed, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { read, save } from './persistence'
import HomeTopBar from './components/HomeTopBar.vue'
import GlobalPlayer from './components/GlobalPlayer.vue'
import ShortcutHelp from './components/ShortcutHelp.vue'
import { installMediaSession, installPlaybackShortcuts } from './mediaControls'
import { useMusic, usePlayer } from './stores/music'
const m = useMusic(),
  player = usePlayer(),
  route = useRoute(),
  helpOpen = ref(false),
  searches = reactive(new Map()),
  search = computed({
    get: () => searches.get(route.path) ?? '',
    set: (value) => searches.set(route.path, value),
  }),
  field = ref(null)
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
    picks: null,
    hasRecent: false,
    followed: false,
    byCount: false,
  }),
)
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

let disposeMedia = () => {}
let disposeShortcuts = () => {}
onMounted(() => {
  disposeMedia = installMediaSession(player)
  disposeShortcuts = installPlaybackShortcuts({ player, music: m, route, helpOpen })
})
onUnmounted(() => {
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
  <ShortcutHelp v-if="helpOpen" @close="helpOpen = false" />
  <Transition>
    <div v-if="m.message" class="toast" role="status">{{ m.message }}</div>
  </Transition>
</template>
