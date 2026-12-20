<script setup>
import { computed, provide, ref } from 'vue'
import { SkipForward, Disc3, Music2, MicVocal, ListMusic } from 'lucide-vue-next'
import { usePlayer } from '../stores/music'
import { lyricTimelineKey, useLyricTimeline } from '../useLyricTimeline'
import { time } from '../persistence'
import { vHorizontalSwipe } from '../horizontalSwipe'
import LyricsPanel from './LyricsPanel.vue'

defineProps({ immersive: Boolean })
const player = usePlayer()
const chapterMenu = ref(null)
const panel = ref(null)
const song = computed(() => player.song)
const timeline = useLyricTimeline()
provide(lyricTimelineKey, timeline)
const { lyrics: lines, firstVoice, gaps, gap, active, upcoming } = timeline
const phase = computed(() => {
  if (firstVoice.value == null) return song.value.plainLyrics ? 'text' : 'art'
  if (active.value === -1 && upcoming.value === null) return 'intro'
  return gap.value ? 'break' : 'voice'
})
const reading = computed(
  () => panel.value?.browsing || phase.value === 'voice' || phase.value === 'text',
)
const chapterOptions = computed(() => {
  if (firstVoice.value == null) return []
  const options = []
  if (firstVoice.value > 1) options.push({ id: 'intro', label: '前奏', at: 0, icon: Disc3 })
  options.push({ id: 'voice', label: '人声', at: firstVoice.value, icon: MicVocal })
  if (gaps.value.length)
    options.push({
      id: 'break',
      label: '间奏',
      at: (gap.value ?? gaps.value[0]).start,
      icon: Music2,
    })
  return options
})
const voiceCue = computed(() => {
  if (reading.value) return null
  if (phase.value === 'intro' && firstVoice.value > 4) return firstVoice.value
  if (phase.value === 'break') return lines.value[gap.value.nextIndex]?.start
  return null
})
function go(at) {
  if (panel.value?.browsing) panel.value.toggleBrowse()
  if (chapterMenu.value) chapterMenu.value.open = false
  player.seek(at)
}
defineExpose({
  browsing: computed(() => !!panel.value?.browsing),
  resume: () => panel.value?.resume(),
  openBrowse: () => panel.value?.openBrowse(),
  toggleBrowse: () => panel.value?.toggleBrowse(),
})
</script>

<template>
  <div
    v-if="!immersive"
    v-horizontal-swipe="{ step: player.step, enabled: () => player.queue.length > 1 }"
    class="now-content"
    :class="{ swipeable: player.queue.length > 1 }"
  >
    <div class="now-album">
      <Transition name="sleeve-turn">
        <img :key="song.cover" :src="song.cover" alt="" draggable="false" />
      </Transition>
      <div class="now-meta">
        <h1>{{ song.title }}</h1>
        <p>{{ song.artist }}</p>
      </div>
    </div>
    <LyricsPanel v-if="lines.length" ref="panel" />
    <div v-else-if="song.plainLyrics" class="plain-lyrics" tabindex="0">{{ song.plainLyrics }}</div>
    <p v-else class="no-lyrics">{{ song.vocal ? '暂无歌词' : '纯音乐' }}</p>
  </div>
  <div
    v-else
    class="cinema"
    :class="{ 'cinema-reading': reading, 'cinema-spinning': player.playing }"
    :data-phase="phase"
  >
    <div
      v-horizontal-swipe="{ step: player.step, enabled: () => player.queue.length > 1 }"
      class="cinema-stage"
    >
      <div class="cinema-art" aria-hidden="true">
        <div class="cinema-disc">
          <div
            class="disc-label"
            :style="{ backgroundImage: 'url(' + JSON.stringify(song.cover) + ')' }"
          ></div>
        </div>
        <div class="cinema-sleeve">
          <Transition name="sleeve-turn">
            <img :key="song.cover" :src="song.cover" alt="" draggable="false" />
          </Transition>
        </div>
      </div>
      <div class="cinema-titles" :class="{ 'long-title': song.title.length > 17 }">
        <span class="cinema-phase" role="status">
          <i></i>
          {{
            {
              intro: '前奏',
              voice: '人声',
              break: '间奏',
              art: song.vocal ? '暂无歌词' : '纯音乐',
              text: '歌词',
            }[phase]
          }}
        </span>
        <h1 :title="song.title">{{ song.title }}</h1>
        <p>{{ song.artist }}</p>
        <button v-if="voiceCue" class="voice-cue" aria-label="跳过器乐段" @click="go(voiceCue)">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="14" />
            <circle
              cx="16"
              cy="16"
              r="14"
              pathLength="1"
              stroke-dasharray="1"
              :stroke-dashoffset="
                Math.max(0, (voiceCue - player.position) / (voiceCue - (gap?.start ?? 0)))
              "
            />
          </svg>
          <SkipForward :size="13" />
          跳过{{ phase === 'intro' ? '前奏' : '间奏' }}
          <small>{{ time(Math.max(0, Math.ceil(voiceCue - player.position))) }}</small>
        </button>
      </div>
      <div v-if="lines.length || song.plainLyrics" class="cinema-words" :inert="!reading">
        <LyricsPanel v-if="lines.length" ref="panel" immersive />
        <div v-else class="plain-lyrics" tabindex="0" aria-label="歌词">{{ song.plainLyrics }}</div>
      </div>
    </div>
  </div>
  <Teleport defer to=".now-header .now-tools">
    <details
      v-if="chapterOptions.length > 1"
      ref="chapterMenu"
      class="chapter-menu"
      @keydown.esc="chapterMenu.open = false"
      @focusout="!chapterMenu.contains($event.relatedTarget) && (chapterMenu.open = false)"
    >
      <summary class="now-tool" aria-label="段落跳转" data-hint><ListMusic /></summary>
      <nav class="cinema-chapters" aria-label="段落跳转">
        <button
          v-for="item in chapterOptions"
          :key="item.id"
          :aria-current="phase === item.id ? 'true' : undefined"
          :aria-label="'跳到' + item.label"
          @click="go(item.at)"
        >
          <component :is="item.icon" :size="14" />
          {{ item.label }}
          <small>{{ time(item.at) }}</small>
        </button>
      </nav>
    </details>
  </Teleport>
</template>
