<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Modal from './Modal.vue'

const emit = defineEmits(['close'])
const route = useRoute()
const isLight = computed(() => !['/queue', '/player'].includes(route.path))

const groups = [
  {
    title: '播放控制',
    items: [
      { keys: ['Space'], label: '播放 / 暂停' },
      { keys: ['←', '→'], sep: '/', label: '快退 / 快进 5 秒' },
      { keys: ['Shift', '← / →'], sep: '+', label: '上一首 / 下一首' },
      { keys: ['↑', '↓'], sep: '/', label: '音量 +5% / -5%' },
      { keys: ['M'], label: '静音 / 恢复原音量' },
      { keys: ['R'], label: '切换播放模式（顺序 / 随机 / 单曲循环）' },
      { keys: ['L'], label: '收藏 / 取消收藏当前曲目' },
    ],
  },
  {
    title: '浏览与界面',
    items: [
      { keys: ['/'], label: '聚焦顶部搜索框' },
      { keys: ['?'], label: '打开 / 关闭快捷键说明' },
      { keys: ['Esc'], label: '关闭弹窗 / 清空搜索 / 退出全屏' },
    ],
  },
]
</script>

<template>
  <Modal title="快捷键与媒体控制" panel-class="shortcut-panel" @close="emit('close')">
    <div class="shortcut-body" :class="{ 'is-light': isLight }">
      <div v-for="group in groups" :key="group.title" class="shortcut-group">
        <h3>{{ group.title }}</h3>
        <dl class="shortcut-list">
          <div v-for="item in group.items" :key="item.label" class="shortcut-row">
            <dt>{{ item.label }}</dt>
            <dd>
              <template v-for="(key, index) in item.keys" :key="key">
                <span v-if="index" class="shortcut-sep">{{ item.sep || '+' }}</span>
                <kbd>{{ key }}</kbd>
              </template>
            </dd>
          </div>
        </dl>
      </div>
      <p class="shortcut-note">
        已联动系统媒体中心（MediaSession）：浏览器切到后台或最小化时，可直接使用键盘多媒体键、蓝牙耳机触控或系统音量浮层控制播放与切歌。
      </p>
    </div>
  </Modal>
</template>

<style scoped>
.shortcut-body {
  --row-line: #ffffff16;
  --row-ink: #eeebf7;
  --muted-ink: #a4a2b3;
  --kbd-bg: #ffffff14;
  --kbd-border: #ffffff2e;
  --kbd-ink: #f7f4ff;
  --note-bg: #ffffff0c;
}

.shortcut-body.is-light {
  --row-line: #14141412;
  --row-ink: #1c1c1a;
  --muted-ink: #6e6c65;
  --kbd-bg: #f3f2ed;
  --kbd-border: #d8d6ce;
  --kbd-ink: #181817;
  --note-bg: #f5f4ef;
}

.shortcut-group + .shortcut-group {
  margin-top: 16px;
}

.shortcut-group h3 {
  margin-top: 4px;
  color: var(--muted-ink);
}

.shortcut-list {
  margin: 0;
  display: grid;
  gap: 6px;
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px solid var(--row-line);
  font-size: 13.5px;
}

.shortcut-row dt {
  color: var(--row-ink);
}

.shortcut-row dd {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

kbd {
  display: inline-block;
  min-width: 26px;
  padding: 2px 8px;
  border-radius: 7px;
  border: 1px solid var(--kbd-border);
  background: var(--kbd-bg);
  color: var(--kbd-ink);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  text-align: center;
}

.shortcut-sep {
  color: var(--muted-ink);
  font-size: 12px;
}

.shortcut-note {
  margin: 16px 0 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--note-bg);
  color: var(--muted-ink);
  font-size: 12.5px;
  line-height: 1.55;
}
</style>
