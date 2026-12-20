<script setup>
import { computed, ref } from 'vue'
import { Play } from 'lucide-vue-next'
import { songs } from '../data/songs'
import { usePlayer } from '../stores/music'

const emit = defineEmits(['play'])
const player = usePlayer()
const tab = ref('recent')

const byId = computed(() => new Map(songs.map((song) => [song.id, song])))

const recentSongs = computed(() => player.recent.map((id) => byId.value.get(id)).filter(Boolean))

const rankedSongs = computed(() =>
  Object.entries(player.listenCounts)
    .map(([id, count]) => ({ song: byId.value.get(id), count: Number(count) || 0 }))
    .filter((entry) => entry.song && entry.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 15),
)

const totalPlays = computed(() =>
  Object.entries(player.listenCounts).reduce(
    (sum, [id, count]) => (byId.value.has(id) ? sum + (Number(count) || 0) : sum),
    0,
  ),
)

const heardTrackCount = computed(() => {
  const ids = new Set(recentSongs.value.map((song) => song.id))
  for (const { song } of rankedSongs.value) ids.add(song.id)
  return ids.size
})

const topArtist = computed(() => {
  const counts = new Map()
  for (const { song, count } of rankedSongs.value) {
    counts.set(song.artist, (counts.get(song.artist) || 0) + count)
  }
  if (!counts.size) {
    for (const song of recentSongs.value) {
      counts.set(song.artist, (counts.get(song.artist) || 0) + 1)
    }
  }
  let best = ''
  let max = 0
  for (const [artist, count] of counts) {
    if (count > max) {
      best = artist
      max = count
    }
  }
  return best || '—'
})
</script>

<template>
  <div class="stats-panel">
    <div class="stats-overview" aria-label="听歌统计概览">
      <div class="stat-item">
        <small>有效播放</small>
        <strong>
          {{ totalPlays }}
          <span class="stat-unit">次</span>
        </strong>
      </div>
      <div class="stat-item">
        <small>听过曲目</small>
        <strong>
          {{ heardTrackCount }}
          <span class="stat-unit">首</span>
        </strong>
      </div>
      <div class="stat-item">
        <small>偏爱歌手</small>
        <strong class="stat-artist" :title="topArtist">{{ topArtist }}</strong>
      </div>
    </div>

    <div class="stats-tabs" role="tablist" aria-label="记录视图">
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'recent'"
        :class="{ active: tab === 'recent' }"
        @click="tab = 'recent'"
      >
        最近播放
        <span v-if="recentSongs.length" class="tab-count">{{ recentSongs.length }}</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'top'"
        :class="{ active: tab === 'top' }"
        @click="tab = 'top'"
      >
        常听排行
        <span v-if="rankedSongs.length" class="tab-count">{{ rankedSongs.length }}</span>
      </button>
    </div>

    <template v-if="tab === 'recent'">
      <p v-if="!recentSongs.length" class="stats-empty">还没有播放记录</p>
      <div v-else class="stats-list">
        <button
          v-for="song in recentSongs"
          :key="song.id"
          type="button"
          class="recent-row"
          @click="emit('play', song)"
        >
          <img :src="song.cover" alt="" loading="lazy" />
          <span class="stats-meta">
            <b>{{ song.title }}</b>
            <small>{{ song.artist }}</small>
          </span>
          <small v-if="player.listenCounts[song.id]" class="play-count">
            {{ player.listenCounts[song.id] }} 次
          </small>
          <Play :size="16" />
        </button>
      </div>
    </template>

    <template v-else>
      <p v-if="!rankedSongs.length" class="stats-empty">单曲收听满 15 秒后会自动计入常听排行</p>
      <div v-else class="stats-list">
        <button
          v-for="({ song, count }, index) in rankedSongs"
          :key="song.id"
          type="button"
          class="recent-row"
          @click="emit('play', song)"
        >
          <em class="rank-num" :class="{ podium: index < 3 }">{{ index + 1 }}</em>
          <img :src="song.cover" alt="" loading="lazy" />
          <span class="stats-meta">
            <b>{{ song.title }}</b>
            <small>{{ song.artist }}</small>
          </span>
          <small class="play-count">{{ count }} 次</small>
          <Play :size="16" />
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.stats-panel {
  --line-subtle: #14141614;
  --label-ink: #76767c;
  --value-ink: #161618;
  --tabs-bg: #eff0f2;
  --tab-ink: #5e5e64;
  --tab-hover: #1414160a;
  --tab-active-bg: #18181a;
  --tab-active-ink: #ffffff;
  --tab-badge-bg: #14141612;
  --tab-active-badge-bg: #ffffff29;
}

.stats-overview {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 6px 0 16px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--line-subtle);
}

.stat-item {
  padding: 0 12px;
  min-width: 0;
}

.stat-item:first-child {
  padding-left: 2px;
}

.stat-item + .stat-item {
  border-left: 1px solid var(--line-subtle);
}

.stat-item small {
  display: block;
  font-size: 12px;
  color: var(--label-ink);
  margin-bottom: 5px;
}

.stat-item strong {
  display: block;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--value-ink);
  letter-spacing: -0.025em;
}

.stat-unit {
  margin-left: 3px;
  font-size: 12px;
  font-weight: 500;
  color: var(--label-ink);
}

.stat-artist {
  font-size: 15px !important;
  font-weight: 650 !important;
  line-height: 1.7 !important;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stats-tabs {
  display: inline-grid;
  grid-template-columns: auto auto;
  gap: 3px;
  padding: 3px;
  margin-bottom: 12px;
  border-radius: 999px;
  background: var(--tabs-bg);
}

.stats-tabs button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 16px;
  border-radius: 999px;
  font-size: 13.5px;
  font-weight: 550;
  color: var(--tab-ink);
  transition:
    background 160ms ease,
    color 160ms ease;
}

.stats-tabs button:hover:not(.active) {
  background: var(--tab-hover);
  color: var(--value-ink);
}

.stats-tabs button.active {
  background: var(--tab-active-bg);
  color: var(--tab-active-ink);
  font-weight: 650;
  box-shadow: 0 2px 6px #1414161f;
}

.tab-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--tab-badge-bg);
  font-size: 11.5px;
  line-height: 1.4;
}

.stats-tabs button.active .tab-count {
  background: var(--tab-active-badge-bg);
  color: var(--tab-active-ink);
}

.stats-list {
  display: grid;
  gap: 2px;
}

.stats-list .recent-row:hover {
  filter: none;
}

.stats-meta {
  flex: 1;
  min-width: 0;
  text-align: left;
}

.stats-meta b,
.stats-meta small {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stats-meta small {
  color: var(--label-ink);
}

.rank-num {
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  flex: none;
  font-style: normal;
  border-radius: 50%;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--label-ink);
}

.rank-num.podium {
  background: var(--tab-active-bg);
  color: var(--tab-active-ink);
}

.play-count {
  flex: none;
  color: var(--label-ink);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.stats-empty {
  padding: 28px 12px;
  text-align: center;
  color: var(--label-ink);
  font-size: 13.5px;
  margin: 0;
}
</style>
