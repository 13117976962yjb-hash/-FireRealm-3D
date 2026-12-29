const clips = {
  display: [
    'display-burst-1.ogg',
    'display-burst-2.ogg',
    'display-burst-3.ogg',
    'display-burst-4.ogg',
    'display-burst-5.ogg',
    'display-burst-6.ogg',
    'display-burst-7.ogg',
    'display-burst-8.ogg',
    'display-burst-9.ogg',
    'display-burst-10.ogg',
    'display-burst-11.ogg',
    'display-burst-12.ogg',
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
let launchCount = 0
const pendingSounds = new Set<ReturnType<typeof setTimeout>>()
let lastEcho = 0
let lastLaunchSound = 0
let lastBurstSound = 0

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
  heart: 'single', 'star-shell': 'single', smiley: 'single', salute: 'single', 'whistle-tourbillon': 'single',
  waterfall: 'silent', 'ground-spinner': 'silent', wheel: 'silent', sparkler: 'silent',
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

/** 同一段真实录音按弹型改变快慢：小弹清脆（大于 1），大弹低沉（小于 1）。 */
const SOUND_TONE: Record<string, number> = {
  bees: 1.3, 'darting-stars': 1.26, 'roman-candle': 1.22, comet: 1.18, strobe: 1.16, glitter: 1.14, 'fan-cake': 1.12, 'z-cake': 1.08,
  'straight-barrage': 1.05, smiley: 1.1, heart: 1.04, ring: 1.1, 'double-ring': 0.96, 'emerald-peony': 0.94, 'star-shell': 0.98,
  'color-change': 1.02, 'rocket-peony': 0.92, crossette: 1.08, mine: 0.86, 'whistle-tourbillon': 1.2,
  pistil: 1.06, 'color-core': 1.02, chrysanthemum: 0.98, 'double-peony': 0.94, 'sapphire-chrysanthemum': 0.92, dahlia: 1,
  'falling-leaves': 1.1, palm: 0.88, horsetail: 0.9, willow: 0.86, 'silver-willow': 0.9, 'rocket-willow': 0.88,
  kamuro: 0.82, 'golden-brocade': 0.84, 'multi-break': 0.95, 'v-cake': 1.04, 'finale-barrage': 0.8, 'rainbow-cloud': 0.9,
}

export function getSoundTone(presetId: string): number {
  return SOUND_TONE[presetId] ?? 1
}

function audioUrl(file: string, folder: 'audio' | 'audio-review' = 'audio-review') {
  return baseUrl + folder + '/' + file
}

function playClip(file: string, volume: number, folder: 'audio' | 'audio-review' = 'audio-review', rate = 1) {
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
  voice.playbackRate = rate * (0.94 + Math.random() * 0.12)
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

/** 火箭离开发射点时轮流播放两种升空录音和一段哨音录音。 */
export function playRocketLaunchSound(whistling = false) {
  // 齐射时升空声过密会把爆响挤出声道。
  if (Date.now() - lastLaunchSound < 300) return
  lastLaunchSound = Date.now()
  const launches: Array<[string, 'audio' | 'audio-review']> = [
    [clips.rocket, 'audio-review'],
    ['347163-firework-single-rocket-1.ogg', 'audio-review'],
    ['whistle.ogg', 'audio'],
  ]
  const [file, folder] = whistling ? launches[2] : launches[launchCount++ % launches.length]
  playClip(file, 0.42, folder)
}

const CRACKLING = new Set(['crackle', 'glitter', 'golden-brocade', 'kamuro', 'finale-barrage', 'crossette'])

/** 绽放声按距离延迟到达；随后叠加一次压低的回声，噼啪型再接噼啪录音。 */
export function playBurstSound(presetId = 'peony', distance = 35) {
  const file = getBurstSoundFile(presetId, lastByFamily.get(presetId) ?? 0)
  if (!file || !enabled || Date.now() - lastBurstSound < 90) return
  lastBurstSound = Date.now()
  lastByFamily.set(presetId, (lastByFamily.get(presetId) ?? 0) + 1)
  const gain = getDistanceGain(distance)
  const folder = presetId === 'crackle' ? 'audio-review' : 'audio'
  const tone = getSoundTone(presetId)
  later(getSoundDelay(distance), () => {
    // 雷鸣弹：音量更大、音调压低。
    if (presetId === 'salute') playClip(file, Math.min(1, gain), folder, 0.82)
    else playClip(file, (presetId === 'crackle' ? 0.42 : 0.6) * gain, folder, tone)
    // 分裂子爆会在瞬间连续触发，回声限流以免占满声道。
    if (Date.now() - lastEcho < 500) return
    lastEcho = Date.now()
    later(0.45, () => playClip(file, 0.16 * gain, folder, 0.72 * tone))
    if (CRACKLING.has(presetId) && presetId !== 'crackle') later(0.8, () => playClip('750682-firework-crackle.ogg', 0.3 * gain))
  })
}

/** 声音关闭时立即停止正在播放的录音。 */
export function toggleSound() {
  enabled = !enabled
  if (!enabled) cancelPendingSounds()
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
