export type FireworkMediaCategory =
  | '空中礼花弹' | '组合礼花弹' | '特殊星体' | '多段礼花' | '火箭类' | '罗马烛光'
  | '蛋糕烟花' | '喷花类' | '地面旋转类' | '瀑布与帘幕' | '水上烟花' | '声响效果类'

export type FireworkMediaStatus = 'planned' | 'candidate-review' | 'awaiting-license' | 'ready'
export type FireworkMediaOrigin = 'real-footage' | 'ai-generated'
export type FireworkQualityGate = {
  minWidth: 3840
  minHeight: 2160
  minFps: 30
  cleanFrames: boolean
  noWatermark: boolean
  typeSignatureVerified: boolean
  completeLaunchToDissipation: boolean
  audioMatched: boolean
}

export type FireworkMediaAsset = {
  id: string
  title: string
  category: FireworkMediaCategory
  effectTags: string[]
  status: FireworkMediaStatus
  footageType: 'real-footage' | 'real-alpha-element' | 'ai-generated-video' | 'ai-generated-alpha-element'
  origin: FireworkMediaOrigin
  qualityGate: FireworkQualityGate
  generationPrompt?: string
  referenceType?: string
  motionSignature?: string[]
  resolution?: string
  durationSeconds?: number
  fps?: number
  sourceUrl: string
  creator: string
  licenseLabel: string
  notes: string
  launchSegmentVerified: boolean
  burstSegmentVerified: boolean
  dissipationSegmentVerified: boolean
  synchronizedAudio: boolean
}

/** A working taxonomy, not a claim that every regional product variant is represented. */
export const FIREWORK_MEDIA_CATEGORIES: Array<{ id: FireworkMediaCategory; name: string; examples: string[] }> = [
  { id: '空中礼花弹', name: '空中礼花弹', examples: ['Peony 牡丹', 'Chrysanthemum 菊花', 'Dahlia 大丽花', 'Willow 柳', 'Brocade 锦冠', 'Kamuro 冠菊', 'Palm 棕榈', 'Ring 环形', 'Horsetail 马尾', 'Coconut 椰子', 'Spider 蜘蛛', 'Pistil 花蕊', 'Ghost 幽灵', 'Crossette 十字分裂', 'Tourbillion 旋转彗星'] },
  { id: '组合礼花弹', name: '组合礼花弹', examples: ['Color pearl 彩珠', 'Color changing 变色', 'Rings 环环相扣', 'Fish 鱼形', 'Saturn 土星', 'Strobe 闪烁', 'Glitter 闪光', 'Crackling 爆裂', 'Whistle 哨音'] },
  { id: '特殊星体', name: '特殊星体效果', examples: ['Strobe 闪烁星', 'Glitter 闪光星', 'Crackle 爆裂星', 'Serpents 蛇形星', 'Bees 蜂群', 'Darting stars 飞游星', 'Falling leaves 落叶'] },
  { id: '多段礼花', name: '多段／多破礼花', examples: ['Two-break 双段', 'Three-break 三段', 'Finale multi-break 终章多段', 'Color-changing multi-break 变色多段'] },
  { id: '火箭类', name: '火箭类', examples: ['Bottle rocket 瓶火箭', 'Sky rocket 高升火箭', 'Whistling rocket 哨音火箭', 'Multi-effect rocket 多效果火箭'] },
  { id: '罗马烛光', name: '罗马烛光', examples: ['Comet candle 彗星烛', 'Star candle 星体烛', 'Color candle 彩色烛', 'Whistling candle 哨音烛'] },
  { id: '蛋糕烟花', name: '组合连发／蛋糕烟花', examples: ['Single-row 单排', 'Fan 扇形', 'Z-shape Z形', 'W-shape W形', 'Compound cake 组合蛋糕', 'Finale cake 终章连发'] },
  { id: '喷花类', name: '喷花类', examples: ['Cone fountain 锥形喷泉', 'Gerb 喷花', 'Waterfall fountain 瀑布喷花', 'Color fountain 彩色喷泉', 'Crackling fountain 爆裂喷泉'] },
  { id: '地面旋转类', name: '地面旋转类', examples: ['Ground spinner 地面旋转', 'Catherine wheel 旋转轮', 'Jumping jack 跳跃类', 'Ground bloom 地面开花'] },
  { id: '瀑布与帘幕', name: '瀑布与帘幕', examples: ['Waterfall 瀑布', 'Silver rain 银雨', 'Golden rain 金雨', 'Niagara 尼亚加拉帘幕'] },
  { id: '水上烟花', name: '水上烟花', examples: ['Water mine 水上水雷', 'Floating peony 水上牡丹', 'Water reflection show 水面倒影演出'] },
  { id: '声响效果类', name: '声响与报告效果', examples: ['Salute 礼炮', 'Banger 爆响', 'Whistle 哨音', 'Crackling report 爆裂报告'] },
]

