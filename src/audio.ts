const clips = {
  display: [
    'display-burst-1.ogg',
    'display-burst-2.ogg',
    'display-burst-3.ogg',
    'display-burst-4.ogg',
  ],
  single: 'single-firework-burst.ogg',
  rocket: '840511-rocket-launch.ogg',
  whistle: '336008-whistle-and-explosion.ogg',
  crackle: '750682-firework-crackle.ogg',
}

const baseUrl = '/-FireRealm-3D/'
let enabled = true
let unlocked = false
const activeVoices: HTMLAudioElement[] = []
const MAX_OVERLAPPING_VOICES = 4
const lastByFamily = new Map<string, number>()

export const SOUND_FAMILY: Record<string, 'single' | 'display' | 'silent'> = {
  peony: 'single', chrysanthemum: 'display', kamuro: 'display', 'falling-leaves': 'display', bees: 'single', 'darting-stars': 'single', ring: 'single', 'double-ring': 'single',
  'double-peony': 'display', pistil: 'display', willow: 'display', 'silver-willow': 'display',
  palm: 'display', crossette: 'single', strobe: 'single', glitter: 'single', crackle: 'display',
  'color-change': 'single', horsetail: 'display', comet: 'single',
  'multi-break': 'display', 'golden-brocade': 'display', 'rainbow-cloud': 'display',
  dahlia: 'single', 'rocket-peony': 'single', 'rocket-willow': 'display',
  'roman-candle': 'single',
  // 喷泉不是空中爆炸，当前没有足够匹配的真实喷射录音，因此不播放错配爆响。
  'ground-fountain': 'silent', 'silver-fountain': 'silent', 'gold-fountain': 'silent',
  'color-core': 'display', 'emerald-peony': 'single', 'sapphire-chrysanthemum': 'display', mine: 'single',
  'straight-barrage': 'single', 'fan-cake': 'single', 'v-cake': 'display', 'z-cake': 'single', 'finale-barrage': 'display',
}

// 当前声音均来自真实录音的 CC0 预览片段，来源记录在 audio / audio-review manifest。
 // display-burst 是同一场现场录音的不同裁切，尚未人工听辨并确认对应烟花品种；
 // 因此这里只做可重复的片段分散，不宣称已经实现逐品种声学匹配。
export function getSoundFamily(presetId: string): 'single' | 'display' | 'silent' {
  return SOUND_FAMILY[presetId] ?? 'silent'
}

export function getRocketSoundFile(): string {
  return clips.rocket
}

export function getBurstSoundFile(presetId = 'peony', variation = 0): string | null {
  const family = getSoundFamily(presetId)
  if (family === 'silent') return null
  if (presetId === 'crackle') return clips.crackle
  if (family === 'single') return clips.single
  // Give different presets different deterministic starting cuts. Previously
  // every preset began at clip 1 because the counter was keyed by preset ID;
  // this made many supposedly different effects sound identical on first use.
  let presetOffset = 0
  for (const character of presetId) presetOffset = (presetOffset + character.charCodeAt(0)) % clips.display.length
  const cycle = Number.isFinite(variation) ? Math.abs(Math.floor(variation)) : 0
  const index = (presetOffset + cycle) % clips.display.length
  return clips.display[index]
}

function audioUrl(file: string, folder: 'audio' | 'audio-review' = 'audio-review') {
  return baseUrl + folder + '/' + file
}

function playClip(file: string, volume: number, folder: 'audio' | 'audio-review' = 'audio-review') {
  if (!enabled) return
  if (activeVoices.length >= MAX_OVERLAPPING_VOICES) {
    const oldest = activeVoices.shift()
    if (oldest) {
      oldest.pause()
      oldest.currentTime = 0
      oldest.removeAttribute('src')
      oldest.load()
    }
  }
  const voice = new Audio(audioUrl(file, folder))
  voice.preload = 'auto'
  voice.volume = volume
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

/** 在真实用户手势中预热音频，满足移动浏览器的播放策略。 */
export function unlockAudio() {
  if (!enabled || unlocked) return
  unlocked = true
  const primer = new Audio(audioUrl(clips.single, 'audio'))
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
    }).catch(() => { unlocked = false })
  }
}

/** 火箭离开发射点时播放真实录音，不再只在爆炸时响一次。 */
export function playRocketLaunchSound() {
  playClip(clips.rocket, 0.42)
}

/** 到达绽放点时播放真实爆响；噼啪型另用真实 crackle 录音。 */
export function playBurstSound(presetId = 'peony') {
  const file = getBurstSoundFile(presetId, lastByFamily.get(presetId) ?? 0)
  if (!file) return
  lastByFamily.set(presetId, (lastByFamily.get(presetId) ?? 0) + 1)
  playClip(file, presetId === 'crackle' ? 0.42 : 0.5, presetId === 'crackle' ? 'audio-review' : 'audio')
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
