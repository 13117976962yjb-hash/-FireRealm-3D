/**
 * 每一种烟花自己的“长相”：配色、拖尾、星点大小、疏密、下坠和收尾方式。
 * 名字不同的烟花，看起来也必须不同。
 */
export type ShellTip = 'none' | 'flash' | 'twinkle' | 'strobe' | 'crackle'

export type ShellLook = {
  palette: string[]
  /** solid 单色；layers 按内外层分色；random 逐星混色；shot 组合烟花逐发换色。 */
  mode: 'solid' | 'layers' | 'random' | 'shot'
  /** 绽放中途变成的颜色。 */
  change?: string
  /** 内层花心的颜色：同时开出一小一大两层。 */
  core?: string
  /** 熄灭前细碎地闪一下。 */
  sparkle?: boolean
  /** 拖尾亮度与粗细，0 表示干净的星点。 */
  tail: number
  /** 拖尾长度倍率。 */
  tailLength: number
  size: number
  density: number
  gravity: number
  tip: ShellTip
  /** 收尾闪光或噼啪的颜色。 */
  tipColor: string
}

const base: ShellLook = { palette: ['#ffbd65'], mode: 'solid', tail: 1.6, tailLength: 1, size: 1, density: 1, gravity: 1, tip: 'none', tipColor: '#fff6e0' }
const look = (palette: string[], extra: Partial<ShellLook> = {}): ShellLook => ({ ...base, palette, ...extra })

