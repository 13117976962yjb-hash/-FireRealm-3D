type AudioClip = { file: string }

const clips: AudioClip[] = [
  { file: 'display-burst-1.ogg' },
  { file: 'display-burst-2.ogg' },
  { file: 'display-burst-3.ogg' },
  { file: 'display-burst-4.ogg' },
  { file: 'single-firework-burst.ogg' },
]

const baseUrl = '/-FireRealm-3D/'
let enabled = true
let unlocked = false
let lastClip = -1
const activeVoices: HTMLAudioElement[] = []
const MAX_OVERLAPPING_VOICES = 3

function audioUrl(file: string) {
  return baseUrl + 'audio/' + file
}

/** 在真实用户手势中预热 HTMLAudioElement；不生成任何声音。 */
export function unlockAudio() {
  if (!enabled || unlocked) return
  unlocked = true
  const primer = new Audio(audioUrl(clips[0].file))
  primer.preload = 'auto'
  primer.muted = true
  primer.volume = 0
  const result = primer.play()
  if (result && typeof result.then === 'function') {
    void result.then(() => {
      primer.pause()
      primer.currentTime = 0
      primer.removeAttribute('src')
      primer.load()
    }).catch(() => {
      // 浏览器拒绝自动播放时，正式播放仍会在下一次用户手势后重试。
      unlocked = false
    })
  }
}

/** 只播放来自 CC0 烟花录音的真实爆响片段。 */
export function playBurstSound(_presetId?: string) {
  if (!enabled) return
  if (activeVoices.length >= MAX_OVERLAPPING_VOICES) {
    const oldest = activeVoices.shift()
    if (oldest) {
      oldest.pause()
      oldest.currentTime = 0
    }
  }

  let index = Math.floor(Math.random() * clips.length)
  if (clips.length > 1 && index === lastClip) index = (index + 1 + Math.floor(Math.random() * (clips.length - 1))) % clips.length
  lastClip = index

  const voice = new Audio(audioUrl(clips[index].file))
  voice.preload = 'auto'
  voice.volume = 0.52 + Math.random() * 0.06
  voice.setAttribute('playsinline', '')
  activeVoices.push(voice)
  const cleanup = () => {
    const position = activeVoices.indexOf(voice)
    if (position >= 0) activeVoices.splice(position, 1)
    voice.pause()
    voice.removeAttribute('src')
    voice.load()
  }
  voice.addEventListener('ended', cleanup, { once: true })
  voice.addEventListener('error', cleanup, { once: true })
  void voice.play().catch(cleanup)
}

/** 声音关闭时立即停止正在播放的录音。 */
export function toggleSound() {
  enabled = !enabled
  if (!enabled) {
    for (const voice of activeVoices.splice(0)) {
      voice.pause()
      voice.currentTime = 0
      voice.removeAttribute('src')
      voice.load()
    }
  }
  return enabled
}
