import { ref } from 'vue'
import { defineStore } from 'pinia'
import { read, save } from '../persistence'

export const useFloatingBall = defineStore('floatingBall', () => {
  const confirmingPip = ref(false)
  const pipActive = ref(false)
  const skipConfirm = ref(read('pipSkipConfirm', false) === true)
  const anchorRect = ref(null)

  const videoSupported =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    Boolean(document.pictureInPictureEnabled) &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
    typeof HTMLVideoElement !== 'undefined' &&
    typeof HTMLVideoElement.prototype.requestPictureInPicture === 'function'

  const pipSupported =
    videoSupported ||
    (typeof window !== 'undefined' &&
      typeof window.documentPictureInPicture?.requestWindow === 'function')

  let openPipHandler = null
  let closePipHandler = null

  function setSkipConfirm(val) {
    skipConfirm.value = Boolean(val)
    save('pipSkipConfirm', skipConfirm.value)
  }

  function triggerFromButton(event) {
    if (pipActive.value) {
      closePip()
      return
    }
    if (confirmingPip.value) {
      confirmingPip.value = false
      return
    }
    if (skipConfirm.value && typeof openPipHandler === 'function') {
      openPipHandler()
      return
    }
    const target = event?.currentTarget
    if (target?.getBoundingClientRect) {
      const r = target.getBoundingClientRect()
      anchorRect.value = { left: r.left, top: r.top, width: r.width, height: r.height }
    } else {
      anchorRect.value = null
    }
    confirmingPip.value = true
  }

  function cancelPipConfirm() {
    confirmingPip.value = false
  }

  function registerPipHandlers({ open, close } = {}) {
    openPipHandler = open || null
    closePipHandler = close || null
  }

  function closePip() {
    if (typeof closePipHandler === 'function') closePipHandler()
  }

  return {
    confirmingPip,
    pipActive,
    skipConfirm,
    anchorRect,
    pipSupported,
    setSkipConfirm,
    triggerFromButton,
    cancelPipConfirm,
    registerPipHandlers,
    closePip,
  }
})
