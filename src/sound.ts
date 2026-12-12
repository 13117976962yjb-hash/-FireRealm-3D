export type SoundPattern =
  | 'peony' | 'ring' | 'double' | 'willow' | 'palm' | 'crossette'
  | 'strobe' | 'crackle' | 'color-change' | 'horsetail' | 'comet'
  | 'multi-break' | 'fountain'

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext }

class FireworkAudio {
  private context: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private enabled = true

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
  }

  isEnabled(): boolean {
    return this.enabled
  }

  /** Must be called from a user gesture; browsers otherwise block audio playback. */
  unlock(): void {
    if (!this.enabled || typeof window === 'undefined') return
    const AudioContextCtor = window.AudioContext || (window as AudioWindow).webkitAudioContext
    if (!AudioContextCtor) return
    if (!this.context) this.context = new AudioContextCtor()
    if (this.context.state === 'suspended') void this.context.resume()
  }

  launch(): void {
    const context = this.ready()
    if (!context) return
    const now = context.currentTime
    const source = context.createBufferSource()
    source.buffer = this.getNoise(context)
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1500, now)
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.48)
    filter.Q.value = 0.7
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.035)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52)
    source.connect(filter).connect(gain).connect(context.destination)
    source.start(now)
    source.stop(now + 0.54)
  }

  burst(pattern: SoundPattern): void {
    const context = this.ready()
    if (!context) return
    const now = context.currentTime
    const isCrackle = pattern === 'crackle' || pattern === 'fountain'
    const duration = pattern === 'willow' || pattern === 'horsetail' ? 1.15 : 0.72

    // Low-frequency pressure transient.
    const boom = context.createOscillator()
    const boomGain = context.createGain()
    boom.type = 'sine'
    boom.frequency.setValueAtTime(105, now)
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.34)
    boomGain.gain.setValueAtTime(0.0001, now)
    boomGain.gain.exponentialRampToValueAtTime(0.2, now + 0.012)
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
    boom.connect(boomGain).connect(context.destination)
    boom.start(now)
    boom.stop(now + 0.44)

    // A short broadband report with a softer, longer high-frequency tail.
    const noise = context.createBufferSource()
    noise.buffer = this.getNoise(context)
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(5200, now)
    filter.frequency.exponentialRampToValueAtTime(850, now + duration)
    const noiseGain = context.createGain()
    noiseGain.gain.setValueAtTime(0.0001, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.19, now + 0.008)
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    noise.connect(filter).connect(noiseGain).connect(context.destination)
    noise.start(now)
    noise.stop(now + duration + 0.02)

    if (isCrackle) {
      for (let i = 0; i < 7; i++) {
        const at = now + 0.12 + Math.random() * 0.48
        const pop = context.createOscillator()
        const popGain = context.createGain()
        pop.type = 'triangle'
        pop.frequency.setValueAtTime(900 + Math.random() * 1700, at)
        popGain.gain.setValueAtTime(0.0001, at)
        popGain.gain.exponentialRampToValueAtTime(0.035, at + 0.003)
        popGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.035)
        pop.connect(popGain).connect(context.destination)
        pop.start(at)
        pop.stop(at + 0.04)
      }
    }
  }

  private ready(): AudioContext | null {
    if (!this.enabled || !this.context || this.context.state !== 'running') return null
    return this.context
  }

  private getNoise(context: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer
    const length = Math.floor(context.sampleRate * 1.5)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const channel = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) channel[i] = (Math.random() * 2 - 1) * (0.7 + Math.random() * 0.3)
    this.noiseBuffer = buffer
    return buffer
  }
}

export const fireworkAudio = new FireworkAudio()
