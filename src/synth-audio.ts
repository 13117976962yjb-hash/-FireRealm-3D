/** 用 Web Audio 合成的烟花声层，叠加在真实录音之上；无外部素材，无版权限制。 */
export type SynthKind = 'boom' | 'crackle' | 'whistle' | 'fountain'

export const SYNTH_DURATION: Record<SynthKind, number> = { boom: 3.2, crackle: 1.6, whistle: 1.3, fountain: 2.8 }

function noise(ctx: BaseAudioContext, seconds: number): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  return source
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number): BiquadFilterNode {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = frequency
  return node
}

function envelope(ctx: BaseAudioContext, at: number, peak: number, attack: number, duration: number): GainNode {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(peak, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  return gain
}

export function playSynth(ctx: BaseAudioContext, kind: SynthKind, at: number, pan = 0, level = 1) {
  const out = ctx.createStereoPanner()
  out.pan.value = Math.max(-1, Math.min(1, pan))
  out.connect(ctx.destination)
  const duration = SYNTH_DURATION[kind]

  if (kind === 'boom') {
    // 低频轰鸣，加两次逐渐变闷的远处回声。
    for (const [delay, volume, cutoff] of [[0, 0.7, 220], [0.42, 0.28, 140], [0.9, 0.13, 100]]) {
      const source = noise(ctx, 2)
      const gain = envelope(ctx, at + delay, volume * level, 0.012, 1.8)
      source.connect(filter(ctx, 'lowpass', cutoff)).connect(gain).connect(out)
      source.start(at + delay)
      source.stop(at + delay + 1.9)
    }
  } else if (kind === 'crackle') {
    for (let i = 0; i < 70; i++) {
      const start = at + Math.pow(Math.random(), 1.4) * (duration - 0.1)
      const source = noise(ctx, 0.03)
      const gain = envelope(ctx, start, (0.08 + Math.random() * 0.22) * level, 0.001, 0.025)
      source.connect(filter(ctx, 'highpass', 2200)).connect(gain).connect(out)
      source.start(start)
    }
  } else if (kind === 'whistle') {
    const tone = ctx.createOscillator()
    tone.frequency.setValueAtTime(1500, at)
    tone.frequency.exponentialRampToValueAtTime(2700, at + duration)
    const wobble = ctx.createOscillator()
    wobble.frequency.value = 18
    const depth = ctx.createGain()
    depth.gain.value = 45
    wobble.connect(depth).connect(tone.frequency)
    tone.connect(envelope(ctx, at, 0.07 * level, 0.15, duration)).connect(out)
    tone.start(at)
    wobble.start(at)
    tone.stop(at + duration)
    wobble.stop(at + duration)
  } else {
    const source = noise(ctx, duration)
    source.connect(filter(ctx, 'bandpass', 3200)).connect(envelope(ctx, at, 0.22 * level, 0.25, duration)).connect(out)
    source.start(at)
  }
}
