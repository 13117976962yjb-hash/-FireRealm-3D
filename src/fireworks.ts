export type FireworkPattern =
  | 'peony'
  | 'chrysanthemum'
  | 'kamuro'
  | 'falling-leaves'
  | 'bees'
  | 'darting-stars'
  | 'ring'
  | 'double-ring'
  | 'double'
  | 'pistil'
  | 'glitter'
  | 'willow'
  | 'brocade'
  | 'rainbow-cloud'
  | 'palm'
  | 'crossette'
  | 'strobe'
  | 'crackle'
  | 'color-change'
  | 'horsetail'
  | 'comet'
  | 'multi-break'
  | 'fountain'
  | 'heart'
  | 'star'
  | 'smiley'
  | 'salute'
  | 'plume'

export type FireworkCategory = '空中礼花弹' | '特殊星体效果' | '多段绽放' | '升空发射' | '地面喷花' | '组合烟花'

import type { GroundEffectKind } from './ground-effects'

export type CakeFormation = 'straight' | 'fan' | 'v' | 'z' | 'finale'

export type CakeShot = { delay: number; offsetX: number; velocityX: number }

/** 组合烟花的发射时序与角度。齐射数量控制在同时升空上限之内。 */
export function getCakeShots(formation: CakeFormation): CakeShot[] {
  return Array.from({ length: 10 }, (_, i) => {
    const spread = i / 9 - 0.5
    if (formation === 'straight') return { delay: i * 0.22, offsetX: spread * 24, velocityX: 0 }
    if (formation === 'fan') return { delay: i * 0.16, offsetX: 0, velocityX: spread * 12 }
    if (formation === 'v') {
      const pair = Math.floor(i / 2)
      return { delay: pair * 0.34, offsetX: 0, velocityX: (i % 2 === 0 ? -1 : 1) * (1.2 + pair * 1.2) }
    }
    if (formation === 'z') {
      const leftToRight = i < 5
      return { delay: i * 0.24, offsetX: 0, velocityX: (leftToRight ? i - 2 : 7 - i) * 2.6 }
    }
    return { delay: Math.floor(i / 5) * 0.55, offsetX: spread * 8, velocityX: spread * 10 }
  })
}

export type FireworkPreset = {
  id: string
  name: string
  englishName: string
  category: FireworkCategory
  pattern: FireworkPattern
  speedScale: number
  lifeScale: number
  trailScale: number
  split: boolean
  launchMode?: 'shell' | 'rocket' | 'roman-candle' | 'fountain' | 'cake' | 'mine' | 'ground'
  groundEffect?: GroundEffectKind
  formation?: CakeFormation
  /** 升空时螺旋旋转并发出哨音。 */
  spiral?: boolean
  /** 固定颜色；未设置时使用界面上选择的颜色。 */
  color?: string
  description: string
}

