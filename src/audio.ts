import { playSynth, type SynthKind } from './synth-audio'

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
const MAX_OVERLAPPING_VOICES = 10
let context: AudioContext | null = null
const pendingSounds = new Set<ReturnType<typeof setTimeout>>()
let lastBoom = 0

/** 场景单位换算成声音延迟：越远越晚到达，最多约 1.4 秒。 */
export function getSoundDelay(distance: number): number {
  return Number.isFinite(distance) ? Math.min(1.4, Math.max(0, distance - 10) * 0.018) : 0
}

export function getDistanceGain(distance: number): number {
  return Number.isFinite(distance) ? Math.min(1, Math.max(0.45, 35 / Math.max(1, distance))) : 1
}

function later(seconds: number, play: () => void) {
  const timer = setTimeout(() => { pendingSounds.delete(timer); play() }, seconds * 1000)
  pendingSounds.add(timer)
}

function synth(kind: SynthKind, pan: number, level: number) {
  if (!enabled || !context) return
  if (context.state === 'suspended') void context.resume()
  playSynth(context, kind, context.currentTime, pan, level)
}

/** 取消还在路上的延迟声音。 */
export function cancelPendingSounds() {
  pendingSounds.forEach(clearTimeout)
  pendingSounds.clear()
}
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
  // 每次略微改变音调，避免同一录音听起来完全重复。
  voice.preservesPitch = false
  voice.playbackRate = 0.92 + Math.random() * 0.16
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
  if (!context && typeof AudioContext !== 'undefined') context = new AudioContext()
  void context?.resume()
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

/** 火箭离开发射点时播放真实录音；部分升空叠加哨音。 */
export function playRocketLaunchSound(pan = 0) {
  playClip(clips.rocket, 0.42)
  if (Math.random() < 0.35) synth('whistle', pan, 1)
}

export function playFountainSound(pan = 0) {
  synth('fountain', pan, 1)
}

const CRACKLING = new Set(['crackle', 'glitter', 'golden-brocade', 'kamuro', 'finale-barrage', 'crossette'])

/** 绽放声按距离延迟到达：真实录音，再叠加轰鸣回声与噼啪。 */
export function playBurstSound(presetId = 'peony', distance = 35, pan = 0) {
  const file = getBurstSoundFile(presetId, lastByFamily.get(presetId) ?? 0)
  if (!file || !enabled) return
  lastByFamily.set(presetId, (lastByFamily.get(presetId) ?? 0) + 1)
  const gain = getDistanceGain(distance)
  later(getSoundDelay(distance), () => {
    playClip(file, (presetId === 'crackle' ? 0.42 : 0.5) * gain, presetId === 'crackle' ? 'audio-review' : 'audio')
    // 分裂子爆会在瞬间连续触发，轰鸣层限流避免爆音。
    if (Date.now() - lastBoom < 140) return
    lastBoom = Date.now()
    synth('boom', pan, gain)
    if (CRACKLING.has(presetId)) later(0.7, () => synth('crackle', pan, gain))
  })
}

/** 声音关闭时立即停止正在播放的录音。 */
export function toggleSound() {
  enabled = !enabled
  if (!enabled) { cancelPendingSounds(); void context?.suspend() }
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
