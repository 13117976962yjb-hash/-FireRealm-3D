const clips = {
  display: [
    'display-burst-1.ogg',
    'display-burst-2.ogg',
    'display-burst-3.ogg',
    'display-burst-4.ogg',
  ],
  single: 'single-firework-burst.ogg',
}

const baseUrl = '/-FireRealm-3D/'
let enabled = true
let unlocked = false
const activeVoices: HTMLAudioElement[] = []
const MAX_OVERLAPPING_VOICES = 3
const lastByFamily = new Map<string, number>()

// 目前素材只有两条原始录音的裁剪版本，不能假称每一种烟花都有专属实录。
// 先按视觉/燃放形态分组，固定从对应音色池取片段，避免所有类型共用完全随机的声音池。
export const SOUND_FAMILY: Record<string, 'single' | 'display' | 'silent'> = {
  peony: 'single',
  chrysanthemum: 'display',
  ring: 'single',
  'double-peony': 'display',
  willow: 'display',
  'silver-willow': 'display',
  palm: 'display',
  crossette: 'single',
  strobe: 'single',
  crackle: 'display',
  'color-change': 'single',
  horsetail: 'display',
  comet: 'single',
  'multi-break': 'display',
  'golden-brocade': 'display',
  'rainbow-cloud': 'display',
  dahlia: 'single',
  'rocket-peony': 'single',
  'rocket-willow': 'display',
  'roman-candle': 'single',
  // 喷泉是持续燃烧/喷射，不是空中礼花弹爆炸；缺少对应实录时保持静音，避免错配爆响。
  'ground-fountain': 'silent',
}

// 安全闸门：候选录音尚未经过人工试听确认前，生产环境一律静音。
// 完成试听、逐条确认内容与使用权后，才可将对应来源加入正式批准清单。
const HUMAN_APPROVED_AUDIO_SOURCES = new Set<number>()
const SOURCE_IDS_BY_FAMILY: Record<'single' | 'display', number[]> = {
  single: [422079],
  display: [409055],
}

export function getSoundFamily(presetId: string): 'single' | 'display' | 'silent' {
  const candidate = SOUND_FAMILY[presetId]
  if (!candidate || candidate === 'silent') return 'silent'
  const approved = SOURCE_IDS_BY_FAMILY[candidate].some(id => HUMAN_APPROVED_AUDIO_SOURCES.has(id))
  return approved ? candidate : 'silent'
}

function audioUrl(file: string) {
  return baseUrl + 'audio/' + file
}

/** 在真实用户手势中预热 HTMLAudioElement；不生成任何声音。 */
export function unlockAudio() {
  if (!enabled || unlocked) return
  unlocked = true
  const primer = new Audio(audioUrl(clips.single))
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
      unlocked = false
    })
  }
}

/** 播放真实录音；按烟花形态分组，不用合成器或随机噪声伪造差异。 */
export function playBurstSound(presetId = 'peony') {
  if (!enabled) return

  // 静音预设必须在占用音轨之前退出，不能为了“播放静音”中断已有真实录音。
  const family = getSoundFamily(presetId)
  if (family === 'silent') return

  if (activeVoices.length >= MAX_OVERLAPPING_VOICES) {
    const oldest = activeVoices.shift()
    if (oldest) {
      oldest.pause()
      oldest.currentTime = 0
    }
  }
  const pool = family === 'single' ? [clips.single] : clips.display
  const previous = lastByFamily.get(family) ?? -1
  const index = pool.length === 1 ? 0 : (previous + 1) % pool.length
  lastByFamily.set(family, index)

  const voice = new Audio(audioUrl(pool[index]))
  voice.preload = 'auto'
  voice.volume = family === 'display' ? 0.48 : 0.54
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
