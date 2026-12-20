<script setup>
import { computed, inject, ref } from 'vue'
import {
  ChevronLeft,
  History,
  ListMusic,
  MoreHorizontal,
  Pause,
  Play,
  SearchX,
} from 'lucide-vue-next'
import { usePlayer } from '../stores/music'
import { time } from '../persistence'
import { songs } from '../data/songs'
import FavoriteButton from './FavoriteButton.vue'
import SearchLinks from './SearchLinks.vue'
import Modal from './Modal.vue'
import ListeningStats from './ListeningStats.vue'
import TrackViews from './TrackViews.vue'
import TrackActions from './TrackActions.vue'
import MarqueeCoverWall from './MarqueeCoverWall.vue'
const props = defineProps({
  matches: { type: Array, required: true },
  searching: Boolean,
  hasQuery: Boolean,
  heading: { type: String, required: true },
  notice: { type: String, default: '' },
})
const emit = defineEmits(['play', 'reset'])

const player = usePlayer()
const search = inject('search')
const view = inject('discovery')
const selected = ref(null)
const recentOpen = ref(false)
const confirmingClearHistory = ref(false)

const hasListenHistory = computed(
  () =>
    player.recent.some((id) => songs.some((s) => s.id === id)) ||
    Object.entries(player.listenCounts).some(
      ([id, count]) => Number(count) > 0 && songs.some((s) => s.id === id),
    ),
)

function closeHistoryModal() {
  recentOpen.value = false
  confirmingClearHistory.value = false
}

function confirmClearHistory() {
  player.clearRecent()
  confirmingClearHistory.value = false
}

function replay(song) {
  closeHistoryModal()
  player.select(song.id)
}

const count = computed(() => props.matches.length)
const listMode = computed(() => props.searching || view.list)
function choose(song, expand = false) {
  emit('play', song, expand)
}
function closeList() {
  view.list = false
  emit('reset')
  window.scrollTo(0, 0)
}
</script>
<template>
  <div class="home-stage">
    <div v-if="count && !listMode" class="marquee-view">
      <MarqueeCoverWall
        :tracks="matches"
        :current-id="player.id"
        :playing="player.playing"
        :paused="view.paused"
        @play="choose($event, true)"
        @more="selected = $event"
      />
      <div class="wall-shortcuts">
        <button
          :aria-label="view.paused ? '继续轮播' : '暂停轮播'"
          @click="view.paused = !view.paused"
        >
          <Play v-if="view.paused" :size="16" />
          <Pause v-else :size="16" />
        </button>
        <button aria-label="听歌记录与统计" data-hint @click="recentOpen = true">
          <History :size="17" />
        </button>
        <button aria-label="全部曲目" data-hint @click="view.list = true">
          <ListMusic :size="17" />
        </button>
      </div>
    </div>
    <p v-else-if="!listMode" class="home-empty home-catalog-empty">{{ notice || '暂无曲目' }}</p>
    <section v-else class="home-results" :class="{ 'query-page': hasQuery }" :aria-label="heading">
      <SearchLinks v-if="hasQuery" :query="search" :matches="matches" />
      <TrackViews
        v-if="count"
        :key="hasQuery ? 'query' : searching ? 'results' : 'library'"
        :inline-search="hasQuery"
        :tracks="matches"
        :memory-key="hasQuery ? 'query' : searching ? 'results' : 'library'"
        :play-label="hasQuery ? '播放全部结果' : '播放全部'"
        @play="choose"
        @back="closeList"
        @all="emit('play', matches[0], false, true)"
      >
        <div class="song-index">
          <div
            v-for="(song, i) in matches"
            :key="song.id"
            class="index-entry"
            data-track-row
            :class="{ chosen: song.id === player.id }"
          >
            <button class="home-result" @click="choose(song)">
              <small>{{ String(i + 1).padStart(2, '0') }}</small>
              <img :src="song.cover" alt="" loading="lazy" />
              <span class="index-title">{{ song.title }}</span>
              <span class="index-artist">
                {{ song.artist }}
                <em v-if="player.listenCounts[song.id]" class="index-plays">
                  · {{ player.listenCounts[song.id] }} 次
                </em>
              </span>
              <time>{{ time(song.duration) }}</time>
            </button>
            <div class="result-actions">
              <FavoriteButton :song="song" class="index-heart" />
              <button
                data-hint
                aria-haspopup="dialog"
                class="index-more"
                :aria-label="song.title + ' 更多操作'"
                @click="selected = song"
              >
                <MoreHorizontal />
              </button>
            </div>
          </div>
        </div>
      </TrackViews>
      <div v-else-if="hasQuery" class="track-views query-empty">
        <button data-page-back aria-label="返回展厅" @click="closeList"><ChevronLeft /></button>
        <SearchX :size="40" :stroke-width="1.4" />
        <h2>没有匹配的歌曲</h2>
        <p>试试更短的歌名，或换一个歌手名</p>
        <button @click="search = ''">清除关键词</button>
      </div>
      <div v-else class="home-empty">
        没有找到匹配的曲目，试试其他歌名或歌手。
        <button data-page-back @click="closeList">返回展厅</button>
      </div>
    </section>

    <Modal v-if="recentOpen" title="听歌记录与统计" @close="closeHistoryModal">
      <template #header-actions>
        <template v-if="hasListenHistory && confirmingClearHistory">
          <button type="button" class="history-action" @click="confirmingClearHistory = false">
            取消
          </button>
          <button type="button" class="history-action danger" @click="confirmClearHistory">
            确认清空
          </button>
        </template>
        <button
          v-else-if="hasListenHistory"
          type="button"
          class="history-action"
          @click="confirmingClearHistory = true"
        >
          清空记录
        </button>
      </template>
      <ListeningStats @play="replay" />
    </Modal>
    <TrackActions v-if="selected" :song="selected" @close="selected = null" />
  </div>
</template>

<style scoped>
.marquee-view {
  min-width: 0;
}
.wall-shortcuts {
  position: fixed;
  bottom: 28px;
  right: 2vw;
  display: flex;
  align-items: center;
  background: #fff;
  border-radius: 28px;
  box-shadow: 0 2px 12px #0001;
  z-index: 3;
}
.wall-shortcuts button {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 50%;
}
.wall-shortcuts button:hover {
  background: #eee;
}
.index-plays {
  font-style: normal;
  font-size: 12px;
  opacity: 0.72;
}
.history-action {
  padding: 4px 8px;
  border-radius: 8px;
  font-size: 13px;
  color: #76767c;
  background: transparent;
}
.history-action:hover {
  background: #1414160a;
  color: #161618;
  filter: none;
}
@media (max-width: 940px) {
  .wall-shortcuts {
    position: static;
    width: fit-content;
    margin: 6px auto 0;
  }
  .marquee-view {
    --home-clearance: calc(148px + env(safe-area-inset-bottom));
  }
}
@media (max-height: 510px) and (orientation: landscape) {
  .marquee-view {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 46px;
    align-items: center;
    --home-clearance: 148px;
  }
  .wall-shortcuts {
    position: static;
    flex-direction: column;
    margin: 0;
  }
  .wall-shortcuts button {
    height: clamp(28px, 9dvh, 40px);
  }
}
</style>