export const FIREWORK_PRESETS: FireworkPreset[] = [
  { id: 'peony', name: '牡丹', englishName: 'Peony', category: '空中礼花弹', pattern: 'peony', speedScale: 1, lifeScale: 1, trailScale: 2, split: true, description: '均匀球形星点向外扩散，形成饱满花球。' },
  { id: 'chrysanthemum', name: '菊花', englishName: 'Chrysanthemum', category: '空中礼花弹', pattern: 'chrysanthemum', speedScale: 0.96, lifeScale: 1.35, trailScale: 1.9, split: false, description: '密集放射星体带着连续金色光尾，形成层次分明的菊瓣。' },
  { id: 'ring', name: '环形', englishName: 'Ring', category: '空中礼花弹', pattern: 'ring', speedScale: 1, lifeScale: 1, trailScale: 2, split: false, description: '粒子集中在近似同一平面，形成清晰圆环。' },
  { id: 'double-ring', name: '双环', englishName: 'Double Ring', category: '空中礼花弹', pattern: 'double-ring', speedScale: 1, lifeScale: 1.05, trailScale: 2, split: false, description: '内外两圈同心星环同步展开，轮廓分明。' },
  { id: 'double-peony', name: '双层牡丹', englishName: 'Double Peony', category: '空中礼花弹', pattern: 'double', speedScale: 1, lifeScale: 1.1, trailScale: 2, split: false, description: '内外两层不同半径的球形花层。' },
  { id: 'pistil', name: '星点核心', englishName: 'Pistil', category: '空中礼花弹', pattern: 'pistil', speedScale: 1, lifeScale: 1.12, trailScale: 2, split: false, description: '明亮紧凑的球形花芯包裹在饱满外层花球之中。' },
  { id: 'willow', name: '金柳垂枝', englishName: 'Willow', category: '空中礼花弹', pattern: 'willow', speedScale: 0.78, lifeScale: 1.9, trailScale: 2.4, split: false, description: '长寿命金色火星缓慢下垂，形成柳枝轮廓。' },
  { id: 'silver-willow', name: '银柳', englishName: 'Silver Willow', category: '空中礼花弹', pattern: 'willow', speedScale: 0.82, lifeScale: 1.75, trailScale: 2.2, split: false, description: '银白色长尾火星形成低垂的细线。' },
  { id: 'palm', name: '棕榈', englishName: 'Palm', category: '空中礼花弹', pattern: 'palm', speedScale: 0.88, lifeScale: 1.45, trailScale: 1.8, split: false, launchMode: 'rocket', description: '少量粗壮主枝向外伸展，末端带有明亮星点。' },
  { id: 'crossette', name: '十字分裂', englishName: 'Crossette', category: '特殊星体效果', pattern: 'crossette', speedScale: 0.95, lifeScale: 1.15, trailScale: 1.1, split: true, description: '主星向外扩散后触发一次十字状次级星团；次级星团不再递归分裂。' },
  { id: 'strobe', name: '闪烁星', englishName: 'Strobe', category: '特殊星体效果', pattern: 'strobe', speedScale: 0.9, lifeScale: 1.35, trailScale: 0.8, split: false, description: '亮度随时间快速脉冲变化，形成闪烁星点。' },
  { id: 'glitter', name: '白闪', englishName: 'Glitter', category: '特殊星体效果', pattern: 'glitter', speedScale: 0.92, lifeScale: 1.35, trailScale: 1.25, split: false, description: '银白色细密星点持续高频闪耀，如细碎星尘。' },
  { id: 'crackle', name: '噼啪爆裂', englishName: 'Crackle', category: '特殊星体效果', pattern: 'crackle', speedScale: 1.05, lifeScale: 0.9, trailScale: 0.7, split: true, description: '主星运动中产生短促、细碎的次级火星。' },
  { id: 'color-change', name: '变色花', englishName: 'Color Change', category: '特殊星体效果', pattern: 'color-change', speedScale: 0.95, lifeScale: 1.25, trailScale: 2, split: false, description: '绽放后颜色由暖色逐渐过渡到冷色。' },
  { id: 'horsetail', name: '马尾', englishName: 'Horsetail', category: '空中礼花弹', pattern: 'horsetail', speedScale: 0.72, lifeScale: 1.8, trailScale: 2.5, split: false, description: '粒子集中向下形成柔和弧垂的尾束。' },
  { id: 'comet', name: '彗星尾', englishName: 'Comet', category: '特殊星体效果', pattern: 'comet', speedScale: 1.15, lifeScale: 1.1, trailScale: 2.1, split: false, description: '明亮星体带有明显连续尾迹。' },
  { id: 'multi-break', name: '多段开花', englishName: 'Multi-break', category: '多段绽放', pattern: 'multi-break', speedScale: 0.92, lifeScale: 1.25, trailScale: 1.1, split: true, description: '主层绽放后出现延迟的次级星团。' },
  { id: 'golden-brocade', name: '金色锦冠', englishName: 'Brocade Crown', category: '空中礼花弹', pattern: 'brocade', speedScale: 0.72, lifeScale: 2.2, trailScale: 2.6, split: false, description: '金色长尾星缓慢舒展并向下垂落。' },
  { id: 'rainbow-cloud', name: '七彩祥云', englishName: 'Rainbow Cloud', category: '空中礼花弹', pattern: 'rainbow-cloud', speedScale: 0.78, lifeScale: 1.65, trailScale: 2.15, split: false, description: '多色分层星体以轻微旋卷的云冠结构扩散，形成连续交叠的彩色彗尾云层。' },
  { id: 'color-smoke', name: '彩云烟花', englishName: 'Color Smoke', category: '组合烟花', pattern: 'plume', speedScale: 1, lifeScale: 1, trailScale: 1, split: false, description: '成片的彩色烟束在夜空铺开，像飞舞的羽毛。' },
  { id: 'dahlia', name: '大丽花', englishName: 'Dahlia', category: '空中礼花弹', pattern: 'peony', speedScale: 1.12, lifeScale: 0.9, trailScale: 2, split: false, description: '较大半径、较短尾迹的饱满球状绽放。' },
  { id: 'rocket-peony', name: '升空牡丹火箭', englishName: 'Rocket Peony', category: '升空发射', pattern: 'peony', speedScale: 1, lifeScale: 1, trailScale: 2, split: true, launchMode: 'rocket', description: '从地面拖着尾焰升空，在高点绽放成牡丹花球。' },
  { id: 'rocket-willow', name: '升空金柳', englishName: 'Rocket Willow', category: '升空发射', pattern: 'willow', speedScale: 0.82, lifeScale: 1.9, trailScale: 2.4, split: false, launchMode: 'rocket', description: '火箭升空后绽放，金色长尾缓慢垂落。' },
  { id: 'roman-candle', name: '罗马烛光', englishName: 'Roman Candle', category: '升空发射', pattern: 'comet', speedScale: 1.05, lifeScale: 1.1, trailScale: 1.8, split: false, launchMode: 'roman-candle', description: '从地面连续发射多颗带尾迹的星体，并在空中逐颗开花。' },
  { id: 'kamuro', name: '冠菊', englishName: 'Kamuro', category: '空中礼花弹', pattern: 'kamuro', speedScale: 0.72, lifeScale: 2.35, trailScale: 2.6, split: false, description: '金色长燃星缓慢向外舒展，再受重力牵引形成厚实下垂的金色帘幕。' },
  { id: 'falling-leaves', name: '落叶', englishName: 'Falling Leaves', category: '特殊星体效果', pattern: 'falling-leaves', speedScale: 0.58, lifeScale: 2.0, trailScale: 1.45, split: false, description: '星体缓慢翻滚、漂移并逐片飘落，像发光的秋叶。' },
  { id: 'bees', name: '蜂群', englishName: 'Bees', category: '特殊星体效果', pattern: 'bees', speedScale: 1.28, lifeScale: 0.72, trailScale: 0.65, split: false, description: '明亮小星快速窜动，轨迹短促且方向不规则，形成蜂群般的活跃效果。' },
  { id: 'darting-stars', name: '飞游星', englishName: 'Darting Stars', category: '特殊星体效果', pattern: 'darting-stars', speedScale: 1.42, lifeScale: 0.68, trailScale: 0.55, split: false, description: '高速星体向不同方向飞窜，短尾、急促、明暗有变化。' },
  { id: 'ground-fountain', name: '地面喷泉', englishName: 'Ground Fountain', category: '地面喷花', pattern: 'fountain', speedScale: 1.3, lifeScale: 0.72, trailScale: 1.8, split: false, launchMode: 'fountain', description: '从地面持续向上喷射扇形火星，不进行空中球形爆炸。' },
  { id: 'color-core', name: '多色芯', englishName: 'Color Core', category: '空中礼花弹', pattern: 'pistil', speedScale: 1, lifeScale: 1.12, trailScale: 2, split: false, color: '#ff5a6e', description: '红色外层花球包裹明亮花芯。' },
  { id: 'emerald-peony', name: '翠绿牡丹', englishName: 'Emerald Peony', category: '空中礼花弹', pattern: 'peony', speedScale: 1, lifeScale: 1.05, trailScale: 2, split: false, color: '#4dff9a', description: '翠绿色球形星点饱满绽放。' },
  { id: 'sapphire-chrysanthemum', name: '蓝宝石菊', englishName: 'Sapphire Chrysanthemum', category: '空中礼花弹', pattern: 'chrysanthemum', speedScale: 0.96, lifeScale: 1.3, trailScale: 1.8, split: false, color: '#4f8dff', description: '蓝色长尾星体呈放射状展开。' },
  { id: 'straight-barrage', name: '单排齐射', englishName: 'Straight Barrage', category: '组合烟花', pattern: 'peony', speedScale: 0.5, lifeScale: 0.85, trailScale: 1, split: false, launchMode: 'cake', formation: 'straight', description: '从左到右依次升空开花。' },
  { id: 'fan-cake', name: '扇形齐射', englishName: 'Fan Cake', category: '组合烟花', pattern: 'comet', speedScale: 0.52, lifeScale: 0.9, trailScale: 1.6, split: false, launchMode: 'cake', formation: 'fan', description: '同一发射点按扇形角度连续打出彗星花。' },
  { id: 'v-cake', name: 'V 形齐射', englishName: 'V Fan', category: '组合烟花', pattern: 'chrysanthemum', speedScale: 0.5, lifeScale: 0.8, trailScale: 1.5, split: false, launchMode: 'cake', formation: 'v', description: '成对向两侧发射，逐步张开成 V 形。' },
  { id: 'z-cake', name: 'Z 形齐射', englishName: 'Z Cake', category: '组合烟花', pattern: 'glitter', speedScale: 0.5, lifeScale: 0.8, trailScale: 1, split: false, launchMode: 'cake', formation: 'z', description: '发射角度先向右扫、再向左扫。' },
  { id: 'finale-barrage', name: '尾声齐放', englishName: 'Finale Barrage', category: '组合烟花', pattern: 'brocade', speedScale: 0.48, lifeScale: 1.4, trailScale: 2.2, split: false, launchMode: 'cake', formation: 'finale', color: '#ffc45c', description: '两排金色锦冠密集齐放。' },
  { id: 'silver-fountain', name: '银色喷泉', englishName: 'Silver Fountain', category: '地面喷花', pattern: 'fountain', speedScale: 1.45, lifeScale: 0.75, trailScale: 1.8, split: false, launchMode: 'fountain', color: '#e8f1ff', description: '银白色火花从地面持续喷射。' },
  { id: 'gold-fountain', name: '金色喷泉', englishName: 'Gold Fountain', category: '地面喷花', pattern: 'fountain', speedScale: 1.2, lifeScale: 0.9, trailScale: 2, split: false, launchMode: 'fountain', color: '#ffb84a', description: '较低而浓密的金色喷花。' },
  { id: 'mine', name: '地礼花', englishName: 'Mine', category: '升空发射', pattern: 'fountain', speedScale: 1.5, lifeScale: 0.8, trailScale: 2, split: false, launchMode: 'mine', description: '地面瞬间向上喷出一束扇形星体。' },
  { id: 'waterfall', name: '银瀑', englishName: 'Waterfall', category: '地面喷花', pattern: 'fountain', speedScale: 1, lifeScale: 0.95, trailScale: 2.4, split: false, launchMode: 'ground', groundEffect: 'waterfall', color: '#e8eeff', description: '高处横幅持续垂落的银色火花瀑布。' },
  { id: 'ground-spinner', name: '地面旋转花', englishName: 'Ground Spinner', category: '地面喷花', pattern: 'fountain', speedScale: 1, lifeScale: 0.4, trailScale: 1.6, split: false, launchMode: 'ground', groundEffect: 'spinner', color: '#ffb24d', description: '贴地旋转并甩出螺旋火花。' },
  { id: 'wheel', name: '车轮花', englishName: 'Catherine Wheel', category: '地面喷花', pattern: 'fountain', speedScale: 1, lifeScale: 0.45, trailScale: 1.6, split: false, launchMode: 'ground', groundEffect: 'wheel', color: '#ffc766', description: '架起的转轮沿切线甩出火环。' },
  { id: 'sparkler', name: '仙女棒', englishName: 'Sparkler', category: '地面喷花', pattern: 'fountain', speedScale: 1, lifeScale: 0.18, trailScale: 1.6, split: false, launchMode: 'ground', groundEffect: 'sparkler', color: '#ffe2a8', description: '细碎火花向四周短促迸发。' },
  { id: 'heart', name: '心形', englishName: 'Heart', category: '特殊星体效果', pattern: 'heart', speedScale: 0.9, lifeScale: 1, trailScale: 0.8, split: false, color: '#ff4d6d', description: '星体排成爱心图案绽放。' },
  { id: 'star-shell', name: '五角星', englishName: 'Star', category: '特殊星体效果', pattern: 'star', speedScale: 0.9, lifeScale: 1, trailScale: 0.8, split: false, description: '星体排成五角星轮廓。' },
  { id: 'smiley', name: '笑脸', englishName: 'Smiley', category: '特殊星体效果', pattern: 'smiley', speedScale: 0.9, lifeScale: 1, trailScale: 0.6, split: false, color: '#ffe066', description: '圆脸、双眼和微笑组成的图案弹。' },
  { id: 'salute', name: '雷鸣弹', englishName: 'Salute', category: '特殊星体效果', pattern: 'salute', speedScale: 1, lifeScale: 1, trailScale: 0.8, split: false, color: '#ffffff', description: '强烈白光伴随一声震响，几乎不散花。' },
  { id: 'whistle-tourbillon', name: '笛音旋转', englishName: 'Whistling Tourbillon', category: '升空发射', pattern: 'glitter', speedScale: 1, lifeScale: 1, trailScale: 1.5, split: false, launchMode: 'rocket', spiral: true, color: '#e8f1ff', description: '带着哨音螺旋升空，在高点散出银色闪星。' },
]

const presetIds = new Set(FIREWORK_PRESETS.map(preset => preset.id))
if (presetIds.size !== FIREWORK_PRESETS.length) {
  throw new Error('烟花预设 ID 必须唯一')
}

export function getFireworkPreset(id: string): FireworkPreset {
  return FIREWORK_PRESETS.find(preset => preset.id === id) ?? FIREWORK_PRESETS[0]
}
