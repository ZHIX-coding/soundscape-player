<script setup>
import { Music2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { usePassageProgress } from '../usePassageProgress'
import { usePlayer } from '../stores/music'
const player = usePlayer()
const props = defineProps({
  remaining: { type: Object, default: null },
  visible: Boolean,
  announce: Boolean,
  outro: Boolean,
})
const meter = ref(null)
const end = computed(() => props.outro ? player.duration : props.remaining?.end)
usePassageProgress(meter, () => props.remaining?.start, () => end.value)
</script>

<template>
  <div v-if="announce" class="visually-hidden" role="status">
    {{ visible ? (outro ? '尾奏' : '间奏') : '' }}
  </div>
  <Transition name="interlude">
    <span v-if="visible" class="interlude-cue" aria-hidden="true">
      <i v-if="Number.isFinite(end) && end > remaining?.start" class="interlude-meter">
        <i ref="meter" />
      </i>
      <Music2 v-else />
      {{ outro ? '尾奏' : '间奏' }}
    </span>
  </Transition>
</template>

<style scoped>
.interlude-meter {
  width: clamp(46px, 6vw, 98px);
  height: 2px;
  background: #fff3;
  overflow: hidden;
  border-radius: 2px;
}
.interlude-meter i {
  display: block;
  height: 100%;
  background: var(--stage-edge, #fff);
  transform-origin: left;
}
</style>