export const SHELL_LOOKS: Record<string, ShellLook> = {
  // 牡丹类：干净的彩色星点，只带一小段光尾。
  peony: look(['#ff3b55'], { tail: 0.8, tailLength: 1.35, size: 1.6, core: '#fff0c8' }),
  'emerald-peony': look(['#2dff8a'], { tail: 0, size: 1.35, tip: 'flash', core: '#ff5fae' }),
  dahlia: look(['#ff3fd0'], { tail: 0.5, size: 2.5, density: 0.55 }),
  'double-peony': look(['#2f7dff', '#ff4438'], { mode: 'layers', tail: 0, size: 1.35 }),
  pistil: look(['#a45cff', '#ffe23a'], { mode: 'layers', tail: 0.3, size: 1.35 }),
  'color-core': look(['#ff3348', '#f4f8ff'], { mode: 'layers', change: '#3d8bff', tail: 0, size: 1.35 }),
  'rocket-peony': look(['#ff8a1f', '#f4f8ff'], { mode: 'random', tail: 0.6, size: 1.3, tip: 'flash' }),
  // 菊花类：长长的放射状光丝。
  chrysanthemum: look(['#ffa31a'], { tail: 2.4, tailLength: 2.1, size: 0.8, core: '#6fd8ff', sparkle: true }),
  'sapphire-chrysanthemum': look(['#2f6bff'], { tail: 2.2, tailLength: 1.6, size: 0.9, tip: 'flash', tipColor: '#dff0ff', core: '#ffae3c', sparkle: true }),
  // 环形
  ring: look(['#25e6ff'], { tail: 0, size: 1.7 }),
  'double-ring': look(['#ff5fae', '#7dff4f'], { mode: 'layers', tail: 0, size: 1.6 }),
  // 垂柳与锦冠
  willow: look(['#ffb13d'], { tail: 1.7, tailLength: 2.6, size: 0.6 }),
  'silver-willow': look(['#cfe0ff'], { tail: 1.6, tailLength: 2.4, size: 0.65, tip: 'twinkle' }),
  'rocket-willow': look(['#ffb13d'], { change: '#35ff7a', tail: 1.8, tailLength: 2.2, size: 0.8 }),
  horsetail: look(['#ff7a1f'], { tail: 2.4, tailLength: 3, size: 0.55, density: 0.7, gravity: 1.25 }),
  kamuro: look(['#ffd98a', '#fff3d6'], { mode: 'random', tail: 1.4, tailLength: 2.8, size: 0.75, tip: 'twinkle', sparkle: true }),
  'golden-brocade': look(['#ffc02e'], { tail: 2.6, tailLength: 2, size: 1.5, density: 0.7, tip: 'crackle', sparkle: true }),
  palm: look(['#ffa726'], { tail: 2.6, tailLength: 2.8, size: 2.2, tip: 'crackle' }),
  // 特殊星体
  crossette: look(['#ffd23f'], { tail: 1.8, size: 1.7 }),
  strobe: look(['#f6fbff', '#5dffb0'], { mode: 'random', tail: 0, size: 1.6, density: 0.6, tip: 'strobe' }),
  glitter: look(['#e8f1ff'], { tail: 0.9, size: 0.9, tip: 'twinkle' }),
  crackle: look(['#ff6a2b'], { tail: 0.7, size: 1.3, tip: 'crackle', tipColor: '#ffe9a0' }),
  'color-change': look(['#ff2f4a'], { change: '#22e8c8', tail: 0.3, size: 1.5 }),
  comet: look(['#ffe0a8'], { tail: 2.6, tailLength: 3, size: 2.6, density: 0.14 }),
  'multi-break': look(['#ff4d4d', '#48b6ff'], { mode: 'shot', tail: 0.6, size: 1.2 }),
  'falling-leaves': look(['#ff6a1a', '#ffc12e', '#d93a2b', '#8fd14a'], { mode: 'random', tail: 0, size: 1.9, density: 0.4, gravity: 0.5, tip: 'twinkle' }),
  bees: look(['#ffe52e', '#c06bff'], { mode: 'random', tail: 2.4, tailLength: 1.6, size: 3.2, density: 0.55, tip: 'twinkle' }),
  'darting-stars': look(['#4dffb4', '#f4f8ff'], { mode: 'random', tail: 2.6, tailLength: 2.4, size: 2.8, density: 0.45 }),
  'roman-candle': look(['#ff4055', '#3dff7a', '#3d8bff', '#ffd23f'], { mode: 'shot', tail: 1.8, size: 1.8, density: 0.3 }),
  'whistle-tourbillon': look(['#dfeaff'], { tail: 0.8, size: 0.9, tip: 'twinkle' }),
  // 组合烟花：逐发换色。
  'straight-barrage': look(['#ff3b55', '#2dff8a', '#3d8bff', '#ffd23f', '#d06bff'], { mode: 'shot', tail: 0, size: 1.4 }),
  'fan-cake': look(['#ffd9a0', '#ff6a2b'], { mode: 'shot', tail: 2.6, tailLength: 2.4, size: 2, density: 0.55 }),
  'v-cake': look(['#25e6ff', '#ff5fae'], { mode: 'shot', tail: 2, tailLength: 1.8, size: 1 }),
  'z-cake': look(['#e8f1ff', '#7dff4f', '#c06bff'], { mode: 'shot', tail: 0.4, size: 1.2, tip: 'strobe' }),
  'finale-barrage': look(['#ffc02e', '#ff3b3b', '#f4f8ff'], { mode: 'shot', tail: 2.4, tailLength: 2.2, size: 1.1 }),
  // 地面
  'ground-fountain': look(['#ff4d6d', '#ffd23f', '#3dff9a'], { mode: 'random', size: 1.3 }),
  'silver-fountain': look(['#e8f1ff'], { tail: 1.8, size: 0.8, tip: 'twinkle' }),
  'gold-fountain': look(['#ffb13d'], { tail: 2, size: 1.2 }),
  mine: look(['#ff3fd0', '#25e6ff', '#ffe23a'], { mode: 'random', tail: 2.2, size: 1.8 }),
}

export function getShellLook(presetId: string): ShellLook | undefined {
  return SHELL_LOOKS[presetId]
}

/** radius 是星点相对外层的半径；shot 是这种烟花第几次开花。 */
export function getStarColor(shell: ShellLook, radius: number, roll: number, shot: number): string {
  const { palette, mode } = shell
  if (mode === 'layers') return palette[radius < 0.8 ? Math.min(1, palette.length - 1) : 0]
  if (mode === 'random') return palette[Math.min(palette.length - 1, Math.floor(roll * palette.length))]
  if (mode === 'shot') return palette[shot % palette.length]
  return palette[0]
}
