<script setup>
import Modal from './Modal.vue'

const emit = defineEmits(['close'])

const groups = [
  {
    title: '播放控制',
    items: [
      { keys: ['Space'], label: '播放 / 暂停' },
      { keys: ['←', '→'], label: '快退 / 快进 5 秒' },
      { keys: ['Shift', '← / →'], label: '上一首 / 下一首' },
      { keys: ['Shift', '↑ / ↓'], label: '音量 +5% / -5%（播放页可直接按 ↑ / ↓）' },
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
    <div v-for="group in groups" :key="group.title" class="shortcut-group">
      <h3>{{ group.title }}</h3>
      <dl class="shortcut-list">
        <div v-for="item in group.items" :key="item.label" class="shortcut-row">
          <dt>{{ item.label }}</dt>
          <dd>
            <template v-for="(key, index) in item.keys" :key="key">
              <span v-if="index" class="shortcut-plus">+</span>
              <kbd>{{ key }}</kbd>
            </template>
          </dd>
        </div>
      </dl>
    </div>
    <p class="shortcut-note">
      已联动系统媒体中心（MediaSession）：浏览器切到后台或最小化时，可直接使用键盘多媒体键、蓝牙耳机触控或系统音量浮层控制播放与切歌。
    </p>
  </Modal>
</template>

<style scoped>
.shortcut-group + .shortcut-group {
  margin-top: 16px;
}

.shortcut-group h3 {
  margin-top: 4px;
}

.shortcut-list {
  margin: 0;
  display: grid;
  gap: 8px;
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px solid #ffffff12;
  font-size: 13.5px;
}

.shortcut-row dt {
  color: #e9e5f3;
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
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid #ffffff2b;
  background: #ffffff12;
  color: #f7f4ff;
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
}

.shortcut-plus {
  color: var(--muted);
  font-size: 12px;
}

.shortcut-note {
  margin: 16px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: #ffffff0a;
  color: var(--muted);
  font-size: 12.5px;
  line-height: 1.55;
}
</style>