/**
 * Candidate links are discovery leads only. They are NOT approved app assets:
 * each clip still needs shot-by-shot type identification, rights review,
 * download verification, original audio review and a complete timeline.
 */
export const FIREWORK_MEDIA_ASSETS: FireworkMediaAsset[] = [
  {
    id: 'pexels-4133187',
    title: '夜空烟花实拍（4K候选）',
    category: '空中礼花弹',
    effectTags: ['多种空中绽放', '夜景'],
    status: 'candidate-review',
    footageType: 'real-footage',
    origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160',
    durationSeconds: 35,
    fps: 25,
    sourceUrl: 'https://www.pexels.com/video/fireworks-4133187/',
    creator: 'Richard Ellis',
    licenseLabel: 'Pexels Free License（需核对具体使用方式）',
    notes: '真实拍摄的综合烟花片段；不能据此断言每个镜头属于某一具体礼花弹品种。',
    launchSegmentVerified: false,
    burstSegmentVerified: false,
    dissipationSegmentVerified: false,
    synchronizedAudio: false,
  },
  {
    id: 'pexels-2618032',
    title: '城市夜空烟花实拍（4K候选）',
    category: '空中礼花弹',
    effectTags: ['城市背景', '连续绽放'],
    status: 'candidate-review',
    footageType: 'real-footage',
    origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160',
    durationSeconds: 27,
    fps: 23.98,
    sourceUrl: 'https://www.pexels.com/video/fireworks-display-2618032/',
    creator: '194（Pexels创作者署名）',
    licenseLabel: 'Pexels Free License（需核对具体使用方式）',
    notes: '综合实拍镜头，需逐镜分类；未验证是否包含完整单发升空至消散过程。',
    launchSegmentVerified: false,
    burstSegmentVerified: false,
    dissipationSegmentVerified: false,
    synchronizedAudio: false,
  },
  {
    id: 'pexels-8623921',
    title: '夜间烟花实拍（4K高帧率候选）',
    category: '空中礼花弹',
    effectTags: ['夜景', '高帧率'],
    status: 'candidate-review',
    footageType: 'real-footage',
    origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160',
    durationSeconds: 21,
    fps: 59.94,
    sourceUrl: 'https://www.pexels.com/video/fireworks-display-8623921/',
    creator: 'Stephen Pierce',
    licenseLabel: 'Pexels Free License（需核对具体使用方式）',
    notes: '4K 59.94fps候选；仍需确认单发镜头、可分离背景及音轨。',
    launchSegmentVerified: false,
    burstSegmentVerified: false,
    dissipationSegmentVerified: false,
    synchronizedAudio: false,
  },
  {
    id: 'pexels-5620687',
    title: '夜空烟花实拍（4K 60fps候选）',
    category: '空中礼花弹',
    effectTags: ['城市夜景', '高帧率', '连续绽放'],
    status: 'candidate-review',
    footageType: 'real-footage',
    origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160',
    durationSeconds: 57,
    fps: 60,
    sourceUrl: 'https://www.pexels.com/video/fireworks-display-in-the-sky-at-night-5620687/',
    creator: 'Andrew Seto',
    licenseLabel: 'Pexels Free License（需核对具体使用方式）',
    notes: '长时段实拍候选；需剪出可独立播放的单发效果，不能直接当作某一烟花类型素材。',
    launchSegmentVerified: false,
    burstSegmentVerified: false,
    dissipationSegmentVerified: false,
    synchronizedAudio: false,
  },
  {
    id: 'vjshi-27649268', title: '4K烟花实拍（光厂候选，25fps）', category: '空中礼花弹', effectTags: ['光厂候选'], status: 'candidate-review', footageType: 'real-footage', origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160', fps: 25, sourceUrl: 'https://www.vjshi.com/watch/27649268.html', creator: '光厂创作者ID 92244', licenseLabel: '页面列有企业/企业PLUS应用内置用途；须核对授权书及开源分发边界',
    notes: '4K、25p、35Mbps、约951.9MB，页面标注非AI；25fps低于项目30fps门槛，且需核验原片与授权书。', launchSegmentVerified: false, burstSegmentVerified: false, dissipationSegmentVerified: false, synchronizedAudio: false,
  },
  {
    id: 'vjshi-35009178', title: '4K 50p烟花燃放实拍（现场声候选）', category: '空中礼花弹', effectTags: ['光厂候选'], status: 'candidate-review', footageType: 'real-footage', origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160', fps: 50, sourceUrl: 'https://www.vjshi.com/watch/35009178.html', creator: '骑扫把的辉', licenseLabel: '页面列有企业/企业PLUS应用内置用途；须核对授权书及开源分发边界',
    notes: '4K 50p、118Mbps、约2GB，页面标注非AI并称现场实拍声音；未下载、未核对镜头及授权。', launchSegmentVerified: false, burstSegmentVerified: false, dissipationSegmentVerified: false, synchronizedAudio: false,
  },
  {
    id: 'vjshi-31946131', title: '4K 50p烟火与无人机表演（候选）', category: '空中礼花弹', effectTags: ['光厂候选'], status: 'candidate-review', footageType: 'real-footage', origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160', fps: 50, sourceUrl: 'https://www.vjshi.com/watch/31946131.html', creator: '星辰电影', licenseLabel: '页面列有企业/企业PLUS应用内置用途；须核对授权书及开源分发边界',
    notes: '4K 50p、101Mbps、约1.1GB，页面标注非AI；包含无人机表演，不能直接作为单一烟花品种。', launchSegmentVerified: false, burstSegmentVerified: false, dissipationSegmentVerified: false, synchronizedAudio: false,
  },
  {
    id: 'vjshi-40354553', title: '4K烟花组合视频包（10段候选）', category: '空中礼花弹', effectTags: ['光厂候选'], status: 'candidate-review', footageType: 'real-footage', origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160', fps: 30, sourceUrl: 'https://www.vjshi.com/watch/40354553.html', creator: '千里 / 滨城区千里文化传媒服务工作室', licenseLabel: '页面列有企业/企业PLUS应用内置用途；须核对授权书及开源分发边界',
    notes: '页面标注4K 30p、非AI，MP4共10个文件；须逐段识别，未确认每段内容及授权。', launchSegmentVerified: false, burstSegmentVerified: false, dissipationSegmentVerified: false, synchronizedAudio: false,
  },
  {
    id: 'vjshi-46559629', title: '4K 30p金色烟花透明通道叠加（候选）', category: '空中礼花弹', effectTags: ['光厂候选'], status: 'candidate-review', footageType: 'real-alpha-element', origin: 'real-footage',
    qualityGate: { minWidth: 3840, minHeight: 2160, minFps: 30, cleanFrames: false, noWatermark: false, typeSignatureVerified: false, completeLaunchToDissipation: false, audioMatched: false },
    resolution: '3840×2160', fps: 30, sourceUrl: 'https://www.vjshi.com/watch/46559629.html', creator: '页面待核实', licenseLabel: '页面列有企业/企业PLUS应用内置用途；须核对授权书及开源分发边界',
    notes: '页面标注4K 30p、非AI及透明通道；属于叠加特效候选，不是完整升空至消散实拍。', launchSegmentVerified: false, burstSegmentVerified: false, dissipationSegmentVerified: false, synchronizedAudio: false,
  },
]

