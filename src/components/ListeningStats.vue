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
  <div class="stats-overview" aria-label="听歌统计概览">
    <div class="stat-card">
      <small>有效播放</small>
      <strong>
        {{ totalPlays }}
        <span class="stat-unit">次</span>
      </strong>
    </div>
    <div class="stat-card">
      <small>听过曲目</small>
      <strong>
        {{ heardTrackCount }}
        <span class="stat-unit">首</span>
      </strong>
    </div>
    <div class="stat-card">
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
      <span v-if="recentSongs.length">{{ recentSongs.length }}</span>
    </button>
    <button
      type="button"
      role="tab"
      :aria-selected="tab === 'top'"
      :class="{ active: tab === 'top' }"
      @click="tab = 'top'"
    >
      常听排行
      <span v-if="rankedSongs.length">{{ rankedSongs.length }}</span>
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
        <span v-if="player.listenCounts[song.id]" class="play-badge">
          {{ player.listenCounts[song.id] }} 次
        </span>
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
        <span class="rank-num" :class="{ podium: index < 3 }">{{ index + 1 }}</span>
        <img :src="song.cover" alt="" loading="lazy" />
        <span class="stats-meta">
          <b>{{ song.title }}</b>
          <small>{{ song.artist }}</small>
        </span>
        <span class="play-badge">{{ count }} 次</span>
        <Play :size="16" />
      </button>
    </div>
  </template>
</template>

<style scoped>
.stats-overview {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

.stat-card {
  padding: 10px 12px;
  border-radius: 12px;
  background: #ffffff0c;
  border: 1px solid #ffffff14;
  min-width: 0;
}

.stat-card small {
  display: block;
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 4px;
}

.stat-card strong {
  display: block;
  font-size: 19px;
  line-height: 1.2;
  color: #f7f4ff;
}

.stat-unit {
  margin-left: 3px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
}

.stat-artist {
  font-size: 15px !important;
  line-height: 1.45 !important;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stats-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  margin-bottom: 12px;
  border-radius: 12px;
  background: #ffffff0d;
}

.stats-tabs button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 9px;
  font-size: 13px;
  color: var(--muted);
}

.stats-tabs button.active {
  background: #ffffff1c;
  color: #fff;
  font-weight: 600;
}

.stats-tabs span {
  padding: 1px 6px;
  border-radius: 10px;
  background: #ffffff14;
  font-size: 11.5px;
}

.stats-list {
  display: grid;
  gap: 2px;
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

.rank-num {
  width: 22px;
  flex-shrink: 0;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}

.rank-num.podium {
  color: var(--accent);
}

.play-badge {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: #ffffff12;
  color: #d7d2e6;
  font-size: 12px;
}

.stats-empty {
  padding: 28px 12px;
  text-align: center;
  color: var(--muted);
  font-size: 13.5px;
  margin: 0;
}
</style>
