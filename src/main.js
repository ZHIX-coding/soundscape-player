import { installHints } from './hints'
import { installCoverTransition } from './coverTransition'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import Library from './pages/Library.vue'
import Collection from './pages/Collection.vue'
import Playlist from './pages/Playlist.vue'
import Stage from './pages/Stage.vue'
import Local from './pages/Local.vue'
import Artists from './pages/Artists.vue'
import QueueWall from './pages/QueueWall.vue'
import './style.css'

import './room.css'
import './queue.css'
import './stage.css'
import './orbit.css'
import './covers.css'
import './cinema.css'
import './album.css'
import './artStage.css'
import './management.css'
import './home-gallery.css'
import './collection-gallery.css'
import './interface.css'
import { restoreImports, restoreEdits } from './data/local'
import { loadRemoteCatalog } from './data/remote'
import { loadBrowserTestSongs } from './data/songs'
import { syncUserData } from './persistence'
const scrollPositions = new Map()
const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (
      from.path === '/player' ||
      from.path === '/queue' ||
      (to.path === '/library' && from.query.via === 'search') ||
      (to.path === '/artists' && from.name === 'artist') ||
      (to.name === 'artist' && ['artist-tracks', 'album'].includes(from.name))
    )
      return { top: scrollPositions.get(to.path) ?? 0 }
    return { top: 0 }
  },
  routes: [
    { path: '/', redirect: '/library' },
    { path: '/library', component: Library },
    { path: '/local', component: Local },
    { path: '/my', component: Collection },
    { path: '/my/:id', name: 'collection', component: Collection },
    { path: '/artists', component: Artists },
    { path: '/artists/:name', name: 'artist', component: Artists },
    {
      path: '/artists/:name/album/:album',
      name: 'album',
      component: () => import('./pages/Album.vue'),
    },
    { path: '/artists/:name/tracks', name: 'artist-tracks', component: Artists },
    { path: '/queue', component: QueueWall },
    { path: '/playlist/:id', component: Playlist },
    { path: '/player', component: Stage },
    { path: '/:pathMatch(.*)*', component: { render: () => null } },
  ],
})
installCoverTransition(router)
router.beforeEach((to, from) => {
  if (from.path !== '/player' && from.path !== '/queue')
    scrollPositions.set(from.path, window.scrollY)
})
loadBrowserTestSongs()
  .then(() =>
    Promise.all([
      import.meta.env.DEV &&
        import.meta.env.MODE !== 'browser-test' &&
        import.meta.env.VITE_LOCAL_BACKUP === 'true' &&
        syncUserData(),
      restoreImports().catch(() => console.warn('本地音乐存储暂不可用')),
      import.meta.env.MODE !== 'browser-test' &&
        loadRemoteCatalog(
          import.meta.env.VITE_CATALOG_URL ||
            import.meta.env.BASE_URL + 'music-library/catalog.json',
        ),
    ]),
  )
  .then(() => restoreEdits().catch(() => console.warn('歌曲修改记录暂不可用')))
  .then(() => {
    installHints()
    createApp(App).use(createPinia()).use(router).mount('#app')
  })
