<script setup>
import { computed, ref } from 'vue'
import { History } from 'lucide-vue-next'
import { songs } from '../data/songs'
import { usePlayer } from '../stores/music'
import Modal from './Modal.vue'
import ListeningStats from './ListeningStats.vue'
const player = usePlayer()
const recentOpen = ref(false)
const confirmingClearHistory = ref(false)

const hasListenHistory = computed(() => {
  const recent = new Set(player.recent)
  return songs.some(({ id }) => recent.has(id) || player.listenCounts[id] > 0)
})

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
</script>
<template>
  <button
    class="home-icon home-recent"
    aria-label="最近播放"
    aria-description="查看听歌记录与统计"
    data-hint
    @click="recentOpen = true"
  >
    <History :size="17" />
  </button>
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
</template>
<style scoped>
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
</style>