/** AI-video briefs are production specifications, not finished assets. */
export const AI_FIREWORK_PRODUCTION_BRIEFS: Array<{
  id: string
  title: string
  category: FireworkMediaCategory
  referenceType: string
  motionSignature: string[]
  generationPrompt: string
}> = [
  { id: 'ai-peony', title: 'AI生成：牡丹弹', category: '空中礼花弹', referenceType: 'Peony / spherical break', motionSignature: ['single spherical break', 'uniform radial stars', 'short-to-medium trails', 'balanced density', 'natural smoke drift'], generationPrompt: 'Photorealistic 4K 60fps single peony shell, one clean lift trail rising from below frame, a brief realistic pause, then a perfectly spherical uniform radial break of many bright stars, physically plausible gravity and burn-out, natural smoke illuminated by the burst, no extra fireworks, no text, no watermark, locked night-sky camera.' },
  { id: 'ai-chrysanthemum', title: 'AI生成：菊花弹', category: '空中礼花弹', referenceType: 'Chrysanthemum / long-trail spherical break', motionSignature: ['dense spherical star field', 'longer luminous trails', 'visible falling arc', 'slow natural fade'], generationPrompt: 'Photorealistic 4K 60fps chrysanthemum shell, single launch and ascent followed by a dense spherical break, hundreds of fine stars with longer persistent luminous tails, gravity-driven downward curvature, layered smoke and gradual fading, no peony-like short dots, no extra bursts, no watermark.' },
  { id: 'ai-willow', title: 'AI生成：柳弹', category: '空中礼花弹', referenceType: 'Willow / long hanging trails', motionSignature: ['large golden drooping branches', 'long persistent tails', 'slow cascading fall', 'deep layered fade'], generationPrompt: 'Photorealistic 4K 60fps golden willow firework shell, one ascent then broad symmetrical break, thick graceful golden branches with very long persistent willow-like trails, clearly drooping under gravity and cascading slowly down, rich natural smoke, long burn and gradual extinction, not a spherical short-lived peony.' },
  { id: 'ai-kamuro', title: 'AI生成：冠菊', category: '空中礼花弹', referenceType: 'Kamuro / dense golden hanging canopy', motionSignature: ['dense gold glitter canopy', 'heavy long hanging tails', 'slow descent', 'warm sparkling fade'], generationPrompt: 'Photorealistic 4K 60fps Japanese kamuro-style golden shell, dense glittering gold canopy with exceptionally long heavy hanging tails, slow graceful descent, fine warm sparks and realistic smoke illuminated gold, distinct from willow and chrysanthemum, single complete launch-to-fade sequence.' },
  { id: 'ai-palm', title: 'AI生成：棕榈弹', category: '空中礼花弹', referenceType: 'Palm / thick branching arms', motionSignature: ['few thick main arms', 'clear palm crown silhouette', 'subtle secondary stars', 'shorter branch fall'], generationPrompt: 'Photorealistic 4K 60fps palm shell, one launch and one break, a limited number of thick bright comet arms radiating outward like a palm tree crown, distinct bold branches rather than hundreds of fine dots, subtle secondary glitter, realistic smoke and gravity, no generic spherical star cloud.' },
  { id: 'ai-ring', title: 'AI生成：环形弹', category: '空中礼花弹', referenceType: 'Ring shell / geometric circular break', motionSignature: ['single clean circular ring', 'evenly spaced stars', 'stable geometry', 'controlled fading'], generationPrompt: 'Photorealistic 4K 60fps ring shell, one launch and a precise circular arrangement of evenly spaced stars in the sky, clearly readable ring geometry with natural luminous trails and smoke, no random spherical scatter, no additional bursts, complete gradual fade.' },
  { id: 'ai-crossette', title: 'AI生成：十字分裂弹', category: '空中礼花弹', referenceType: 'Crossette / secondary split stars', motionSignature: ['initial star break', 'delayed secondary splits', 'cross-shaped branching', 'multiple short tails'], generationPrompt: 'Photorealistic 4K 60fps crossette shell, single launch, initial stars spread outward then each visibly splits into smaller stars in cross-like secondary branches after a short delay, layered timing, crisp trails, realistic smoke and gravity, not a simple single-stage sphere.' },
  { id: 'ai-multi-break', title: 'AI生成：多段礼花弹', category: '多段礼花', referenceType: 'Multi-break / sequential shells', motionSignature: ['distinct sequential breaks', 'visible timing gaps', 'different break sizes', 'layered smoke'], generationPrompt: 'Photorealistic 4K 60fps multi-break aerial shell, one launch followed by clearly separated sequential breaks at increasing heights, each burst has a distinct timing interval and scale, realistic trails, layered smoke, no simultaneous generic explosion, complete sequence and fade.' },
]

export function getFireworkMediaAsset(id: string): FireworkMediaAsset | undefined {
  return FIREWORK_MEDIA_ASSETS.find(asset => asset.id === id)
}

export function getFireworkMediaStatusCounts() {
  return FIREWORK_MEDIA_ASSETS.reduce<Record<FireworkMediaStatus, number>>((counts, asset) => {
    counts[asset.status]++
    return counts
  }, { planned: 0, 'candidate-review': 0, 'awaiting-license': 0, ready: 0 })
}
