import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js'
import { getBurstFlashVisual } from './burst-flash'
import { CINEMA_SHADER, createNoiseTexture } from './cinema-pass'
import { createSkylineTexture } from './skyline'
import { pinPrograms } from './program-cache'
import { deleteUserBackground, loadUserBackground, measureSkyBrightness, preparePhoto, saveUserBackground, suggestDimming, type UserBackground } from './user-background'
import { addSkyFlash, decaySkyFlash } from './sky-flash'
import { createPlumeSystem, PLUME_COLORS } from './plumes'
import { createSparkSystem } from './sparks'
import { getShellLook, getStarColor, type ShellLook } from './shell-looks'
import { stepAdaptivePixelRatio, getDeviceRenderProfile, getVisualEffectsProfile, getBurstTargetParticleCount, type AdaptiveDprState } from './render-profile'
import { disposeFireworkGroupResources } from './firework-resources'
import { getAllowedParticleCount, getRocketLaunchSpeed, stepParticle, stepRocket } from './physics'
import { createSmokePuffs, getSmokeBurstProfile, getSmokeLayerVisual, getSmokePuffVisual, getSmokeTextureAlpha, getSmokeSpriteVisual, injectSmokeAttributes, SMOKE_TEXTURE_ALPHA_SCALE, SMOKE_LAYER_COUNT, stepSmokePuff, type SmokePuff, type SmokeBurstProfile } from './smoke'
import { FIREWORK_PRESETS, getCakeShots, getFireworkPreset, type FireworkPattern } from './fireworks'
import { getFireworkBurstParticleCount, getFireworkDirection, getFireworkParticleLifetime, getFireworkTrailSampleInterval, getFireworkStarBrightness, getFireworkStarSizeScale, getFireworkStarLifeSizeScale, getFireworkTrailIntensity, getFireworkGravityScale, getFireworkLateralAcceleration, getFireworkBurnFlicker, getFireworkTrailProfile, getFireworkTrailWidth, injectSparkSizeAttribute, shouldTriggerParticleSplit, getMultiBreakSecondaryOffset, getFireworkAirResistanceScale, getFireworkThermalMix, getFireworkEndFlicker, getFireworkVelocityVariation, getFireworkStableFlicker, clampFireworkHdrChannel } from './firework-visuals'
import { getShowPlan, SHOW_PLANS, type ShowLaunch } from './show'
import { getSmokeFlashLight, getSmokeSelfLight } from './smoke-light'
import { GROUND_EFFECTS, sampleGroundEffect, type GroundEffectKind, type GroundSample } from './ground-effects'
import { createSeededRandom } from './seeded-random'
import { createDrawingStamp, createCustomFireworkPoints, createSymmetricStrokes, eraseDrawingAtPoint, extractImageStrokes, fillClosedDrawingAtPoint, findDrawingStrokeAtPoint, moveDrawingStroke, scaleDrawingStroke, resampleStrokes, smoothDrawingStroke, transformDrawing, type DrawingStroke } from './drawing'
import { createShowProjectFromPlan, validateShowProject } from './show-project'
import './style.css'
import { buildSketch, getSpeedForDistance, type Sketch, type SketchStroke } from './sketch'
import { setupSketchMode } from './sketch-ui'
import { unlockAudio, playBurstSound, playRocketLaunchSound, cancelPendingSounds, toggleSound } from './audio'
import { deleteGalleryWork, listGalleryWorks, saveGalleryWork, type GalleryWork } from './gallery'
import { decodeShareCode, encodeShareCode, SHARE_PREFIX } from './share'
import { REAL_SCENE_BACKGROUNDS } from './backgrounds'

type Quality = '省电' | '均衡' | '极致'
type FireworkSession = { kind: 'single' | 'custom' | 'show'; strokes: DrawingStroke[]; presetId: string; color: string; power: number; quality: Quality; showPlanId?: string }
type Rocket = { group: THREE.Group; position: THREE.Vector3; velocity: THREE.Vector3; trail: THREE.Vector3[]; age: number; presetId: string; customShape?: DrawingStroke[]; sketch?: SketchRise }
type SketchRise = { art: Sketch; from: THREE.Vector3; to: THREE.Vector3; worldRadius: number }
type PendingLaunch = { delay: number; target: THREE.Vector3; presetId: string; velocityX?: number }
type PendingBurst = { delay: number; origin: THREE.Vector3; presetId: string; count: number }
type FountainEmitter = { position: THREE.Vector3; remaining: number; accumulator: number; presetId: string; effect?: GroundEffectKind; elapsed: number }
type ScheduledShowLaunch = { at: number; launch: ShowLaunch }
type SmokeCloud = { points: THREE.Points; puffs: SmokePuff[]; profile: SmokeBurstProfile; centerSprite: THREE.Sprite; centerMaterial: THREE.SpriteMaterial; centerAge: number; centerLife: number; centerBaseScale: number; lightColor: THREE.Color; flash: number; flashColor: THREE.Color; lightStrength: number; shader?: { uniforms: { uSmokeTime: { value: number } } } }
type WaterReflection = { object: THREE.LineSegments; age: number; life: number }
type BurstFlash = { sprite: THREE.Sprite; material: THREE.SpriteMaterial; age: number; life: number; baseScale: number; intensityScale?: number }
function isFiniteVector3(value: THREE.Vector3): boolean {
  return Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z)
}
function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback
}

type Particle = {
  position: THREE.Vector3
  velocity: THREE.Vector3
  life: number
  color: THREE.Color
  group: THREE.Group
  index: number
  flickerId: number
  trail: THREE.Vector3[]
  trailCursor: number
  trailCount: number
  trailAccumulator: number
  look?: ShellLook
  depth: number
  hasSplit: boolean
  presetId: string
  pattern: FireworkPattern
  age: number
  maxLife: number
  trailScale: number
  displayColor: THREE.Color
  custom: boolean
  baseSizeScale: number
  /** 手绘图案的星点：尾迹短、会闪烁。 */
  drawn?: boolean
}

const root = document.querySelector<HTMLDivElement>('#app')!
root.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <a class="brand" href="./"><span class="brand-mark">焰</span><span><b>焰界</b><small>三维烟花创作引擎</small></span></a>
      <div class="top-actions">
        <span class="status"><i></i> 本地实时渲染</span><button id="gallery-open" class="sound-toggle" type="button">作品库</button><button id="sound-toggle" class="sound-toggle" aria-pressed="true">声音：开</button><button id="settings-open" class="sound-toggle settings-open" type="button" aria-controls="control-panel" aria-expanded="false">⚙ 设置</button>
        <button id="fullscreen" class="icon-btn" aria-label="全屏">⛶</button>
      </div>
    </header>
    <section class="stage-wrap">
      <div id="stage" class="stage">
        <a class="cinema-entry" href="./cinema.html">✦ 电影级烟花</a>
        <div class="stage-hint" id="stage-hint">拖动旋转 · 双指缩放 · 点击夜空发射</div>
        <button id="return-create" class="return-create" type="button">返回创作</button>
        <div class="perf-monitor" aria-live="polite" aria-label="实时渲染性能">
          <span>FPS <b id="fps-value">--</b></span>
          <span>粒子 <b id="particle-value">0</b></span>
          <span>画质 <b id="quality-value">均衡</b></span>
        </div>
        <div id="stage-toolbar" class="stage-toolbar" role="toolbar" aria-label="烟花快速操作">
          <div id="toolbar-launch" class="toolbar-group"></div>
          <div id="toolbar-preset" class="toolbar-group toolbar-preset"><label for="firework-preset">花型</label></div>
          <div id="toolbar-colors" class="toolbar-group toolbar-colors" aria-label="配色方案"></div>
          <div id="toolbar-actions" class="toolbar-group"></div>
          <div id="toolbar-quality" class="toolbar-group toolbar-quality"></div>
          <button id="panel-reopen" class="toolbar-button" type="button" hidden>⚙ 设置</button>
          <button id="immersive-toggle" class="toolbar-button" type="button">沉浸</button>
          <button id="immersive-exit" class="toolbar-button" type="button" hidden>退出沉浸</button>
        </div>
        
        <div class="loading" id="loading">正在点亮三维夜空…</div>
        <button id="result-chip" class="result-chip" type="button" hidden>★ 保存这一发</button>
        <section id="firework-result" class="overlay-panel result-panel" hidden aria-live="polite">
          <div class="overlay-eyebrow">FIREWORK COMPLETE</div><h2>这一刻，已为你留存</h2>
          <img id="result-preview" alt="本场烟花作品截图" />
          <label for="result-title">作品名称</label><input id="result-title" maxlength="40" value="我的烟花作品" />
          <p id="result-status" class="overlay-status">演出已结束。保存后可在作品库查看并重播。</p>
          <div class="overlay-actions"><button id="result-save" class="overlay-primary" type="button">保存到作品库</button><button id="result-replay" type="button">重新发射</button><button id="result-share" type="button">分享链接</button><button id="result-gallery" type="button">打开作品库</button><button id="result-create" type="button">继续创作</button></div>
        </section>
        <section id="gallery-panel" class="overlay-panel gallery-panel" hidden aria-label="作品库">
          <div class="gallery-heading"><div><div class="overlay-eyebrow">MY FIREWORKS</div><h2>作品库</h2></div><button id="gallery-close" type="button">关闭</button></div>
          <p id="gallery-status" class="overlay-status">作品保存在当前浏览器本机，不会上传服务器。</p>
          <div id="gallery-list" class="gallery-list"></div>
        </section>
      </div>
      <aside id="control-panel" class="panel">
        <div class="panel-heading"><div><span class="eyebrow">CREATE YOUR NIGHT</span><h1>创造一场<br>属于你的焰火</h1></div><div class="panel-heading-actions"><span class="live-dot"></span><button id="panel-collapse" class="panel-collapse" type="button" aria-expanded="true" aria-controls="control-panel">收起</button></div></div>
        <p class="intro">在真实三维空间中发射、观察与编排烟花。转动视角，感受每一束火花的空间轨迹。</p>
        <div class="control-block">
          <div class="label-row"><label>手绘烟花</label><span class="subtle">绘制轮廓并发射</span></div>
          <div class="draw-actions"><button id="draw-mode" class="show-launch">✎ 开始绘制</button><button id="draw-undo" class="show-launch">↶ 撤销</button><button id="draw-redo" class="show-launch">↷ 重做</button><button id="draw-clear" class="show-launch">清除图案</button></div><div class="draw-tools"><button id="draw-pen" class="active" aria-pressed="true">✎ 画笔</button><button id="draw-eraser" aria-pressed="false">▱ 橡皮擦</button><button id="draw-stamp" aria-pressed="false">✿ 印章</button><button id="draw-fill" aria-pressed="false">▧ 桶形填充</button><button id="draw-select" aria-pressed="false">↖ 选择/移动</button><select id="draw-stamp-shape" aria-label="选择印章"><option value="heart">爱心</option><option value="star">星星</option><option value="circle">圆环</option><option value="flower">花朵</option></select></div><div class="draw-transform"><button id="draw-rotate-left">↶ 旋转 -15°</button><button id="draw-rotate-right">↷ 旋转 +15°</button><button id="draw-flip">⇋ 左右翻转</button><button id="draw-smaller">－ 缩小</button><button id="draw-larger">＋ 放大</button><button id="draw-selected-smaller">选中笔画缩小</button><button id="draw-selected-larger">选中笔画放大</button></div><div class="drawing-options"><label for="draw-symmetry">径向对称</label><select id="draw-symmetry" aria-label="径向对称"><option value="1">关闭</option><option value="2">2 向</option><option value="4">4 向</option><option value="6">6 向</option><option value="8">8 向</option></select><label class="drawing-check"><input id="draw-mirror" type="checkbox" /> 左右镜像</label><label class="drawing-check"><input id="draw-smooth" type="checkbox" checked /> 稳定手绘（平滑抖动）</label></div>
          <button id="draw-launch" class="show-launch">✦ 发射我的图案</button>
          <p class="scene-description" id="draw-status">开启绘制后，在夜空区域画出你想要的烟花轮廓。</p>
          <div class="text-firework">
            <label for="text-firework-input">文字烟花（支持两行）</label>
            <textarea id="text-firework-input" rows="2" maxlength="24" placeholder="输入中文或英文，可换行；最多 24 个字符"></textarea>
            <div class="text-firework-options">
              <label for="text-firework-weight">字体粗细</label>
              <select id="text-firework-weight" aria-label="文字烟花字体粗细">
                <option value="700">较粗</option>
                <option value="900" selected>特粗</option>
              </select>
            </div>
            <button id="text-firework-generate" class="show-launch">生成文字轮廓</button>
            <p class="scene-description" id="text-firework-status">将文字转换为轮廓路径，在夜空中发射。文字识别在本机完成。</p>
          </div>
          <div class="image-import">
            <label for="image-file">从图片生成轮廓（PNG / JPG / WebP，最大 10MB）</label>
            <input id="image-file" type="file" accept="image/png,image/jpeg,image/webp" />
            <div class="image-preview-grid"><div><span class="image-preview-title">原图</span><div class="image-preview-wrap"><img id="image-source-preview" alt="待提取轮廓的原始图片预览" hidden /><span id="image-preview-empty">选择图片后显示原图</span></div></div><div><span class="image-preview-title">提取轮廓</span><div class="image-preview-wrap"><canvas id="image-outline-preview" width="256" height="256" aria-label="图片提取轮廓预览"></canvas></div></div></div>
            <label for="image-foreground">图案颜色识别</label>
            <select id="image-foreground" aria-label="选择图片前景颜色">
              <option value="auto" selected>自动判断</option>
              <option value="dark">深色图案 / 浅色背景</option>
              <option value="light">浅色图案 / 深色背景</option>
            </select>
            <div class="label-row"><label for="image-threshold">识别阈值</label><output id="image-threshold-value">210</output></div>
            <input id="image-threshold" type="range" min="20" max="245" value="210" />
            <button id="image-import" class="show-launch" disabled>导入图片轮廓</button>
            <p class="scene-description" id="image-status">图片只在本机浏览器处理，不会上传服务器；预览显示原图，轮廓在本机提取。</p>
          </div>
        </div>
        <div class="control-block">
          <div class="label-row"><label for="firework-preset">程序化烟花预设</label><span class="subtle">用于补充与手绘效果</span></div>
          <select id="firework-preset" aria-label="选择烟花效果"></select>
          <p class="scene-description" id="firework-description">均匀球形星点向外扩散，形成饱满花球。</p>
        </div>
        <div class="control-block">
          <div class="label-row"><label for="show-plan">组合烟花编排</label><span class="subtle">多发真实升空</span></div>
          <select id="show-plan" aria-label="选择组合烟花编排"></select>
          <p class="scene-description" id="show-description">多枚火箭按时间与空间位置协同发射。</p>
          <button id="launch-show" class="show-launch">▶ 播放组合编排</button>
          <button id="export-show" class="show-launch">↓ 导出演出 JSON</button>
        </div>
        <div class="control-block">
          <div class="label-row"><label for="power">爆炸规模</label><output id="power-value">中等</output></div>
          <input id="power" type="range" min="0" max="2" value="1" />
        </div>
        <div class="control-block advanced-tuning">
          <label for="drawer-quality">画质档位</label>
          <select id="drawer-quality" aria-label="设置画质档位"><option value="省电">低画质</option><option value="均衡" selected>均衡画质</option><option value="极致">高画质</option></select>
          <div class="label-row"><label for="physics-scale">物理参数 · 重力</label><output id="physics-scale-value">100%</output></div>
          <input id="physics-scale" type="range" min="60" max="140" step="5" value="100" />
          <div class="label-row"><label for="bloom-strength">Bloom 光晕强度</label><output id="bloom-strength-value">100%</output></div>
          <input id="bloom-strength" type="range" min="0" max="150" step="5" value="100" />
          <div class="drawer-quick-actions"><button id="drawer-pause" type="button">Ⅱ 暂停</button><button id="drawer-clear" type="button">清空夜空</button></div>
          <p class="scene-description">调整只影响本机实时渲染；手机均衡档会自动限制拖尾与 Bloom 开销。</p>
        </div>
        <div class="control-block">
          <label>色彩主题</label>
          <div class="colors">
            <button class="color color-auto active" data-color="#000000" aria-label="自带配色" title="自带配色">原</button>
            <button class="color" data-color="#ffbd65" style="--c:#ffbd65" aria-label="金色"></button>
            <button class="color" data-color="#67d9ff" style="--c:#67d9ff" aria-label="冰蓝"></button>
            <button class="color" data-color="#ff6e9f" style="--c:#ff6e9f" aria-label="玫红"></button>
            <button class="color" data-color="#b59aff" style="--c:#b59aff" aria-label="紫色"></button>
            <button class="color" data-color="#a7ffcf" style="--c:#a7ffcf" aria-label="薄荷绿"></button>
            <button class="color" data-color="#fff1bd" style="--c:#fff1bd" aria-label="暖白"></button>
          </div>
        </div>
        <div class="control-block">
          <div class="label-row"><label>渲染质量</label><span class="subtle">根据设备性能选择</span></div>
          <div class="quality">
            <button data-quality="省电" aria-label="低画质" title="低画质">低</button><button class="active" data-quality="均衡" aria-label="中画质" title="中画质">中</button><button data-quality="极致" aria-label="高画质" title="高画质">高</button>
          </div>
        </div>
        <div class="button-row">
          <button id="launch" class="primary"><span>✦</span> 发射</button>
          <button id="auto" class="secondary" title="自动演示">演示</button>
        </div>
        <div class="button-row lower">
          <button id="pause" class="text-btn">Ⅱ 暂停</button>
          <button id="clear" class="text-btn">清空夜空</button>
        </div>
        <div class="panel-foot"><span>ENGINE <b>0.1.0</b></span><span>THREE.JS · WEBGL</span></div>
      </aside>
    </section>
    <footer><span>焰界 FireRealm 3D</span><span>让创意在三维夜空中绽放</span><span>开源项目 · 持续开发中</span></footer>
  </main>
`

const stage = document.querySelector<HTMLDivElement>('#stage')!
// 面板里常用的组合演出、规模和画质放前面，手绘与导入放后面。
const drawBlock = document.querySelector('#draw-mode')?.closest('.control-block')
const tuningBlock = document.querySelector('.advanced-tuning')
if (drawBlock && tuningBlock) tuningBlock.after(drawBlock)
const IS_TOUCH_DEVICE: boolean = window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(max-width: 680px)').matches
const stageHintElement = document.querySelector<HTMLElement>('#stage-hint')!
let stageHintFadeTimer = window.setTimeout(() => stageHintElement.classList.add('is-faded'), 4000)
const fadeStageHint = () => {
  window.clearTimeout(stageHintFadeTimer)
  stageHintElement.classList.add('is-faded')
}
stage.addEventListener('pointerdown', fadeStageHint, { once: true })
document.addEventListener('keydown', fadeStageHint, { once: true })
const toolbar = document.querySelector<HTMLElement>('#stage-toolbar')!
const controlPanelElement = document.querySelector<HTMLElement>('#control-panel')!
const launchToolbarGroup = document.querySelector<HTMLElement>('#toolbar-launch')!
const presetToolbarGroup = document.querySelector<HTMLElement>('#toolbar-preset')!
const colorToolbarGroup = document.querySelector<HTMLElement>('#toolbar-colors')!
const actionsToolbarGroup = document.querySelector<HTMLElement>('#toolbar-actions')!
const qualityToolbarGroup = document.querySelector<HTMLElement>('#toolbar-quality')!
function moveToolbarControl(selector: string, target: HTMLElement) {
  const element = document.querySelector<HTMLElement>(selector)
  if (element) target.append(element)
  return element
}
moveToolbarControl('#launch', launchToolbarGroup)
moveToolbarControl('#auto', launchToolbarGroup)
const presetBlock = document.querySelector<HTMLElement>('#firework-preset')?.closest('.control-block') as HTMLElement | null
const presetDescriptionForPanel = document.querySelector<HTMLElement>('#firework-description')
moveToolbarControl('#firework-preset', presetToolbarGroup)
if (presetBlock) {
  presetBlock.remove()
  if (presetDescriptionForPanel) {
    const descriptionBlock = document.createElement('div')
    descriptionBlock.className = 'control-block'
    const descriptionLabel = document.createElement('label')
    descriptionLabel.textContent = '当前花型说明'
    descriptionBlock.append(descriptionLabel, presetDescriptionForPanel)
    controlPanelElement.insertBefore(descriptionBlock, controlPanelElement.querySelector('.panel-foot'))
  }
}
const colorsBlock = document.querySelector<HTMLElement>('.colors')?.closest('.control-block') as HTMLElement | null
moveToolbarControl('.colors', colorToolbarGroup)
if (colorsBlock) colorsBlock.remove()
const qualityBlock = document.querySelector<HTMLElement>('.quality')?.closest('.control-block') as HTMLElement | null
moveToolbarControl('.quality', qualityToolbarGroup)
if (qualityBlock) qualityBlock.remove()
moveToolbarControl('#pause', actionsToolbarGroup)
moveToolbarControl('#clear', actionsToolbarGroup)
document.querySelector<HTMLElement>('.button-row')?.remove()
document.querySelector<HTMLElement>('.button-row.lower')?.remove()
const panelReopenButtonForToolbar = document.querySelector<HTMLButtonElement>('#panel-reopen')!
const oldPanelReopenParent = panelReopenButtonForToolbar.parentElement
if (oldPanelReopenParent?.classList.contains('top-actions')) panelReopenButtonForToolbar.remove()
toolbar.append(panelReopenButtonForToolbar)

const scene = new THREE.Scene()
scene.background = new THREE.Color('#050914')
scene.fog = new THREE.FogExp2('#080b18', 0.012)

// Real-camera background stays inside the Three.js scene and tracks the camera frustum.
const backgroundGeometry = new THREE.PlaneGeometry(1, 1)
const backgroundMaterial = new THREE.MeshBasicMaterial({ color: 0x080d18, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
const viewingBackdrop = new THREE.Mesh(backgroundGeometry, backgroundMaterial)
viewingBackdrop.renderOrder = -1000
viewingBackdrop.frustumCulled = false
scene.add(viewingBackdrop)
const backgroundOverlayMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
const backgroundOverlay = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backgroundOverlayMaterial)
backgroundOverlay.renderOrder = -999
backgroundOverlay.frustumCulled = false
scene.add(backgroundOverlay)

const backgroundControls = document.createElement('div')
backgroundControls.className = 'real-background-controls'
backgroundControls.innerHTML = `
  <label for="real-background-select">实景背景</label>
  <select id="real-background-select" aria-label="选择实景燃放背景"></select>
  <button id="real-background-upload" type="button">＋ 上传我的照片</button>
  <input id="real-background-file" type="file" accept="image/*" hidden />
  <button id="real-background-delete" type="button" hidden>删除我的照片</button>
  <small id="real-background-credit">背景摄影：加载中</small>
`
const backgroundDimmer = document.createElement('div')
backgroundDimmer.className = 'background-dimmer'
backgroundDimmer.innerHTML = '<label for="background-dimmer-range">背景暗度 <output id="background-dimmer-value">45%</output></label><input id="background-dimmer-range" type="range" min="20" max="80" value="45" />'
const backgroundMove = document.createElement('div')
backgroundMove.className = 'background-dimmer'
backgroundMove.hidden = true
backgroundMove.innerHTML = '<label for="background-position">照片位置</label><span></span><input id="background-position" type="range" min="0" max="100" value="50" />'
const backgroundTail = document.createElement('div')
backgroundTail.className = 'background-dimmer'
backgroundTail.hidden = true
backgroundTail.innerHTML = '<label for="tail-start">尾焰从多高开始出现</label><output id="tail-start-value">45%</output><input id="tail-start" type="range" min="0" max="70" step="5" value="45" />'
const tailRange = backgroundTail.querySelector<HTMLInputElement>('#tail-start')!
let tailStart = 0.45
tailRange.addEventListener('input', () => {
  tailStart = Number(tailRange.value) / 100
  backgroundTail.querySelector('output')!.value = tailRange.value + '%'
})
const backgroundWater = document.createElement('div')
backgroundWater.className = 'background-dimmer'
backgroundWater.hidden = true
backgroundWater.innerHTML = '<label class="background-check"><input id="background-water" type="checkbox" /> 水面倒影</label><output id="background-water-value">25%</output><input id="background-water-height" type="range" min="8" max="45" value="25" aria-label="水面高度" />'
// 让爆点避开照片里的主体：整体抬高或放低。
let burstLift = 0
const liftControl = document.createElement('div')
liftControl.className = 'background-dimmer'
liftControl.innerHTML = '<label for="burst-height">烟花高度</label><output id="burst-height-value">默认</output><input id="burst-height" type="range" min="-4" max="12" value="0" />'
const liftRange = liftControl.querySelector<HTMLInputElement>('#burst-height')!
liftRange.addEventListener('input', () => {
  burstLift = Number(liftRange.value)
  liftControl.querySelector('output')!.value = burstLift === 0 ? '默认' : burstLift > 0 ? '高 ' + burstLift : '低 ' + -burstLift
})
// 背景设置放在画面上的浮层里，观赏时也能随时换。
const backgroundSheet = document.createElement('div')
backgroundSheet.id = 'background-sheet'
backgroundSheet.className = 'background-sheet'
backgroundSheet.hidden = true
backgroundSheet.append(backgroundControls, liftControl, backgroundTail, backgroundDimmer, backgroundMove, backgroundWater)
const positionRange = backgroundMove.querySelector<HTMLInputElement>('#background-position')!
positionRange.addEventListener('input', () => {
  backgroundPosition = Number(positionRange.value) / 100
  if (activeBackgroundTexture) fitBackgroundTexture(activeBackgroundTexture)
})
const backgroundOpen = document.createElement('button')
backgroundOpen.id = 'background-open'
backgroundOpen.type = 'button'
backgroundOpen.textContent = '🖼 换背景'
backgroundOpen.setAttribute('aria-controls', 'background-sheet')
backgroundOpen.setAttribute('aria-expanded', 'false')
function setBackgroundSheet(open: boolean) {
  backgroundSheet.hidden = !open
  backgroundOpen.setAttribute('aria-expanded', String(open))
}
backgroundOpen.addEventListener('click', () => setBackgroundSheet(backgroundSheet.hidden !== false))
const backgroundDone = document.createElement('button')
backgroundDone.type = 'button'
backgroundDone.className = 'background-done'
backgroundDone.textContent = '完成'
backgroundDone.addEventListener('click', () => setBackgroundSheet(false))
backgroundSheet.append(backgroundDone)
stage.append(backgroundSheet, backgroundOpen)
// 点夜空时收起浮层，这一下不发射烟花。
stage.addEventListener('pointerdown', event => {
  if (backgroundSheet.hidden || !(event.target instanceof HTMLCanvasElement)) return
  event.stopPropagation()
  setBackgroundSheet(false)
}, { capture: true })
const waterToggle = backgroundWater.querySelector<HTMLInputElement>('#background-water')!
const waterHeight = backgroundWater.querySelector<HTMLInputElement>('#background-water-height')!
const waterHeightValue = backgroundWater.querySelector<HTMLOutputElement>('#background-water-value')!
waterHeight.addEventListener('input', () => { waterHeightValue.value = waterHeight.value + '%'; waterToggle.checked = true })
const backgroundDimmerRange = backgroundDimmer.querySelector<HTMLInputElement>('#background-dimmer-range')!
const backgroundDimmerValue = backgroundDimmer.querySelector<HTMLOutputElement>('#background-dimmer-value')!
backgroundDimmerRange.addEventListener('input', () => { backgroundOverlayMaterial.opacity = Number(backgroundDimmerRange.value) / 100; backgroundDimmerValue.value = backgroundDimmerRange.value + '%' })
const backgroundSelect = backgroundControls.querySelector<HTMLSelectElement>('#real-background-select')!
const backgroundUpload = backgroundControls.querySelector<HTMLButtonElement>('#real-background-upload')!
const backgroundFile = backgroundControls.querySelector<HTMLInputElement>('#real-background-file')!
const backgroundCredit = backgroundControls.querySelector<HTMLElement>('#real-background-credit')!
const backgroundTextureLoader = new THREE.TextureLoader()
let activeBackgroundObjectUrl: string | null = null
let activeBackgroundTexture: THREE.Texture | null = null
let backgroundRequestId = 0
/** 照片比画面宽或高时，决定露出哪一段：0.5 为居中。 */
let backgroundPosition = 0.5
let autoDimPending = false
function fitBackgroundTexture(texture: THREE.Texture) {
  const image = texture.image as HTMLImageElement
  const imageAspect = image.width / Math.max(1, image.height)
  const planeAspect = stage.clientWidth / Math.max(1, stage.clientHeight)
  texture.repeat.set(1, 1)
  texture.offset.set(0, 0)
  if (imageAspect > planeAspect) {
    texture.repeat.x = planeAspect / imageAspect
    texture.offset.x = (1 - texture.repeat.x) * backgroundPosition
  } else {
    texture.repeat.y = imageAspect / planeAspect
    texture.offset.y = (1 - texture.repeat.y) * backgroundPosition
  }
}
const bundledBackgrounds = REAL_SCENE_BACKGROUNDS.map(background => ({
  id: background.id, name: background.name, location: background.location,
  photographer: background.photographer, url: background.photoUrl, source: background.sourceUrl,
}))
const CINEMA_BACKGROUND_ID = 'cinema-water'
backgroundSelect.append(new Option('电影夜景·水面', CINEMA_BACKGROUND_ID))
for (const background of bundledBackgrounds) {
  const option = document.createElement('option')
  option.value = background.id
  option.textContent = background.name
  backgroundSelect.append(option)
}
function applyRealBackground(url: string, credit: string, objectUrl = false) {
  const requestId = ++backgroundRequestId
  backgroundCredit.textContent = '正在加载实景照片…'
  backgroundTextureLoader.load(url, texture => {
    if (requestId !== backgroundRequestId) { texture.dispose(); return }
    texture.colorSpace = THREE.SRGBColorSpace
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    fitBackgroundTexture(texture)
    if (autoDimPending) {
      autoDimPending = false
      backgroundDimmerRange.value = String(suggestDimming(measureSkyBrightness(texture.image as HTMLImageElement)))
      backgroundDimmerRange.dispatchEvent(new Event('input'))
    }
    const material = backgroundMaterial
    const previous = activeBackgroundTexture
    material.map = texture
    material.color.set(0xffffff)
    material.needsUpdate = true
    activeBackgroundTexture = texture
    cinemaPass.enabled = true
    cinemaPass.uniforms.uPhoto.value = 1
    backgroundWater.hidden = false
    backgroundMove.hidden = false
    backgroundTail.hidden = false
    previous?.dispose()
    if (objectUrl) {
      if (activeBackgroundObjectUrl) URL.revokeObjectURL(activeBackgroundObjectUrl)
      activeBackgroundObjectUrl = url
    }
    backgroundCredit.textContent = credit
  }, undefined, () => {
    if (requestId === backgroundRequestId) backgroundCredit.textContent = '照片加载失败，请换一张或重新选择'
  })
}
function selectCinemaBackground() {
  backgroundRequestId++
  backgroundMaterial.map = null
  backgroundMaterial.color.set(0x02040b)
  backgroundMaterial.needsUpdate = true
  activeBackgroundTexture?.dispose()
  activeBackgroundTexture = null
  cinemaPass.enabled = true
  cinemaPass.uniforms.uPhoto.value = 0
  backgroundWater.hidden = true
  backgroundMove.hidden = true
  backgroundTail.hidden = true
  backgroundCredit.textContent = '程序生成场景 · 均衡/极致画质下显示水面倒影'
}
function selectBundledBackground(id: string) {
  if (id === CINEMA_BACKGROUND_ID) return selectCinemaBackground()
  const background = bundledBackgrounds.find(item => item.id === id)
  if (!background) return
  if (activeBackgroundObjectUrl) {
    URL.revokeObjectURL(activeBackgroundObjectUrl)
    activeBackgroundObjectUrl = null
  }
  applyRealBackground(background.url, `实景摄影：${background.photographer} · ${background.location} · Unsplash`)
}
const USER_BACKGROUND_ID = 'my-photo'
let userPhoto: UserBackground | null = null
function rememberBackground(id: string) {
  try { localStorage.setItem('fire-realm-background', id) } catch { /* 无痕模式下不记忆 */ }
}
function showUserPhoto() {
  if (!userPhoto) return
  applyRealBackground(URL.createObjectURL(userPhoto.blob), `我的照片：${userPhoto.name}（只保存在本机）`, true)
}
const backgroundDelete = backgroundControls.querySelector<HTMLButtonElement>('#real-background-delete')!
backgroundDelete.addEventListener('click', () => {
  // 第一下只是确认，避免手滑删掉。
  if (backgroundDelete.dataset.confirm !== 'yes') {
    backgroundDelete.dataset.confirm = 'yes'
    backgroundDelete.textContent = '再点一次确认删除'
    return
  }
  delete backgroundDelete.dataset.confirm
  backgroundDelete.textContent = '删除我的照片'
  backgroundDelete.hidden = true
  userPhoto = null
  backgroundSelect.querySelector(`option[value="${USER_BACKGROUND_ID}"]`)?.remove()
  backgroundSelect.value = CINEMA_BACKGROUND_ID
  rememberBackground(CINEMA_BACKGROUND_ID)
  selectCinemaBackground()
  if (activeBackgroundObjectUrl) {
    URL.revokeObjectURL(activeBackgroundObjectUrl)
    activeBackgroundObjectUrl = null
  }
  void deleteUserBackground().catch(() => { backgroundCredit.textContent = '删除失败，请在浏览器设置里清除本站数据' })
})
function addUserPhotoOption() {
  backgroundDelete.hidden = false
  if (!backgroundSelect.querySelector(`option[value="${USER_BACKGROUND_ID}"]`)) backgroundSelect.add(new Option('我的照片', USER_BACKGROUND_ID), 1)
}
// 暗度、照片位置和水面设置也记住，下次打开不用重调。
const SETTINGS_KEY = 'fire-realm-background-settings'
const rememberedControls = [backgroundDimmerRange, positionRange, waterToggle, waterHeight, liftRange, tailRange]
function saveBackgroundSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(rememberedControls.map(control => control.type === 'checkbox' ? control.checked : control.value))) } catch { /* 无痕模式下不记忆 */ }
}
function setRememberedControl(control: HTMLInputElement, value: unknown) {
  if (control.type === 'checkbox') control.checked = value === true
  else if (typeof value === 'string') control.value = value
  control.dispatchEvent(new Event('input'))
}
try {
  const stored: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')
  if (Array.isArray(stored)) {
    // 拖水面高度会自动勾选倒影，所以勾选框放在最后恢复。
    for (const index of [0, 1, 3, 2, 4, 5]) setRememberedControl(rememberedControls[index], stored[index])
  }
} catch { /* 读不到就用默认 */ }
for (const control of rememberedControls) control.addEventListener('input', saveBackgroundSettings)
/** 换了另一张照片时，位置回到居中，并按亮度自动调暗度。 */
function centerBackground() {
  autoDimPending = true
  setRememberedControl(positionRange, '50')
}
backgroundSelect.addEventListener('change', () => {
  centerBackground()
  rememberBackground(backgroundSelect.value)
  if (backgroundSelect.value === USER_BACKGROUND_ID) showUserPhoto()
  else selectBundledBackground(backgroundSelect.value)
})
backgroundUpload.addEventListener('click', () => backgroundFile.click())
backgroundFile.addEventListener('change', async () => {
  const file = backgroundFile.files?.[0]
  if (!file) return
  backgroundFile.value = ''
  backgroundCredit.textContent = '正在处理照片…'
  try {
    userPhoto = { blob: await preparePhoto(file), name: file.name }
  } catch {
    backgroundCredit.textContent = '这张照片打不开，请换一张 JPG 或 PNG 照片'
    return
  }
  addUserPhotoOption()
  centerBackground()
  backgroundSelect.value = USER_BACKGROUND_ID
  rememberBackground(USER_BACKGROUND_ID)
  showUserPhoto()
  // 存不下（空间不足、无痕模式）也照样能用，只是下次要重新上传。
  void saveUserBackground(userPhoto).catch(() => undefined)
})
let viewingMode = false
function enterViewingMode() {
  viewingMode = true
  waterSurface.visible = false
  floor.visible = false
  document.documentElement.classList.add('firework-viewing')
  document.querySelector<HTMLElement>('#stage-hint')!.textContent = '拖动旋转 · 双指缩放 · 点击夜空发射'
  resize()
}
function exitViewingMode() {
  viewingMode = false
  waterSurface.visible = false
  floor.visible = true
  for (const reflection of waterReflections) {
    scene.remove(reflection.object)
    reflection.object.geometry.dispose()
    ;(reflection.object.material as THREE.Material).dispose()
  }
  waterReflections.length = 0
  document.documentElement.classList.remove('firework-viewing')
  document.querySelector<HTMLElement>('#stage-hint')!.textContent = '拖动旋转 · 双指缩放 · 点击夜空发射'
  resize()
}
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 500)
camera.position.set(0, 8, 34)
const renderer = new THREE.WebGLRenderer({ antialias: !IS_TOUCH_DEVICE, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !IS_TOUCH_DEVICE })
renderer.autoClear = true
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_TOUCH_DEVICE ? 1.5 : 1.8))
// 第三个参数 false：画布显示尺寸交给 CSS，否则会停在打开页面时的大小。
renderer.setSize(stage.clientWidth, stage.clientHeight, false)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.08
const composer = new EffectComposer(renderer)
const scenePass = new RenderPass(scene, camera)
scenePass.clear = true
composer.addPass(scenePass)
// 余晖：像相机曝光一样保留上一瞬的光，运动的星火连成光线，而不是一颗颗圆点。
const persistencePass = new AfterimagePass(0)
// 余辉要多两次全屏绘制，手机上关闭以保证帧率。
persistencePass.enabled = !IS_TOUCH_DEVICE
composer.addPass(persistencePass)
/** 余晖衰减的时间常数（秒），按帧间隔换算，快慢手机看起来一致。 */
const PERSISTENCE_SECONDS = 0.14
const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.48, 0.4, 0.95)
composer.addPass(bloomPass)
const cinemaPass = new ShaderPass(CINEMA_SHADER)
cinemaPass.enabled = false
composer.addPass(cinemaPass)
const waterlineScratch = new THREE.Vector3()
const skyFlashColor = new THREE.Color()
const lingerColor = new THREE.Color()
const shellChangeColor = new THREE.Color()
const skyFlashClock = new THREE.Clock()
cinemaPass.uniforms.uFlashColor.value = skyFlashColor
cinemaPass.uniforms.uLingerColor.value = lingerColor
cinemaPass.uniforms.uBurst.value = new THREE.Vector2(0.5, 0.65)
cinemaPass.uniforms.uNoise.value = createNoiseTexture()
cinemaPass.uniforms.uSkyline.value = createSkylineTexture()
composer.addPass(new OutputPass())
stage.prepend(renderer.domElement)
backgroundSelect.value = CINEMA_BACKGROUND_ID
selectCinemaBackground()
// 恢复上次选的背景。
void loadUserBackground().catch(() => null).then(photo => {
  if (photo) { userPhoto = photo; addUserPhotoOption() }
  let saved: string | null = null
  try { saved = localStorage.getItem('fire-realm-background') } catch { /* 读不到就用默认 */ }
  if (!saved || saved === CINEMA_BACKGROUND_ID || backgroundSelect.value !== CINEMA_BACKGROUND_ID) return
  if (saved === USER_BACKGROUND_ID && !userPhoto) return
  backgroundSelect.value = saved
  if (saved === USER_BACKGROUND_ID) showUserPhoto()
  else selectBundledBackground(saved)
})

scene.add(new THREE.AmbientLight(0x9aa9ff, 0.5))
const pointLight = new THREE.PointLight(0x5278ff, 18, 100)
pointLight.position.set(0, 8, -8)
scene.add(pointLight)

// Preview and show playback share a reproducible random stream.
let random = createSeededRandom('fire-realm-preview-v1')

// 远景星点，作为空间深度参照
const starPositions = new Float32Array(1800 * 3)
for (let i = 0; i < 1800; i++) {
  starPositions[i * 3] = (random() - 0.5) * 180
  starPositions[i * 3 + 1] = (random() - 0.2) * 100
  starPositions[i * 3 + 2] = -random() * 100
}
const starGeo = new THREE.BufferGeometry()
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x9aa9d9, size: 0.13, transparent: true, opacity: 0.7 }))
scene.add(stars)

// 多尺度不规则烟雾遮罩：柔化边缘并打破明显的圆形粒子贴片感。
const smokeCanvas = document.createElement('canvas')
smokeCanvas.width = 256; smokeCanvas.height = 256
const smokeContext = smokeCanvas.getContext('2d')!
const smokeImage = smokeContext.createImageData(256, 256)
for (let y = 0; y < 256; y++) {
  for (let x = 0; x < 256; x++) {
    const index = (y * 256 + x) * 4
    const alpha = getSmokeTextureAlpha(x / 255, y / 255)
    smokeImage.data[index] = 255
    smokeImage.data[index + 1] = 255
    smokeImage.data[index + 2] = 255
    smokeImage.data[index + 3] = Math.round(alpha * SMOKE_TEXTURE_ALPHA_SCALE)
  }
}
smokeContext.putImageData(smokeImage, 0, 0)
const smokeTexture = new THREE.CanvasTexture(smokeCanvas)
smokeTexture.generateMipmaps = true
smokeTexture.minFilter = THREE.LinearMipmapLinearFilter
smokeTexture.magFilter = THREE.LinearFilter

// A visible additive sprite is required: PointLights do not illuminate PointsMaterial stars.
function paintExponentialGlow(context: CanvasRenderingContext2D, size: number, edgeColor: [number, number, number]) {
  const image = context.createImageData(size, size)
  const center = (size - 1) * 0.5
  const radiusScale = Math.max(1, center)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.min(1, Math.hypot((x - center) / radiusScale, (y - center) / radiusScale))
      const falloff = Math.exp(-radius * 5.2) * Math.pow(Math.max(0, 1 - radius), 1.65)
      const warm = Math.min(1, radius * 1.35)
      const index = (y * size + x) * 4
      image.data[index] = Math.round(255 + (edgeColor[0] - 255) * warm)
      image.data[index + 1] = Math.round(255 + (edgeColor[1] - 255) * warm)
      image.data[index + 2] = Math.round(255 + (edgeColor[2] - 255) * warm)
      image.data[index + 3] = Math.round(255 * falloff)
    }
  }
  context.putImageData(image, 0, 0)
}
let sharedSparkTexture: THREE.CanvasTexture | null = null
/** 所有星体共用一张光点贴图，避免每次爆开都重新生成。 */
function getSparkTexture() {
  if (sharedSparkTexture) return sharedSparkTexture
  const canvas = document.createElement('canvas')
  canvas.width = 64; canvas.height = 64
  paintExponentialGlow(canvas.getContext('2d')!, 64, [255, 205, 145])
  sharedSparkTexture = new THREE.CanvasTexture(canvas)
  sharedSparkTexture.userData.shared = true
  return sharedSparkTexture
}
const burstFlashCanvas = document.createElement('canvas')
burstFlashCanvas.width = 128; burstFlashCanvas.height = 128
const burstFlashContext = burstFlashCanvas.getContext('2d')!
paintExponentialGlow(burstFlashContext, 128, [255, 125, 48])
const burstFlashTexture = new THREE.CanvasTexture(burstFlashCanvas)
burstFlashTexture.generateMipmaps = true
burstFlashTexture.minFilter = THREE.LinearMipmapLinearFilter
burstFlashTexture.magFilter = THREE.LinearFilter

const floor = new THREE.GridHelper(160, 40, 0x172343, 0x101a32)
floor.position.y = -15
;(floor.material as THREE.Material).transparent = true
;(floor.material as THREE.Material).opacity = 0.18
scene.add(floor)

// 观赏模式水面：低成本程序化波纹与爆炸事件驱动的扩散反光。
// 它不是完整屏幕空间反射，但会随烟花爆点产生可见的水面光环。
const waterUniforms = {
  uTime: { value: 0 },
  uPulseAge: { value: 99 },
  uPulsePosition: { value: new THREE.Vector2(0, 0) },
  uPulseColor: { value: new THREE.Color('#ffbd65') },
  uFlashStrength: { value: 0 },
}
const waterMaterial = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    void main() {
      vUv = uv;
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uPulseAge;
    uniform vec2 uPulsePosition;
    uniform vec3 uPulseColor;
    uniform float uFlashStrength;
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    void main() {
      vec2 world = vWorldPosition.xz;
      float broadWave = sin(world.x * 0.19 + uTime * 0.42 + sin(world.y * 0.11 - uTime * 0.24));
      float fineWave = (sin(world.x * 0.63 + uTime * 0.72) + sin(world.y * 0.47 - uTime * 0.58)) * 0.5;
      float horizonFade = smoothstep(0.0, 0.42, vUv.y);
      float pulseRadius = max(0.0, uPulseAge) * 8.0;
      float distanceToPulse = distance(world, uPulsePosition);
      float ring = exp(-pow((distanceToPulse - pulseRadius) / 2.2, 2.0)) * exp(-max(0.0, uPulseAge) * 1.15);
      float shimmer = pow(max(0.0, broadWave * 0.24 + fineWave * 0.16 + 0.20), 8.0);
      float reflection = shimmer * horizonFade * 0.072 + ring * 0.052;
      vec3 deep = vec3(0.012, 0.027, 0.052);
      vec3 blue = vec3(0.045, 0.105, 0.16);
      vec3 color = mix(deep, blue, horizonFade * (0.35 + 0.18 * broadWave));
      color += vec3(0.20, 0.31, 0.39) * shimmer * horizonFade * 0.072;
      color += uPulseColor * reflection;
      // 爆炸瞬间的宽幅柔光会短暂铺在水面，随后比波纹更快消退。
      color += mix(vec3(0.20, 0.29, 0.39), uPulseColor, 0.32) * uFlashStrength * horizonFade * 0.018;
      gl_FragColor = vec4(color, 0.96);
    }
  `,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false,
})
const waterSurface = new THREE.Mesh(new THREE.PlaneGeometry(180, 130), waterMaterial)
waterSurface.rotation.x = -Math.PI / 2
waterSurface.position.set(0, -14.72, -24)
waterSurface.visible = false
waterSurface.renderOrder = -4
scene.add(waterSurface)
let waterPulseAge = 99
const waterReflections: WaterReflection[] = []
const MAX_WATER_REFLECTIONS = 5

const particles: Particle[] = []
let nextParticleFlickerId = 1
const smokeClouds: SmokeCloud[] = []
const plumes = createPlumeSystem(scene)
// 离镜头近的背景星星在大屏幕上会变成小方块，限制最大像素。
;(stars.material as THREE.PointsMaterial).onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', 'gl_PointSize = clamp(gl_PointSize, 1.0, 2.5);\n#include <fog_vertex>')
}
const sparks = createSparkSystem(scene, IS_TOUCH_DEVICE ? 1200 : 3200, getSparkTexture())
/** 金色细火花：给定中心速度与散开幅度。 */
function emitSpark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: [number, number, number], gravity: number, drag: number, streak = 0.05) {
  // 手机没有余辉效果，用更长的光痕补回拖尾感。
  sparks.emit({ x, y, z, vx, vy, vz, age: 0, life, r: color[0], g: color[1], b: color[2], gravity, drag, streak: streak < 0.5 && IS_TOUCH_DEVICE ? streak * 1.7 : streak, seed: Math.random() })
}
/** 按每秒数量换算本帧应喷出的火花数；省电档减少。 */
function sparkCount(perSecond: number, dt: number) {
  return Math.floor(perSecond * dt * (quality === '省电' ? 0.4 : IS_TOUCH_DEVICE ? 0.85 : 1) + Math.random())
}
const burstFlashes: BurstFlash[] = []
const MAX_BURST_FLASHES = 10
const MAX_SMOKE_CLOUDS = 8
const SMOKE_BASE_COLOR = new THREE.Color(0x46536a)
const rockets: Rocket[] = []
const pendingLaunches: PendingLaunch[] = []
const pendingBursts: PendingBurst[] = []
const MAX_PENDING_BURSTS = 8
const MULTI_BREAK_SECONDARY_DELAY = 0.52
const fountainEmitters: FountainEmitter[] = []
const showQueue: ScheduledShowLaunch[] = []
let fireworkSession: FireworkSession | null = null
let sessionCaptureAt = 0
let sessionCapturePending = false
let sessionPeakParticleCount = 0
let sessionThumbnail = ''
let sessionFinished = false
let showElapsed = 0
let showRunning = false
const MAX_ACTIVE_ROCKETS = 12
const MAX_PENDING_LAUNCHES = 20
const MAX_FOUNTAIN_EMITTERS = 2
// 每个爆炸组维护活跃粒子计数，避免粒子死亡时反复全表扫描。
const groupParticleCounts = new Map<THREE.Group, number>()
const dirtyParticleGroups = new Set<THREE.Group>()
const thermalMixScratch = { whiteCore: 0, ember: 0 }
const lateralAccelerationScratch: [number, number] = [0, 0]
const THERMAL_WHITE_CORE_COLOR = new THREE.Color(0xfff2d6)
const THERMAL_EMBER_COLOR = new THREE.Color(0x641b12)
let physicsGravityMultiplier = 1
let bloomStrengthMultiplier = 1
const TRAIL_POINT_COUNT = IS_TOUCH_DEVICE ? 9 : 10
const TRAIL_SEGMENT_COUNT = TRAIL_POINT_COUNT - 1
// Reuse scratch vectors in the 120 Hz trail update; per-segment allocations caused avoidable GC pressure.
const trailTangentScratch = new THREE.Vector3()
const trailViewScratch = new THREE.Vector3()
const trailSideScratch = new THREE.Vector3()
const trailWorldUp = new THREE.Vector3(0, 1, 0)
const trailWorldForward = new THREE.Vector3(0, 0, 1)
const TRAIL_VERTEX_TINTS = new Float32Array([0.22, 1, 0.22, 0.22, 1, 1, 1, 0.22, 1, 1, 0.22, 0.22])
const smokeVisualScratch = { sizeScale: 1, opacity: 0 }
const smokeLayerScratch = { offsetX: 0, offsetY: 0, offsetZ: 0, sizeScale: 1, opacityScale: 0.72 }
/** 色板第一格“自带配色”：每种烟花用自己的颜色。 */
const AUTO_COLOR = '#000000'
let selectedColor = AUTO_COLOR
const tint = () => selectedColor === AUTO_COLOR ? '#ffbd65' : selectedColor
/** 组合与连发烟花按开花次序换色。 */
const shellShots = new Map<string, number>()
/** 即使是“干净”的星点也带一小段光痕；星头缩小，避免颗粒感。 */
const MIN_STREAK = 2
const HEAD_SCALE = 0.68
const STREAK_BRIGHTNESS = IS_TOUCH_DEVICE ? 3 : 2.2
// 手机屏幕上的光丝要更宽、更长才看得出拖尾（几乎不增加负担）。
const STREAK_WIDTH = IS_TOUCH_DEVICE ? 1.7 : 1
const STREAK_STRETCH = IS_TOUCH_DEVICE ? 1.5 : 1.15
const COLOR_CHANGE_TARGET = new THREE.Color('#75dfff')
let selectedPresetId = 'peony'
let drawingMode = false
let drawnStrokes: DrawingStroke[] = []
let activeStroke: DrawingStroke | null = null
let loadedImagePixels: { data: Uint8ClampedArray; width: number; height: number } | null = null
let imagePreviewStrokes: DrawingStroke[] = []
let imageLoadGeneration = 0
const drawingHistory: DrawingStroke[][] = []
const drawingRedoHistory: DrawingStroke[][] = []
let drawingTool: 'pen' | 'eraser' | 'stamp' | 'fill' | 'select' = 'pen'
let selectedStrokeIndex: number | null = null
let selectionStart: [number, number] | null = null
let selectedStrokeOriginal: DrawingStroke | null = null
const MAX_DRAWING_HISTORY = 20

/** 手绘、文字和图片轮廓共用同一发射入口；发射不应被暂停状态或自动演示影响。 */
function launchCustomDrawing() {
  const shape = drawnStrokes.filter(stroke => stroke.length > 1)
  const pointCount = shape.reduce((sum, stroke) => sum + stroke.length, 0)
  const status = document.querySelector<HTMLElement>('#draw-status')!
  const textStatus = document.querySelector<HTMLElement>('#text-firework-status')
  if (!shape.length || pointCount < 3) {
    status.textContent = '没有可发射的有效轨迹，请先完成手绘或生成文字轮廓。'
    return false
  }
  // 用户明确发射自定义图案时，暂停自动烟花并解除暂停，避免画面被遮盖或冻结。
  auto = false
  const autoButton = document.querySelector<HTMLButtonElement>('#auto')
  if (autoButton) {
    autoButton.textContent = '演示'
    autoButton.classList.remove('active')
  }
  paused = false
  const pauseButton = document.querySelector<HTMLButtonElement>('#pause')
  if (pauseButton) pauseButton.textContent = 'Ⅱ 暂停'
  try {
    const launched = spawnRocket(new THREE.Vector3(0, 8, -12), selectedPresetId, undefined, cloneDrawing(shape))
    if (launched) stage.dataset.customRocketCount = String(rockets.filter(rocket => rocket.customShape?.length).length)
    if (!launched) {
      status.textContent = '发射失败：火箭数量或粒子容量已满。请清空夜空后重试。'
      if (textStatus) textStatus.textContent = status.textContent
      return false
    }
    beginFireworkSession('custom', shape)
    enterViewingMode()
    // spawnRocket 已克隆图案并交给火箭；发射后清除编辑层，避免旧轮廓
    // 一直覆盖夜空，让用户能直接看到火箭升空与后续爆炸。
    setDrawingMode(false)
    drawnStrokes = []
    activeStroke = null
    selectedStrokeIndex = null
    selectionStart = null
    selectedStrokeOriginal = null
    drawingHistory.length = 0
    drawingRedoHistory.length = 0
    const drawingRect = stage.getBoundingClientRect()
    drawContext.clearRect(0, 0, drawingRect.width, drawingRect.height)
    status.textContent = '图案已发射：火箭正在升空，到达高空后将按原轮廓绽放。'
    if (textStatus) textStatus.textContent = '图案已交给火箭，正在升空；请稍候观察高空绽放。'
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    status.textContent = '发射过程发生错误：' + message
    if (textStatus) textStatus.textContent = status.textContent
    console.error('Custom firework launch failed:', error)
    return false
  }
}

let quality: Quality = '均衡'
let adaptivePixelRatio: number | null = null
let adaptiveDprState: AdaptiveDprState = { lowFpsStreak: 0, highFpsStreak: 0 }

function setMaterialToneMapping(material: THREE.Material | THREE.Material[], enabled: boolean) {
  const materials = Array.isArray(material) ? material : [material]
  for (const item of materials) {
    if (item.toneMapped !== enabled) {
      item.toneMapped = enabled
      item.needsUpdate = true
    }
  }
}
let previousVisualPipelineKey = ''
function configureVisualPipeline(width = stage.clientWidth, height = stage.clientHeight) {
  const profile = getCurrentRenderProfile()
  const isMobile = IS_TOUCH_DEVICE
  const effects = getVisualEffectsProfile(quality, isMobile, profile.tier)
  bloomPass.enabled = effects.bloomEnabled
  bloomPass.strength = effects.bloomStrength * bloomStrengthMultiplier
  bloomPass.radius = 0.4
  bloomPass.threshold = 0.95
  // The composer path tone-maps once in OutputPass; direct low-quality rendering
  // must instead let each material participate in the renderer's ACES stage.
  const directToneMapping = !effects.bloomEnabled
  for (const group of groupParticleCounts.keys()) {
    for (const object of group.children) {
      const renderable = object as THREE.Object3D & { material?: THREE.Material | THREE.Material[] }
      if (renderable.material) setMaterialToneMapping(renderable.material, directToneMapping)
    }
  }
  for (const cloud of smokeClouds) {
    setMaterialToneMapping(cloud.points.material, directToneMapping)
    setMaterialToneMapping(cloud.centerMaterial, directToneMapping)
  }
  for (const flash of burstFlashes) setMaterialToneMapping(flash.material, directToneMapping)
  for (const rocket of rockets) rocket.group.traverse(object => {
    const renderable = object as THREE.Object3D & { material?: THREE.Material | THREE.Material[] }
    if (renderable.material) setMaterialToneMapping(renderable.material, directToneMapping)
  })
  for (const reflection of waterReflections) setMaterialToneMapping(reflection.object.material, directToneMapping)
  setMaterialToneMapping(waterMaterial, directToneMapping)
  const pixelRatio = renderer.getPixelRatio()
  const pipelineKey = [width, height, quality, isMobile, profile.tier, pixelRatio, effects.bloomScale].join(':')
  if (effects.bloomEnabled && pipelineKey !== previousVisualPipelineKey) {
    bloomPass.setSize(
      Math.max(1, Math.round(width * pixelRatio * effects.bloomScale)),
      Math.max(1, Math.round(height * pixelRatio * effects.bloomScale)),
    )
  }
  previousVisualPipelineKey = pipelineKey
}

function getCurrentRenderProfile() {
  const nav = navigator as Navigator & { deviceMemory?: number }
  return getDeviceRenderProfile({
    quality,
    isMobile: IS_TOUCH_DEVICE,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    deviceMemory: nav.deviceMemory || 4,
    devicePixelRatio: window.devicePixelRatio || 1,
  })
}

function getParticleLimit() {
  return getCurrentRenderProfile().particleLimit
}
let power = 1
let paused = false
let auto = false
let lastLaunch = 0
let drag = false
let previous = { x: 0, y: 0 }
let pointerStart = { x: 0, y: 0 }
let yaw = 0
let pitch = 0.12
let cameraDistance = 35
const clock = new THREE.Clock()
let fpsFrames = 0
let fpsLastTime = performance.now()
// Background-tab throttling and phone screen locks are not GPU slowdowns.
// Reset the sampling window on resume so they cannot force a false quality downgrade.
document.addEventListener('visibilitychange', () => {
  fpsFrames = 0
  fpsLastTime = performance.now()
  if (document.visibilityState === 'visible') clock.getDelta()
})
const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
const launchPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)

function updateCamera() {
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * cameraDistance, 8 + Math.sin(pitch) * cameraDistance, Math.cos(yaw) * Math.cos(pitch) * cameraDistance)
  camera.lookAt(0, 5, -5)
}
updateCamera()

function disposeParticleGroup(group: THREE.Group) {
  scene.remove(group)
  disposeFireworkGroupResources(group)
  groupParticleCounts.delete(group)
}

function createSmokeCloud(origin: THREE.Vector3, burstColor: THREE.Color, isCustom = false) {
  const smokeEffects = getVisualEffectsProfile(quality, IS_TOUCH_DEVICE, getCurrentRenderProfile().tier)
  const toneMapped = !smokeEffects.bloomEnabled
  const profile = getSmokeBurstProfile(isCustom, quality)
  const puffs = createSmokePuffs(origin, profile.count, Math.random, isCustom)
  // 烟团随花球大小散开；手绘图案保持紧凑，避免遮住轮廓。
  if (!isCustom) for (const puff of puffs) {
    puff.position.sub(origin).multiplyScalar(1.25).add(origin)
    puff.velocity.multiplyScalar(1.5)
  }
  const layerCount = SMOKE_LAYER_COUNT
  const vertexCount = puffs.length * layerCount
  const positions = new Float32Array(vertexCount * 3)
  const smokeSizes = new Float32Array(vertexCount)
  const smokeOpacities = new Float32Array(vertexCount)
  const smokePhases = new Float32Array(vertexCount)
  const smokeColors = new Float32Array(vertexCount * 3)
  puffs.forEach((puff, puffIndex) => {
    const visual = getSmokePuffVisual(puff.age, puff.life, puff.sizeScale, puff.opacityScale)
    for (let layer = 0; layer < layerCount; layer++) {
      const index = puffIndex * layerCount + layer
      const layerVisual = getSmokeLayerVisual(puff.age, puff.turbulencePhase, layer)
      positions[index * 3] = puff.position.x + layerVisual.offsetX
      positions[index * 3 + 1] = puff.position.y + layerVisual.offsetY
      positions[index * 3 + 2] = puff.position.z + layerVisual.offsetZ
      smokeSizes[index] = visual.sizeScale * layerVisual.sizeScale * profile.sizeScale
      smokeOpacities[index] = THREE.MathUtils.clamp(visual.opacity * layerVisual.opacityScale * profile.opacityScale, 0, 0.22)
      smokePhases[index] = puff.turbulencePhase + layer * 1.73
      const shade = THREE.MathUtils.clamp(0.48 + puff.opacityScale * 0.08 + puff.sizeScale * 0.035 - layer * 0.025, 0.42, 0.66)
      smokeColors[index * 3] = shade
      smokeColors[index * 3 + 1] = shade
      smokeColors[index * 3 + 2] = shade
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aSmokeSize', new THREE.BufferAttribute(smokeSizes, 1))
  geometry.setAttribute('aSmokeOpacity', new THREE.BufferAttribute(smokeOpacities, 1))
  geometry.setAttribute('aSmokePhase', new THREE.BufferAttribute(smokePhases, 1))
  geometry.setAttribute('color', new THREE.BufferAttribute(smokeColors, 3))
  for (const attribute of Object.values(geometry.attributes)) {
    ;(attribute as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  }
  const smokeTint = SMOKE_BASE_COLOR.clone()
  // 新爆炸照亮附近仍在飘散的旧烟雾。
  for (const cloud of smokeClouds) {
    const light = getSmokeFlashLight(cloud.centerSprite.position.distanceTo(origin))
    if (light <= cloud.flash) continue
    cloud.flash = light
    cloud.flashColor.copy(burstColor)
  }
  const material = new THREE.PointsMaterial({ map: smokeTexture, color: smokeTint, size: isCustom ? 4 : IS_TOUCH_DEVICE ? 15 : 21, vertexColors: true, transparent: true, opacity: IS_TOUCH_DEVICE ? 0.09 : 0.17, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped })
  let smokeShader: SmokeCloud['shader']
  material.onBeforeCompile = shader => {
    const injected = injectSmokeAttributes(shader.vertexShader, shader.fragmentShader)
    shader.vertexShader = injected.vertexShader
    shader.fragmentShader = injected.fragmentShader
    shader.uniforms.uSmokeTime = { value: simulationElapsed }
    smokeShader = shader as unknown as NonNullable<SmokeCloud['shader']>
  }
  material.customProgramCacheKey = () => 'fire-realm-smoke-puff-v10'
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  scene.add(points)
  const centerMaterial = new THREE.SpriteMaterial({ map: smokeTexture, color: burstColor, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped })
  const centerSprite = new THREE.Sprite(centerMaterial)
  centerSprite.position.copy(origin)
  centerSprite.scale.setScalar(2.2)
  centerSprite.renderOrder = 0
  scene.add(centerSprite)
  smokeClouds.push({ points, puffs, profile, centerSprite, centerMaterial, centerAge: 0, centerLife: 0.62, centerBaseScale: 2.2, lightColor: burstColor.clone(), flash: 0, flashColor: new THREE.Color(), lightStrength: (isCustom ? 0.35 : 1) * (cinemaPass.uniforms.uPhoto.value ? 0.35 : 1), shader: smokeShader })
  while (smokeClouds.length > MAX_SMOKE_CLOUDS) {
    const oldest = smokeClouds.shift()!
    scene.remove(oldest.points)
    oldest.points.geometry.dispose()
    ;(oldest.points.material as THREE.Material).dispose()
    scene.remove(oldest.centerSprite)
    oldest.centerMaterial.dispose()
  }
}

/** 爆开瞬间照亮天空；云层的余光比闪光消退得慢。 */
function lightSky(color: THREE.Color, strength: number, origin: THREE.Vector3) {
  const screen = origin.clone().project(camera)
  ;(cinemaPass.uniforms.uBurst.value as THREE.Vector2).set((screen.x + 1) / 2, (screen.y + 1) / 2)
  const previous = cinemaPass.uniforms.uFlash.value as number
  skyFlashColor.lerp(color, previous > 0 ? 0.6 : 1)
  cinemaPass.uniforms.uFlash.value = addSkyFlash(previous, strength)
  const linger = cinemaPass.uniforms.uLinger.value as number
  lingerColor.lerp(color, linger > 0.05 ? 0.6 : 1)
  cinemaPass.uniforms.uLinger.value = Math.min(1, linger + strength)
}

function burst(origin = new THREE.Vector3((random() - 0.5) * 24, 12 + random() * 10, -8 - random() * 24), depth = 0, presetId = selectedPresetId, countOverride?: number, playSound = true, customShape?: DrawingStroke[], sampler?: (index: number, count: number) => GroundSample, colorAt?: (index: number, count: number) => string): boolean {
  if (playSound) playBurstSound(presetId, camera.position.distanceTo(origin))
  // Real-photo backgrounds replace the former synthetic water reflection overlay.

  const preset = getFireworkPreset(presetId)
  if (preset.pattern === 'rainbow-cloud') {
    const low = quality === '省电'
    const full = quality === '极致'
    const count = IS_TOUCH_DEVICE ? (low ? 40 : full ? 90 : 60) : (low ? 70 : full ? 170 : 120)
    const strands = low ? 6 : IS_TOUCH_DEVICE ? 7 : 13
    // 花带按当前画面宽度铺开，手机竖屏和电脑宽屏都能铺满。
    const visibleWidth = 2 * camera.position.distanceTo(new THREE.Vector3(0, 15, -12)) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect
    const center = new THREE.Vector3(0, liftedHeight(15, -12, 0.73), -12)
    plumes.launch(center, count, Math.min(42, visibleWidth * 0.66), strands, random)
    lightSky(new THREE.Color(PLUME_COLORS[7]), 0.3, center)
    return true
  }
  const renderProfile = getCurrentRenderProfile()
  const burstEffects = getVisualEffectsProfile(quality, IS_TOUCH_DEVICE, renderProfile.tier)
  const toneMapped = !burstEffects.bloomEnabled
  const baseCount = getBurstTargetParticleCount(quality, IS_TOUCH_DEVICE, renderProfile.tier)
  // 组合烟花有 10 发，单发用较少星体，保证整组都能在粒子上限内开花。
  let requestedCount = countOverride ?? (preset.launchMode === 'cake' && !customShape?.length ? Math.round(baseCount * 0.14) : customShape?.length ? (quality === '省电' ? 220 : quality === '均衡' ? 380 : 620) : getFireworkBurstParticleCount(preset.id, preset.pattern, baseCount, depth))
  if (countOverride === undefined && !customShape?.length) requestedCount = Math.round(requestedCount * (getShellLook(preset.id)?.density ?? 1))
  const count = getAllowedParticleCount(requestedCount, particles.length, getParticleLimit())
  if (count === 0) return false
  // Multi-break is a shell-level delayed second burst, not dozens of unrelated
  // per-star splits. Reserve a bounded secondary burst at the same break center.
  if (depth === 0 && preset.pattern === 'multi-break' && pendingBursts.length < MAX_PENDING_BURSTS) {
    const secondaryCount = Math.round(baseCount * 0.58)
    pendingBursts.push({
      delay: MULTI_BREAK_SECONDARY_DELAY,
      origin: origin.clone().add(new THREE.Vector3(...getMultiBreakSecondaryOffset(random(), random(), random()))),
      presetId,
      count: secondaryCount,
    })
  }
  const shell = customShape?.length || colorAt ? undefined : getShellLook(preset.id)
  const shot = shellShots.get(preset.id) ?? 0
  if (shell && depth === 0) shellShots.set(preset.id, shot + 1)
  // 用户选了色板颜色时，未固定颜色的烟花改用所选颜色。
  const ownColors = shell && (preset.color !== undefined || selectedColor === AUTO_COLOR)
  const color = new THREE.Color(ownColors ? getStarColor(shell, 1, 0, shot) : (customShape?.length ? undefined : preset.color) ?? tint())
  const stageRect = stage.getBoundingClientRect()
  const customSamples = customShape?.length ? createCustomFireworkPoints(customShape, count, stageRect.width / Math.max(1, stageRect.height)) : undefined
  const isCustomBurst = Boolean(customSamples?.length)
  if (customShape?.length) {
    stage.dataset.customBurstCount = String(Number(stage.dataset.customBurstCount ?? 0) + (isCustomBurst ? 1 : 0))
    stage.dataset.customBurstSamples = String(customSamples?.length ?? 0)
  }
  const group = new THREE.Group()
  scene.add(group)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  // 每个粒子保留 10 个轨迹点，长尾烟花降低采样频率以保留更长的运动轨迹。
  const trailPositions = new Float32Array(count * TRAIL_SEGMENT_COUNT * 12 * 3)
  const trailColors = new Float32Array(count * TRAIL_SEGMENT_COUNT * 12 * 3)
  const lineTrailPositions = new Float32Array(count * TRAIL_SEGMENT_COUNT * 2 * 3)
  const lineTrailColors = new Float32Array(count * TRAIL_SEGMENT_COUNT * 2 * 3)
  for (let i = 0; i < count * TRAIL_SEGMENT_COUNT * 12; i++) trailPositions[i * 3 + 1] = -10000
  for (let i = 0; i < count * TRAIL_SEGMENT_COUNT * 2; i++) lineTrailPositions[i * 3 + 1] = -10000

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const starSizes = new Float32Array(count)
  // 图案弹星体少、尾迹短，星点放大些轮廓才清楚。
  const sizeBoost = preset.pattern === 'heart' || preset.pattern === 'star' || preset.pattern === 'smiley' ? 1.7 : 1
  for (let i = 0; i < count; i++) starSizes[i] = getFireworkStarSizeScale(random()) * sizeBoost
  geometry.setAttribute('aSparkSize', new THREE.BufferAttribute(starSizes, 1))
  ;(geometry.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  ;(geometry.attributes.color as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  ;(geometry.attributes.aSparkSize as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  const sparkTexture = getSparkTexture()
  // 双层星点：外围光晕负责柔和扩散，内层燃烧核心保持清晰亮度。
  // 两层共享动态几何数据，避免每帧重复写入两份 position/color buffer。
  const haloMaterial = new THREE.PointsMaterial({
    map: sparkTexture,
    alphaTest: 0.003,
    size: quality === '极致' ? 3.4 : IS_TOUCH_DEVICE ? 2.2 : 3,
    vertexColors: true,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    toneMapped,
  })
  haloMaterial.onBeforeCompile = shader => {
    shader.vertexShader = injectSparkSizeAttribute(shader.vertexShader)
  }
  const halo = new THREE.Points(geometry, haloMaterial)
  halo.frustumCulled = false
  halo.renderOrder = -1
  halo.visible = !colorAt

  const material = new THREE.PointsMaterial({
    map: sparkTexture,
    alphaTest: 0.02,
    size: quality === '极致' ? 0.85 : 0.75,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    toneMapped,
  })
  material.onBeforeCompile = shader => {
    shader.vertexShader = injectSparkSizeAttribute(shader.vertexShader)
  }
  const cloud = new THREE.Points(geometry, material)
  cloud.frustumCulled = false
  cloud.renderOrder = 1
  group.add(cloud)

  const trailGeometry = new THREE.BufferGeometry()
  trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3))
  trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColors, 3))
  ;(trailGeometry.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  ;(trailGeometry.attributes.color as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  const trailMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped })
  const trailCloud = new THREE.Mesh(trailGeometry, trailMaterial)
  trailCloud.frustumCulled = false
  const ribbonTrailsEnabled = burstEffects.ribbonTrails
  trailCloud.visible = ribbonTrailsEnabled
  group.add(trailCloud)
  const lineGeometry = new THREE.BufferGeometry()
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(lineTrailPositions, 3))
  lineGeometry.setAttribute('color', new THREE.BufferAttribute(lineTrailColors, 3))
  ;(lineGeometry.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  ;(lineGeometry.attributes.color as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  const lineMaterial = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.50, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped })
  const lineCloud = new THREE.LineSegments(lineGeometry, lineMaterial)
  lineCloud.frustumCulled = false
  lineCloud.visible = !ribbonTrailsEnabled
  group.add(halo)
  group.add(lineCloud)

  const particleColors: THREE.Color[] = []
  // 花心：每五颗星里有一颗飞得近、颜色不同，和外层同时开出两层。
  const coreColor = ownColors && depth === 0 && !sampler ? shell.core : undefined
  const isCore = (i: number) => coreColor !== undefined && i % 5 === 0
  const coreLook = shell && { ...shell, change: undefined }
  const directions: THREE.Vector3[] = []
  for (let i = 0; i < count; i++) {
    const sample = getFireworkDirection(preset.pattern, i, count, random(), random(), depth)
    const drawn = customSamples?.[i]
    // 手绘/文字坐标本身就是轮廓位置；不能 normalize，否则会抹掉
    // 每个采样点到中心的距离，把文字和图案压成近似圆形。
    const d = drawn
      ? new THREE.Vector3(drawn[0], drawn[1], 0)
      : new THREE.Vector3(...sample.direction).multiplyScalar(sample.speedScale)
    if (isCore(i)) d.multiplyScalar(0.42)
    directions.push(d)
    const pistilCoreCount = Math.max(1, Math.round(count * 0.3))
    const c = ownColors
      ? new THREE.Color(getStarColor(shell, d.length(), random(), shot))
      : preset.pattern === 'pistil' && i < pistilCoreCount
        ? new THREE.Color('#fff5d6').lerp(color, 0.15)
        : preset.pattern === 'glitter'
          ? color.clone().lerp(new THREE.Color('#f4f8ff'), 0.45 + random() * 0.35)
          : color.clone().lerp(new THREE.Color('#fff0cf'), random() * 0.28)
    if (colorAt) c.set(colorAt(i, count))
    if (isCore(i)) c.set(coreColor!)
    particleColors.push(c)
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b
  }
  geometry.attributes.color.needsUpdate = true
  const speed = (8.5 + power * 4.5) * preset.speedScale
  for (let i = 0; i < count; i++) {
    const d = directions[i]
    const velocityVariation = isCustomBurst
      ? 0.985 + random() * 0.03
      : getFireworkVelocityVariation(preset.pattern, random(), random())
    const velocity = d.multiplyScalar(speed * (depth > 0 ? 0.5 : 1) * velocityVariation)
    const maxLife = isCustomBurst || colorAt ? 2.8 + random() * 0.12 : getFireworkParticleLifetime(preset.pattern, depth, random(), preset.lifeScale)
    const position = origin.clone()
    const sample = sampler?.(i, count)
    if (sample) {
      position.add(new THREE.Vector3(...sample.offset))
      velocity.set(...sample.velocity)
      // 手绘图案略微打散，读起来是一颗颗星，而不是一根灯管。
      if (colorAt) {
        velocity.multiplyScalar(0.975 + random() * 0.05)
        position.x += (random() - 0.5) * 0.3
        position.y += (random() - 0.5) * 0.3
      }
    }
    particles.push({ position, velocity, life: maxLife, color: particleColors[i], group, index: i, flickerId: nextParticleFlickerId++, trail: Array.from({ length: TRAIL_POINT_COUNT }, () => new THREE.Vector3()), trailCursor: 0, trailCount: 0, trailAccumulator: 0, depth, hasSplit: false, presetId: preset.id, pattern: preset.pattern, age: 0, maxLife, trailScale: shell ? Math.max(shell.tail, MIN_STREAK) : preset.trailScale, look: isCore(i) ? coreLook : shell, displayColor: particleColors[i].clone(), custom: isCustomBurst, drawn: Boolean(colorAt), baseSizeScale: starSizes[i] * (shell ? shell.size * HEAD_SCALE : 1) * (colorAt ? 1.25 : 1) })
  }
  groupParticleCounts.set(group, count)
  // 将爆炸星点投射成水面上的短暂倒影：沿观察者方向拉伸、轻微扰动并快速衰减。
  // 倒影与真实粒子分离管理，限制数量，避免长期演出造成显存累积。
  // 照片和电影水面场景不画这层假倒影（在照片上会变成彩色方块）。
  if (viewingMode && !cinemaPass.enabled && depth === 0 && (!sampler || colorAt)) {
    const reflected = particles.slice(-count)
    const stride = Math.max(1, Math.ceil(reflected.length / 150))
    const linePositions: number[] = []
    const lineColors: number[] = []
    for (let i = 0; i < reflected.length; i += stride) {
      const particle = reflected[i]
      const dx = particle.velocity.x * 0.055
      const dz = particle.velocity.z * 0.055
      const x = origin.x + dx
      const startZ = origin.z + 0.45 + Math.abs(particle.velocity.y) * 0.012
      const length = Math.min(5.2, 1.0 + Math.max(0, origin.y + 14) * 0.085 + random() * 0.9)
      const bend = (random() - 0.5) * 0.10
      const color = particle.displayColor
      const points = [
        [x, 0, startZ],
        [x + bend, 0, startZ + length * 0.46],
        [x + bend * 0.55 + dx * 0.12, 0, startZ + length],
      ]
      for (let p = 0; p < points.length - 1; p++) {
        linePositions.push(...points[p], ...points[p + 1])
        lineColors.push(color.r, color.g, color.b, color.r, color.g, color.b)
      }
    }
    const reflectionGeometry = new THREE.BufferGeometry()
    reflectionGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3))
    reflectionGeometry.setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3))
    const reflectionMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.085,
      blending: THREE.NormalBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped,
    })
    const reflectionObject = new THREE.LineSegments(reflectionGeometry, reflectionMaterial)
    reflectionObject.position.y = -14.66
    reflectionObject.renderOrder = -3
    reflectionObject.frustumCulled = false
    scene.add(reflectionObject)
    waterReflections.push({ object: reflectionObject, age: 0, life: 1.25 })
    while (waterReflections.length > MAX_WATER_REFLECTIONS) {
      const oldest = waterReflections.shift()!
      scene.remove(oldest.object)
      oldest.object.geometry.dispose()
      ;(oldest.object.material as THREE.Material).dispose()
    }
  }
  // 空中礼花弹留下轻微、缓慢上升的烟雾；地面喷泉和子爆裂不重复堆烟。
  // 组合烟花连发很多颗，每三发才留一团烟、闪光也更弱，避免糊成一片白。
  const volley = preset.launchMode === 'cake' || preset.launchMode === 'roman-candle'
  if (depth === 0 && preset.pattern !== 'fountain' && !colorAt && (!volley || shot % 3 === 0)) createSmokeCloud(origin, color, isCustomBurst)
  if (depth === 0 && preset.pattern !== 'fountain') {
    lightSky(color, isCustomBurst || colorAt ? 0.2 : preset.pattern === 'salute' ? 0.85 : volley ? 0.16 : 0.5, origin)
  }
  // Emissive star points are unlit; render an actual additive sprite instead of an ineffective PointLight.
  if (!isCustomBurst && !sampler) {
    const material = new THREE.SpriteMaterial({
      map: burstFlashTexture,
      color,
      transparent: true,
      opacity: preset.pattern === 'salute' ? 0.5 : 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped,
    })
    const sprite = new THREE.Sprite(material)
    sprite.position.copy(origin)
    const flashSize = preset.pattern === 'salute' ? 6 : 2.4
    sprite.scale.setScalar(flashSize)
    sprite.renderOrder = 4
    scene.add(sprite)
    burstFlashes.push({ sprite, material, age: 0, life: 0.24, baseScale: flashSize, intensityScale: preset.pattern === 'salute' ? 1 : 0.45 })
    const haloMaterial = new THREE.SpriteMaterial({
      map: burstFlashTexture,
      color,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped,
    })
    const haloSprite = new THREE.Sprite(haloMaterial)
    haloSprite.position.copy(origin)
    haloSprite.scale.setScalar(8)
    haloSprite.renderOrder = 2
    scene.add(haloSprite)
    burstFlashes.push({ sprite: haloSprite, material: haloMaterial, age: 0, life: 0.42, baseScale: 8, intensityScale: 0.14 })
    while (burstFlashes.length > MAX_BURST_FLASHES) {
      const oldest = burstFlashes.shift()!
      scene.remove(oldest.sprite)
      oldest.material.dispose()
    }
  }
  return true
}

function spawnRocket(target: THREE.Vector3, presetId: string, launchVelocity?: THREE.Vector3, customShape?: DrawingStroke[]) {
  if (!isFiniteVector3(target)) return false
  const rocketEffects = getVisualEffectsProfile(quality, IS_TOUCH_DEVICE, getCurrentRenderProfile().tier)
  const toneMapped = !rocketEffects.bloomEnabled
  if (rockets.length >= MAX_ACTIVE_ROCKETS || particles.length >= getParticleLimit() * 0.88) return false
  const spiral = Boolean(getFireworkPreset(presetId).spiral)
  playRocketLaunchSound(spiral)
  const start = target.clone(); start.y = -14
  const group = new THREE.Group()
  const presetColor = new THREE.Color((customShape?.length ? undefined : getFireworkPreset(presetId).color) ?? (selectedColor === AUTO_COLOR ? getShellLook(presetId)?.palette[0] ?? tint() : selectedColor))
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: presetColor, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped }))
  group.add(head)
  const trailGeometry = new THREE.BufferGeometry()
  trailGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((spiral ? 40 : 8) * 3), 3))
  const trail = new THREE.Line(trailGeometry, new THREE.LineBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped }))
  group.add(trail)
  scene.add(group)
  const velocity = launchVelocity?.clone() ?? new THREE.Vector3((random() - 0.5) * 0.7, getRocketLaunchSpeed(start.y, target.y) * (0.98 + random() * 0.04), (random() - 0.5) * 0.7)
  const history = Array.from({ length: spiral ? 40 : 8 }, () => start.clone())
  group.position.copy(start)
  rockets.push({ group, position: start, velocity, trail: history, age: 0, presetId, customShape: customShape ? cloneDrawing(customShape) : undefined })
  return true
}

/** 竖屏时收窄水平发射范围，避免烟花飞出画面。 */
function getHorizontalSpread() {
  return THREE.MathUtils.clamp(camera.aspect / 1.6, 0.3, 1)
}

/** 画面上某个高度（从底部算起 0 到 1）在纵深 z 处对应的世界高度。 */
function worldHeightAt(fraction: number, z: number) {
  camera.updateMatrixWorld()
  raycaster.setFromCamera(pointer.set(0, fraction * 2 - 1), camera)
  const { origin, direction } = raycaster.ray
  const y = origin.y + direction.y * ((z - origin.z) / direction.z)
  return Number.isFinite(y) ? y : -Infinity
}

/** 按“烟花高度”设置抬高或降低绽放点；抬高时最多到画面的 top 处，避免飞出屏幕。 */
function liftedHeight(base: number, z: number, top: number) {
  if (burstLift <= 0) return base + burstLift
  return Math.max(base, Math.min(base + burstLift, worldHeightAt(top, z)))
}

/** 地面烟花的落脚高度：不低于 lowest，并保证底座不被底部按钮挡住。 */
function groundLevel(z: number, lowest: number) {
  const canvasRect = renderer.domElement.getBoundingClientRect()
  const bar = document.querySelector('#stage-toolbar')?.getBoundingClientRect()
  if (!bar?.height || !canvasRect.height) return lowest
  // 工具条上方还有提示条和画笔按钮，所以多留 100 像素。
  const clearY = bar.top - canvasRect.top - 100
  camera.updateMatrixWorld()
  raycaster.setFromCamera(pointer.set(0, 1 - (2 * clearY) / canvasRect.height), camera)
  const { origin, direction } = raycaster.ray
  const y = origin.y + direction.y * ((z - origin.z) / direction.z)
  return Number.isFinite(y) ? THREE.MathUtils.clamp(y, lowest, lowest + 8) : lowest
}

function defaultTarget() {
  const x = (random() - 0.5) * 24 * getHorizontalSpread()
  const z = -12 - random() * 16
  return new THREE.Vector3(x, liftedHeight(14, z, 0.8), z)
}

function launchSelected(target = defaultTarget()) {
  const preset = getFireworkPreset(selectedPresetId)
  if (preset.launchMode === 'rocket') {
    spawnRocket(target, preset.id)
  } else if (preset.launchMode === 'roman-candle') {
    if (pendingLaunches.length + 5 > MAX_PENDING_LAUNCHES) return
    for (let i = 0; i < 5; i++) pendingLaunches.push({ delay: i * 0.34, target: target.clone().add(new THREE.Vector3((i - 2) * 4.2 * getHorizontalSpread(), (i % 2) * 2.5 - 1, 0)), presetId: preset.id })
  } else if (preset.launchMode === 'cake') {
    const shots = getCakeShots(preset.formation ?? 'straight')
    if (pendingLaunches.length + shots.length > MAX_PENDING_LAUNCHES) return
    for (const shot of shots) pendingLaunches.push({ delay: shot.delay, target: target.clone().add(new THREE.Vector3(shot.offsetX * getHorizontalSpread(), 0, 0)), presetId: preset.id, velocityX: shot.velocityX * getHorizontalSpread() })
  } else if (preset.launchMode === 'mine') {
    const ground = target.clone(); ground.y = groundLevel(ground.z, -14)
    burst(ground, 0, preset.id)
  } else if (preset.launchMode === 'ground' && preset.groundEffect) {
    if (fountainEmitters.length >= MAX_FOUNTAIN_EMITTERS) return
    const config = GROUND_EFFECTS[preset.groundEffect]
    const position = new THREE.Vector3(preset.groundEffect === 'waterfall' ? 0 : target.x * 0.6, config.height + (1 - getHorizontalSpread()) * 4, config.depth)
    if (preset.groundEffect === 'spinner') position.y = groundLevel(position.z, position.y) + 1.5
    fountainEmitters.push({ position, remaining: config.duration, accumulator: config.interval, presetId: preset.id, effect: preset.groundEffect, elapsed: 0 })
  } else if (preset.launchMode === 'fountain') {
    if (fountainEmitters.length >= MAX_FOUNTAIN_EMITTERS) return
    const ground = target.clone(); ground.y = groundLevel(ground.z, -14)
    fountainEmitters.push({ position: ground, remaining: 2.8, accumulator: 0, presetId: preset.id, elapsed: 0 })
  } else {
    // 普通空中礼花弹也必须先从地面升空，再在目标高度绽放。
    spawnRocket(target, preset.id)
  }
}

function launchShow() {
  if (showRunning || rockets.length >= MAX_ACTIVE_ROCKETS - 4 || particles.length >= getParticleLimit() * 0.72) return
  const plan = getShowPlan((document.querySelector<HTMLSelectElement>('#show-plan')?.value) || 'fan')
  random = createSeededRandom(`fire-realm:${plan.id}:v1`)
  showQueue.length = 0
  showElapsed = 0
  for (const cue of plan.cues) {
    for (const launch of cue.launches) showQueue.push({ at: cue.at, launch })
  }
  showQueue.sort((a, b) => a.at - b.at)
  showRunning = showQueue.length > 0
  if (showRunning) beginFireworkSession('show', [], plan.id)
  auto = false
  const autoButton = document.querySelector<HTMLButtonElement>('#auto')
  if (autoButton) { autoButton.textContent = '演示'; autoButton.classList.remove('active') }
}

/** 把手画的图案送上夜空：在画的位置、按画的大小绽放。 */
function launchSketch(strokes: SketchStroke[]) {
  if (rockets.length >= MAX_ACTIVE_ROCKETS || particles.length >= getParticleLimit() * 0.88) return false
  const art = buildSketch(strokes, quality === '省电' ? 200 : quality === '均衡' ? 380 : 560)
  if (!art) return false
  const rect = renderer.domElement.getBoundingClientRect()
  pointer.set((art.centerX / rect.width) * 2 - 1, -(art.centerY / rect.height) * 2 + 1)
  raycaster.setFromCamera(pointer, camera)
  const forward = camera.getWorldDirection(new THREE.Vector3())
  const depth = 46
  const to = raycaster.ray.at(depth / raycaster.ray.direction.dot(forward), new THREE.Vector3())
  const worldPerPixel = (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / rect.height
  const worldRadius = THREE.MathUtils.clamp(art.radius * worldPerPixel, 1.5, 20)
  const from = new THREE.Vector3(to.x, Math.min(-14, to.y - 8), to.z)
  if (!spawnRocket(to, 'smiley', new THREE.Vector3())) return false
  const rocket = rockets[rockets.length - 1]
  rocket.sketch = { art, from, to, worldRadius }
  rocket.position.copy(from)
  rocket.trail.forEach(point => point.copy(from))
  ;((rocket.group.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(art.stars[0].color)
  return true
}

function burstSketch({ art, to, worldRadius }: SketchRise) {
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
  const star = (i: number, count: number) => art.stars[Math.floor((i * art.stars.length) / count)]
  stage.dataset.sketchBurstCount = String(Number(stage.dataset.sketchBurstCount ?? 0) + 1)
  burst(to.clone(), 0, 'smiley', art.stars.length, true, undefined, (i, count) => {
    const { x, y } = star(i, count)
    const radius = Math.hypot(x, y)
    const speed = radius > 0 ? getSpeedForDistance(radius * worldRadius) / radius : 0
    const velocity = right.clone().multiplyScalar(x * speed).addScaledVector(up, y * speed)
    return { offset: [0, 0, 0], velocity: [velocity.x, velocity.y, velocity.z] }
  }, (i, count) => star(i, count).color)
}

setupSketchMode(stage, {
  onEnter: () => {
    // 连续作画时不弹出“作品已留存”，避免打断。
    if (fireworkSession && !sessionFinished) resetFireworkSession()
    hideResultChip()
    document.querySelector<HTMLElement>('#firework-result')!.hidden = true
    if (drawingMode) setDrawingMode(false)
    // 画画时工具栏是隐藏的，先解除暂停和自动演示。
    if (paused) document.querySelector<HTMLButtonElement>('#pause')!.click()
    if (auto) document.querySelector<HTMLButtonElement>('#auto')!.click()
  },
  onLaunch: strokes => { unlockAudio(); return launchSketch(strokes) },
})

function launchAt(clientX: number, clientY: number) {
  const rect = renderer.domElement.getBoundingClientRect()
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(pointer, camera)
  const target = new THREE.Vector3()
  if (raycaster.ray.intersectPlane(launchPlane, target)) {
    target.y = THREE.MathUtils.clamp(target.y, 8, 26)
    target.x = THREE.MathUtils.clamp(target.x, -28, 28)
    launchSelected(target)
  } else launchSelected()
  if (hasActiveFireworkObjects()) beginFireworkSession('single')
}

let previousStageWidth = 0
let previousStageHeight = 0
let previousRenderPixelRatio = 0
const backdropDirectionScratch = new THREE.Vector3()
const backdropCenterScratch = new THREE.Vector3()
function updateBackdrop() {
  const distance = 180
  const viewHeight = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))
  const viewWidth = viewHeight * camera.aspect
  const direction = camera.getWorldDirection(backdropDirectionScratch)
  const center = backdropCenterScratch.copy(camera.position).addScaledVector(direction, distance)
  viewingBackdrop.position.copy(center)
  viewingBackdrop.quaternion.copy(camera.quaternion)
  viewingBackdrop.scale.set(viewWidth, viewHeight, 1)
  backgroundOverlay.position.copy(center).addScaledVector(direction, 0.12)
  backgroundOverlay.quaternion.copy(camera.quaternion)
  backgroundOverlay.scale.set(viewWidth, viewHeight, 1)
}
function resize() {
  const w = Math.max(1, stage.clientWidth)
  const h = Math.max(1, stage.clientHeight)
  if (w <= 1 || h <= 1) return
  const dimensionsChanged = w !== previousStageWidth || h !== previousStageHeight
  const profile = getCurrentRenderProfile()
  const renderPixelRatio = adaptivePixelRatio === null ? profile.pixelRatio : Math.min(profile.pixelRatio, adaptivePixelRatio)
  if (dimensionsChanged) {
    if (activeBackgroundTexture) fitBackgroundTexture(activeBackgroundTexture)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    composer.setSize(w, h)
    previousStageWidth = w
    previousStageHeight = h
  }
  if (Math.abs(renderPixelRatio - previousRenderPixelRatio) >= 0.01) {
    renderer.setPixelRatio(renderPixelRatio)
    composer.setPixelRatio(renderPixelRatio)
    previousRenderPixelRatio = renderPixelRatio
  }
  configureVisualPipeline(w, h)
  updateBackdrop()
  stage.dataset.renderTier = profile.tier
  stage.dataset.renderPixelRatio = String(renderPixelRatio)
  stage.dataset.particleLimit = String(profile.particleLimit)
}
let resizeFramePending = false
new ResizeObserver(() => {
  if (resizeFramePending) return
  resizeFramePending = true
  requestAnimationFrame(() => { resizeFramePending = false; resize() })
}).observe(stage)
resize()

const SIMULATION_STEP_SECONDS = 1 / 120
const MOBILE_MAX_STEP_SECONDS = 1 / 50
// 手机掉帧时宁可略微放慢，也不一帧补算几十步（越补越卡）。
const MAX_FRAME_DELTA_SECONDS = IS_TOUCH_DEVICE ? 0.08 : 0.25
let simulationAccumulator = 0
let simulationElapsed = 0
let ratioResizePending = false
const pinnedPrograms = new WeakSet<object>()

function animate() {
  requestAnimationFrame(animate)
  if (ratioResizePending) {
    ratioResizePending = false
    resize()
  }
  const frameDelta = Math.min(clock.getDelta(), MAX_FRAME_DELTA_SECONDS)
  if (!paused) simulationAccumulator += frameDelta
  if (!paused) {
    persistencePass.damp = Math.exp(-frameDelta / PERSISTENCE_SECONDS)
    // 电脑按固定步长模拟。手机每帧按实际经过的时间算一次（低于 50 帧时拆成几步），
    // 计算量约减半，也不会因为步长与屏幕刷新对不齐而一顿一顿。
    const step = IS_TOUCH_DEVICE
      ? simulationAccumulator / Math.max(1, Math.ceil(simulationAccumulator / MOBILE_MAX_STEP_SECONDS - 1e-3))
      : SIMULATION_STEP_SECONDS
    while (step > 0 && simulationAccumulator >= step - 1e-9) {
      const dt = step
      simulationAccumulator -= step
      simulationElapsed += dt
      // 一帧内可能模拟多步，但屏幕只显示最后一步：图形数据只在最后一步写入。
      const writeGeometry = simulationAccumulator < step - 1e-9
      plumes.step(dt)
      sparks.step(dt)
      if (cinemaPass.uniforms.uLinger.value > 0) cinemaPass.uniforms.uLinger.value *= Math.exp(-dt / 1.5)
      const occupancy = Math.min(1, (particles.length + rockets.length * 100 + pendingLaunches.length * 100 + pendingBursts.length * 90 + fountainEmitters.length * 120 + showQueue.length * 90) / getParticleLimit())
    const launchInterval = (quality === '极致' ? 0.8 : 1.15) * (1 + Math.min(occupancy, 1) * 2)
    if (auto && !showRunning && occupancy < 0.92 && simulationElapsed - lastLaunch > launchInterval) {
      launchSelected()
      lastLaunch = simulationElapsed
    }
    if (showRunning) {
      showElapsed += dt
      while (showQueue.length && showQueue[0].at <= showElapsed) {
        const item = showQueue.shift()!
        const launch = item.launch
        const launchTarget = new THREE.Vector3(launch.x, liftedHeight(8, launch.z, 0.8), launch.z)
        const launchStartY = -14
        const velocity = new THREE.Vector3(launch.vx, getRocketLaunchSpeed(launchStartY, launchTarget.y), launch.vz)
        spawnRocket(launchTarget.clone(), launch.presetId, velocity)
      }
      if (showQueue.length === 0) showRunning = false
    }
    for (let i = fountainEmitters.length - 1; i >= 0; i--) {
      const emitter = fountainEmitters[i]
      emitter.remaining -= dt
      emitter.accumulator += dt
      emitter.elapsed += dt
      const effect = emitter.effect
      if (effect === 'waterfall' && emitter.remaining > 0) {
        const half = 23 * getHorizontalSpread()
        const { x, y, z } = emitter.position
        // 悬挂的药线与倾泻而下的银色火花。
        for (let n = sparkCount(420, dt); n > 0; n--) {
          emitSpark(x + (Math.random() * 2 - 1) * half, y, z, (Math.random() - 0.5) * 0.8, -1 - Math.random() * 5, 0, 1.2 + Math.random() * 1.8, [1, 1.1, 1.4], 6, 0.5, 0.12)
        }
        for (let n = sparkCount(220, dt); n > 0; n--) {
          emitSpark(x + (Math.random() * 2 - 1) * half, y + (Math.random() - 0.5) * 0.3, z, 0, 0, 0, 0.12, [1.8, 1.7, 1.5], 0, 0)
        }
      }
      if (effect === 'sparkler' && emitter.remaining > 0) {
        const { x, y, z } = emitter.position
        // 手持细棒、灼热的火芯与分叉的短火星。
        emitSpark(x, y, z, 2, 9, 0, 0.02, [0.8, 0.52, 0.3], 0, 0, 1)
        for (let n = sparkCount(90, dt); n > 0; n--) {
          emitSpark(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.4, z, 0, 0, 0, 0.06, [2.4, 2, 1.4], 0, 0)
        }
        for (let n = sparkCount(380, dt); n > 0; n--) {
          const angle = Math.random() * Math.PI * 2
          const speed = 9 + Math.random() * 30
          emitSpark(x, y, z, Math.cos(angle) * speed, Math.sin(angle) * speed, (Math.random() - 0.5) * speed * 0.4, 0.07 + Math.random() * 0.22, [1.8, 1.35, 0.75], 4, 4, 0.06)
        }
      }
      if (effect) {
        const config = GROUND_EFFECTS[effect]
        while (emitter.accumulator >= config.interval && emitter.remaining > 0) {
          const spread = effect === 'waterfall' ? getHorizontalSpread() : 1
          // 手机等粒子上限较低的设备按比例减少，避免火帘断断续续。
          burst(emitter.position, 0, emitter.presetId, Math.max(8, Math.round(config.count * Math.min(1, getParticleLimit() / 1500))), false, undefined, (index, count) => {
            const sample = sampleGroundEffect(effect, index, count, emitter.elapsed, random)
            sample.offset[0] *= spread
            // 竖屏时缩小贴地与转轮类，避免超出画面。
            if (effect !== 'waterfall') {
              const fit = 0.6 + 0.4 * getHorizontalSpread()
              sample.offset = [sample.offset[0] * fit, sample.offset[1] * fit, sample.offset[2] * fit]
              sample.velocity = [sample.velocity[0] * fit, sample.velocity[1] * fit, sample.velocity[2] * fit]
            }
            return sample
          })
          emitter.accumulator -= config.interval
        }
      }
      while (!effect && emitter.accumulator >= 0.14 && emitter.remaining > 0) {
        burst(emitter.position, 0, emitter.presetId, 26, false)
        emitter.accumulator -= 0.14
      }
      if (emitter.remaining <= 0) fountainEmitters.splice(i, 1)
    }
    for (let i = pendingBursts.length - 1; i >= 0; i--) {
      const pending = pendingBursts[i]
      pending.delay -= dt
      if (pending.delay <= 0) {
        burst(pending.origin, 1, pending.presetId, pending.count, false)
        pendingBursts.splice(i, 1)
      }
    }
    for (let i = pendingLaunches.length - 1; i >= 0; i--) {
      const pending = pendingLaunches[i]
      pending.delay -= dt
      if (pending.delay <= 0) { const velocity = pending.velocityX === undefined ? undefined : new THREE.Vector3(pending.velocityX, getRocketLaunchSpeed(-14, pending.target.y), 0)
        spawnRocket(pending.target, pending.presetId, velocity); pendingLaunches.splice(i, 1) }
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const rocket = rockets[i]
      rocket.age = safeFinite(rocket.age + dt, 4.1)
      let reachedApogee: boolean
      if (rocket.sketch) {
        // 画的图案要立刻看到：固定 0.8 秒升到画的位置。
        const t = Math.min(1, rocket.age / 0.8)
        rocket.position.lerpVectors(rocket.sketch.from, rocket.sketch.to, 1 - (1 - t) ** 2)
        reachedApogee = t >= 1
      } else reachedApogee = stepRocket(rocket.position, rocket.velocity, dt)
      if (!isFiniteVector3(rocket.position) || !isFiniteVector3(rocket.velocity) || rocket.position.y < -1000) {
        rocket.group.traverse(object => {
          if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
            object.geometry.dispose()
            const material = object.material
            if (Array.isArray(material)) material.forEach(item => item.dispose())
            else material.dispose()
          }
        })
        scene.remove(rocket.group)
        rockets.splice(i, 1)
        continue
      }
      // 旋转类只改变看到的位置，飞行轨道和爆点仍按直线计算。
      const shown = rocket.position.clone()
      if (getFireworkPreset(rocket.presetId).spiral) {
        const radius = Math.min(1, rocket.age * 2) * 0.9
        shown.x += Math.cos(rocket.age * 30) * radius
        shown.z += Math.sin(rocket.age * 30) * radius
      }
      rocket.trail.shift(); rocket.trail.push(shown.clone())
      // 照片背景：尾焰升到设定高度以上才出现，像是从山或楼后面打上来的。
      rocket.group.visible = !cinemaPass.uniforms.uPhoto.value || tailStart <= 0 || shown.y >= worldHeightAt(tailStart, shown.z)
      // 升空尾焰：不断抛落会闪烁的金色火花。
      const previous = rocket.group.position
      for (let n = rocket.group.visible ? sparkCount(150, dt) : 0; n > 0; n--) {
        const along = Math.random()
        emitSpark(shown.x + (previous.x - shown.x) * along, shown.y + (previous.y - shown.y) * along, shown.z,
          (Math.random() - 0.5) * 2.2, -1 - Math.random() * 4, (Math.random() - 0.5) * 1.5,
          0.35 + Math.random() * 0.8, [1.5, 0.95, 0.42], 5, 1.8)
      }
      rocket.group.position.copy(shown)
      const trail = rocket.group.children[1] as THREE.Line
      const attr = trail.geometry.attributes.position as THREE.BufferAttribute
      for (let j = 0; j < rocket.trail.length; j++) {
        const point = rocket.trail[j].clone().sub(shown)
        attr.setXYZ(j, point.x, point.y, point.z)
      }
      attr.needsUpdate = true
      if (reachedApogee || rocket.age > 4) {
        const burstPosition = rocket.position.clone()
        rocket.group.traverse(object => {
          if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
            object.geometry.dispose()
            const material = object.material
            if (Array.isArray(material)) material.forEach(item => item.dispose())
            else material.dispose()
          }
        })
        scene.remove(rocket.group)
        rockets.splice(i, 1)
        if (rocket.sketch) burstSketch(rocket.sketch)
        else burst(burstPosition, 0, rocket.presetId, undefined, true, rocket.customShape)
      }
    }
    for (let i = smokeClouds.length - 1; i >= 0; i--) {
      const cloud = smokeClouds[i]
      let aliveCount = 0
      cloud.centerAge = safeFinite(cloud.centerAge + dt, cloud.centerLife)
      const centerVisual = getSmokeSpriteVisual(cloud.centerAge, cloud.centerLife, cloud.centerBaseScale)
      cloud.centerSprite.scale.setScalar(safeFinite(centerVisual.scale, 0))
      cloud.centerMaterial.opacity = THREE.MathUtils.clamp(safeFinite(centerVisual.opacity), 0, 0.12)
      if (cloud.centerAge >= cloud.centerLife) {
        scene.remove(cloud.centerSprite)
        cloud.centerMaterial.dispose()
      }
      if (cloud.shader) cloud.shader.uniforms.uSmokeTime.value = simulationElapsed
      const positionAttr = cloud.points.geometry.attributes.position as THREE.BufferAttribute
      const sizeAttr = cloud.points.geometry.attributes.aSmokeSize as THREE.BufferAttribute
      const opacityAttr = cloud.points.geometry.attributes.aSmokeOpacity as THREE.BufferAttribute
      for (let j = 0; j < cloud.puffs.length; j++) {
        const puff = cloud.puffs[j]
        const puffValid = isFiniteVector3(puff.position) && isFiniteVector3(puff.velocity) && Number.isFinite(puff.age) && Number.isFinite(puff.life) && puff.life > 0
        const alive = puffValid ? stepSmokePuff(puff, dt) : false
        if (!puffValid) {
          puff.position.set(0, -10000, 0)
          puff.velocity.set(0, 0, 0)
          puff.life = Number.isFinite(puff.life) && puff.life > 0 ? puff.life : 0.01
          puff.age = puff.life
          puff.turbulencePhase = safeFinite(puff.turbulencePhase)
          puff.sizeScale = safeFinite(puff.sizeScale)
          puff.opacityScale = safeFinite(puff.opacityScale)
        }
        const visual = getSmokePuffVisual(puff.age, puff.life, puff.sizeScale, puff.opacityScale, smokeVisualScratch)
        if (alive) aliveCount++
        if (!writeGeometry) continue
        for (let layer = 0; layer < SMOKE_LAYER_COUNT; layer++) {
          const index = j * SMOKE_LAYER_COUNT + layer
          const layerVisual = getSmokeLayerVisual(puff.age, puff.turbulencePhase, layer, smokeLayerScratch)
          positionAttr.setXYZ(index,
            safeFinite(puff.position.x + layerVisual.offsetX),
            safeFinite(puff.position.y + layerVisual.offsetY, -10000),
            safeFinite(puff.position.z + layerVisual.offsetZ))
          sizeAttr.setX(index, safeFinite(visual.sizeScale * layerVisual.sizeScale * cloud.profile.sizeScale))
          opacityAttr.setX(index, THREE.MathUtils.clamp(safeFinite(visual.opacity * layerVisual.opacityScale * cloud.profile.opacityScale), 0, 0.22))
        }
      }
      positionAttr.needsUpdate = true
      sizeAttr.needsUpdate = true
      opacityAttr.needsUpdate = true
      // 烟雾颜色 = 冷灰底色 + 自身余光 + 邻近爆炸的闪光。
      const selfLight = getSmokeSelfLight(cloud.centerAge <= cloud.centerLife ? cloud.centerAge : cloud.puffs[0]?.age ?? 9) * cloud.lightStrength
      cloud.flash *= Math.exp(-dt / 0.45)
      const smokeColor = (cloud.points.material as THREE.PointsMaterial).color
      smokeColor.copy(SMOKE_BASE_COLOR).lerp(cloud.lightColor, selfLight * 0.85).multiplyScalar(1 + selfLight * 0.7)
      smokeColor.r += cloud.flashColor.r * cloud.flash * 1.6
      smokeColor.g += cloud.flashColor.g * cloud.flash * 1.6
      smokeColor.b += cloud.flashColor.b * cloud.flash * 1.6
      ;(cloud.points.material as THREE.PointsMaterial).opacity = aliveCount ? 0.36 : 0
      if (aliveCount === 0) {
        scene.remove(cloud.points)
        cloud.points.geometry.dispose()
        ;(cloud.points.material as THREE.Material).dispose()
        if (cloud.centerAge < cloud.centerLife) scene.remove(cloud.centerSprite)
        cloud.centerMaterial.dispose()
        smokeClouds.splice(i, 1)
      }
    }
    const dirtyGroups = dirtyParticleGroups
    dirtyGroups.clear()
    const ribbonTrailsEnabled = getVisualEffectsProfile(quality, IS_TOUCH_DEVICE, getCurrentRenderProfile().tier).ribbonTrails
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      const particleInputValid = isFiniteVector3(p.position) && isFiniteVector3(p.velocity) &&
        Number.isFinite(p.life) && Number.isFinite(p.age) && Number.isFinite(p.maxLife) && p.maxLife > 0 &&
        Number.isFinite(p.color.r) && Number.isFinite(p.color.g) && Number.isFinite(p.color.b)
      if (!particleInputValid) {
        p.life = 0
        p.position.set(0, -10000, 0)
        p.velocity.set(0, 0, 0)
      } else {
        p.life -= dt
        p.age += dt
        stepParticle(p.position, p.velocity, dt, (p.custom ? 0.08 : getFireworkGravityScale(p.pattern) * (p.look?.gravity ?? 1)) * physicsGravityMultiplier, p.custom ? 1 : getFireworkAirResistanceScale(p.pattern))
        if (!isFiniteVector3(p.position) || !isFiniteVector3(p.velocity) || !Number.isFinite(p.life) || !Number.isFinite(p.age)) {
          p.life = 0
          p.position.set(0, -10000, 0)
          p.velocity.set(0, 0, 0)
        }
      }
      if (!p.custom) {
        const [lateralX, lateralZ] = getFireworkLateralAcceleration(p.pattern, p.age, p.index, lateralAccelerationScratch)
        p.velocity.x += lateralX * dt
        p.velocity.z += lateralZ * dt
      }
      p.trailAccumulator = safeFinite(p.trailAccumulator + dt)
      const trailInterval = getFireworkTrailSampleInterval(p.pattern) * (p.look ? (p.look.tail > 0 ? p.look.tailLength : 1.1) : 1) * (p.drawn ? 1 : STREAK_STRETCH)
      if (p.trailAccumulator >= trailInterval) {
        p.trailAccumulator %= trailInterval
        p.trailCursor = (p.trailCursor + 1) % TRAIL_POINT_COUNT
        p.trail[p.trailCursor].copy(p.position)
        p.trailCount = Math.min(p.trailCount + 1, TRAIL_POINT_COUNT)
      }

      const cloud = p.group.children[0] as THREE.Points
      const trailCloud = p.group.children[1] as THREE.Mesh
      const lineCloud = p.group.children[3] as THREE.LineSegments
      const positionAttr = cloud.geometry.attributes.position as THREE.BufferAttribute
      const colorAttr = cloud.geometry.attributes.color as THREE.BufferAttribute
      const sparkSizeAttr = cloud.geometry.attributes.aSparkSize as THREE.BufferAttribute
      const trailPositionAttr = trailCloud.geometry.attributes.position as THREE.BufferAttribute
      const trailColorAttr = trailCloud.geometry.attributes.color as THREE.BufferAttribute
      const linePositionAttr = lineCloud.geometry.attributes.position as THREE.BufferAttribute
      const lineColorAttr = lineCloud.geometry.attributes.color as THREE.BufferAttribute
      let fade = Math.pow(THREE.MathUtils.clamp(safeFinite(p.life / p.maxLife), 0, 1), 1.05)
      if (p.pattern === 'strobe') fade *= 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(p.age * 25 + p.flickerId))
      if (p.pattern === 'crackle') fade *= 0.55 + 0.45 * Math.abs(Math.sin(p.age * 37 + p.flickerId * 2.1))
      fade *= getFireworkBurnFlicker(p.pattern, p.age, p.flickerId)
      fade *= getFireworkStableFlicker(simulationElapsed, p.flickerId)
      fade = THREE.MathUtils.clamp(safeFinite(fade), 0, 1)
      const displayColor = p.displayColor.copy(p.color)
      if (p.pattern === 'color-change') {
        const transition = THREE.MathUtils.smoothstep(p.age / p.maxLife, 0.25, 0.82)
        displayColor.lerp(COLOR_CHANGE_TARGET, transition)
      }
      const shellLook = p.look
      const lifeRatio = p.life / p.maxLife
      if (shellLook?.change) displayColor.lerp(shellChangeColor.set(shellLook.change), THREE.MathUtils.smoothstep(1 - lifeRatio, 0.3, 0.48))
      const thermal = getFireworkThermalMix(p.age, p.maxLife, thermalMixScratch)
      if (thermal.whiteCore > 0) displayColor.lerp(THERMAL_WHITE_CORE_COLOR, thermal.whiteCore)
      if (thermal.ember > 0) displayColor.lerp(THERMAL_EMBER_COLOR, thermal.ember)
      fade *= getFireworkEndFlicker(p.pattern, p.age, p.maxLife, p.flickerId)
      // 各种烟花的收尾：白闪、细闪、频闪或噼啪。
      let tipBoost = 1
      if (shellLook?.tip === 'flash' && lifeRatio < 0.3) {
        displayColor.lerp(shellChangeColor.set(shellLook.tipColor), 0.85)
        tipBoost = 1.8
      } else if (shellLook?.tip === 'twinkle' && lifeRatio < 0.6) {
        tipBoost = Math.sin(simulationElapsed * 19 + p.flickerId * 7.3) > 0.55 ? 2.4 : 0.35
      } else if (shellLook?.tip === 'strobe' && p.age > 0.35) {
        tipBoost = Math.sin(simulationElapsed * 14 + p.flickerId * 2.4) > 0.5 ? 2.6 : 0.06
      } else if (shellLook?.tip === 'crackle' && lifeRatio < 0.45) {
        const pop = Math.sin(simulationElapsed * 41 + p.flickerId * 13.7) > 0.86
        if (pop) displayColor.set(shellLook.tipColor)
        tipBoost = pop ? 3.2 : 0.5
      }
      if (p.drawn && p.age > 0.3) tipBoost *= Math.sin(simulationElapsed * 17 + p.flickerId * 5.9) > 0.35 ? 2.4 : 0.85
      dirtyGroups.add(p.group)
      // 垂柳、锦冠这类又长又密的光丝容易叠成一团白光：压低亮度；刚炸开挤在一起时再压一些。
      const longTail = p.pattern === 'willow' || p.pattern === 'kamuro' || p.pattern === 'horsetail' || p.pattern === 'brocade'
      const streakLevel = (longTail ? 0.45 : 1) * (0.5 + 0.5 * Math.min(1, p.age / 0.7))
      // 熄灭前的细碎闪光。
      if (p.look?.sparkle && lifeRatio < 0.24 && p.index % 3 === 0) {
        for (let n = sparkCount(9, dt); n > 0; n--) {
          emitSpark(p.position.x + (Math.random() - 0.5) * 0.9, p.position.y + (Math.random() - 0.5) * 0.9, p.position.z, 0, -0.6, 0, 0.07 + Math.random() * 0.1, [2.2, 2, 1.6], 0, 0)
        }
      }
      // 响雷花纹：星体后半段在周围不断炸出小白花，形成“噼里啪啦”的一片。
      if (p.pattern === 'crackle' && lifeRatio < 0.5 && p.index % 3 === 0) {
        for (let n = sparkCount(5, dt); n > 0; n--) {
          const x = p.position.x + (Math.random() - 0.5) * 2.4
          const y = p.position.y + (Math.random() - 0.5) * 2.4
          // 长短、角度都随机的几根细碎火星，避免画成整齐的十字。
          for (let ray = 0; ray < 5; ray++) {
            const angle = Math.random() * Math.PI * 2
            const speed = 3 + Math.random() * 8
            emitSpark(x, y, p.position.z, Math.cos(angle) * speed, Math.sin(angle) * speed, 0, 0.06 + Math.random() * 0.1, [2.6, 2.1, 1.1], 0, 3, 0.05)
          }
        }
      }
      // 蜜蜂：每隔一颗留下细碎光痕，看得出乱飞的路线。
      if (p.presetId === 'bees' && lifeRatio > 0.15 && p.index % 2 === 0) {
        for (let n = sparkCount(18, dt); n > 0; n--) {
          emitSpark(p.position.x, p.position.y, p.position.z, p.velocity.x * 0.4, p.velocity.y * 0.4, p.velocity.z * 0.4, 0.35 + Math.random() * 0.25, [p.color.r * 2.6, p.color.g * 2.6, p.color.b * 2.6], 0, 4, 0.14)
        }
      }
      // 棕榈主枝一路洒下金屑，才有粗壮、毛糙的树干质感。
      if (p.pattern === 'palm' && lifeRatio > 0.3) {
        for (let n = sparkCount(16, dt); n > 0; n--) {
          emitSpark(p.position.x, p.position.y, p.position.z, p.velocity.x * 0.15 + (Math.random() - 0.5) * 1.6, p.velocity.y * 0.15 + (Math.random() - 0.5) * 1.6, p.velocity.z * 0.15, 0.4 + Math.random() * 0.8, [1.5, 0.85, 0.28], 3, 1.6)
        }
      }

      // 母爆炸的少量火星在下落途中触发一次子爆炸；子爆炸不再递归，控制粒子总量。 
      if (shouldTriggerParticleSplit(p.pattern, p.depth, p.hasSplit, p.life / p.maxLife)) {
        p.hasSplit = true
        burst(p.position.clone(), 1, p.presetId)
      }

      if (writeGeometry) {
      positionAttr.setXYZ(p.index, safeFinite(p.position.x), safeFinite(p.position.y, -10000), safeFinite(p.position.z))
      sparkSizeAttr.setX(p.index, safeFinite(p.baseSizeScale * getFireworkStarLifeSizeScale(p.pattern, p.age, p.maxLife), 0))
      // 星体燃烧时保持明亮，熄灭前才明显变暗（平方根曲线），尾迹仍按原曲线衰减。
      const headGlow = Math.sqrt(fade) * 1.5 * tipBoost * safeFinite(getFireworkStarBrightness(p.pattern, p.age, p.maxLife), 1)
      colorAttr.setXYZ(p.index, clampFireworkHdrChannel(displayColor.r * headGlow), clampFireworkHdrChannel(displayColor.g * headGlow), clampFireworkHdrChannel(displayColor.b * headGlow))
      for (let j = 0; j < TRAIL_SEGMENT_COUNT; j++) {
        // 第一段从星头当前位置接起，光痕和星头之间不留空隙。
        const a = j === 0 ? p.position : j - 1 < p.trailCount ? p.trail[(p.trailCursor - j + 1 + TRAIL_POINT_COUNT) % TRAIL_POINT_COUNT] : undefined
        const b = j < p.trailCount ? p.trail[(p.trailCursor - j + TRAIL_POINT_COUNT) % TRAIL_POINT_COUNT] : undefined
        const vertex = (p.index * TRAIL_SEGMENT_COUNT + j) * 12
        const valid = Boolean(a && b) && isFiniteVector3(a!) && isFiniteVector3(b!) && Number.isFinite(a!.distanceToSquared(b!)) && a!.distanceToSquared(b!) > 1e-10
        const trailFade = valid ? fade * (p.drawn ? 0.55 : p.look ? STREAK_BRIGHTNESS * streakLevel : 1) * getFireworkTrailIntensity(p.trailScale, j, TRAIL_SEGMENT_COUNT) * getFireworkTrailProfile(p.pattern, j, TRAIL_SEGMENT_COUNT, p.life / p.maxLife) : 0
        if (valid && ribbonTrailsEnabled) {
          // No per-segment Vector3/array allocations: this loop runs for every particle at 120 Hz.
          trailTangentScratch.subVectors(a!, b!)
          trailViewScratch.copy(camera.position).sub(a!).sub(b!).multiplyScalar(0.5)
          trailSideScratch.crossVectors(trailTangentScratch, trailViewScratch)
          if (trailSideScratch.lengthSq() < 1e-12) trailSideScratch.crossVectors(trailTangentScratch, trailWorldUp)
          if (trailSideScratch.lengthSq() < 1e-12) trailSideScratch.crossVectors(trailTangentScratch, trailWorldForward)
          if (trailSideScratch.lengthSq() < 1e-12) trailSideScratch.set(1, 0, 0)
          else trailSideScratch.normalize()
          const sideX = trailSideScratch.x, sideY = trailSideScratch.y, sideZ = trailSideScratch.z
          const width = getFireworkTrailWidth(p.pattern, j, TRAIL_SEGMENT_COUNT, p.trailScale) * (longTail ? 1 : STREAK_WIDTH)
          const halfWidth = width * 0.5
          const ax = a!.x + sideX * halfWidth, ay = a!.y + sideY * halfWidth, az = a!.z + sideZ * halfWidth
          const bx = a!.x - sideX * halfWidth, by = a!.y - sideY * halfWidth, bz = a!.z - sideZ * halfWidth
          const cx = b!.x + sideX * halfWidth * 0.58, cy = b!.y + sideY * halfWidth * 0.58, cz = b!.z + sideZ * halfWidth * 0.58
          const dx = b!.x - sideX * halfWidth * 0.58, dy = b!.y - sideY * halfWidth * 0.58, dz = b!.z - sideZ * halfWidth * 0.58
          const mx = a!.x, my = a!.y, mz = a!.z
          const nx = b!.x, ny = b!.y, nz = b!.z
          trailPositionAttr.setXYZ(vertex, ax, ay, az)
          trailPositionAttr.setXYZ(vertex + 1, mx, my, mz)
          trailPositionAttr.setXYZ(vertex + 2, cx, cy, cz)
          trailPositionAttr.setXYZ(vertex + 3, cx, cy, cz)
          trailPositionAttr.setXYZ(vertex + 4, mx, my, mz)
          trailPositionAttr.setXYZ(vertex + 5, nx, ny, nz)
          trailPositionAttr.setXYZ(vertex + 6, mx, my, mz)
          trailPositionAttr.setXYZ(vertex + 7, bx, by, bz)
          trailPositionAttr.setXYZ(vertex + 8, nx, ny, nz)
          trailPositionAttr.setXYZ(vertex + 9, nx, ny, nz)
          trailPositionAttr.setXYZ(vertex + 10, bx, by, bz)
          trailPositionAttr.setXYZ(vertex + 11, dx, dy, dz)
          for (let k = 0; k < 12; k++) {
            const tint = TRAIL_VERTEX_TINTS[k] * trailFade
            // 靠近星头的光丝发白发热，往后才是本色。
            const hot = !longTail && TRAIL_VERTEX_TINTS[k] === 1 ? (j === 0 ? 0.5 : j === 1 ? 0.22 : 0) : 0
            trailColorAttr.setXYZ(vertex + k, clampFireworkHdrChannel((displayColor.r + (1 - displayColor.r) * hot) * tint), clampFireworkHdrChannel((displayColor.g + (0.92 - displayColor.g) * hot) * tint), clampFireworkHdrChannel((displayColor.b + (0.8 - displayColor.b) * hot) * tint))
          }
        } else if (ribbonTrailsEnabled) {
          for (let k = 0; k < 12; k++) {
            trailPositionAttr.setXYZ(vertex + k, 0, -10000, 0)
            trailColorAttr.setXYZ(vertex + k, 0, 0, 0)
          }
        }
        // 只计算屏幕上实际显示的那一套拖尾：光带或细线。
        if (!ribbonTrailsEnabled) {
          const lineVertex = (p.index * TRAIL_SEGMENT_COUNT + j) * 2
          if (valid) {
            linePositionAttr.setXYZ(lineVertex, a!.x, a!.y, a!.z)
            linePositionAttr.setXYZ(lineVertex + 1, b!.x, b!.y, b!.z)
            const hotTint = trailFade * 0.68
            const coolTint = trailFade * 0.12
            lineColorAttr.setXYZ(lineVertex, clampFireworkHdrChannel(displayColor.r * hotTint), clampFireworkHdrChannel(displayColor.g * hotTint), clampFireworkHdrChannel(displayColor.b * hotTint))
            lineColorAttr.setXYZ(lineVertex + 1, clampFireworkHdrChannel(displayColor.r * coolTint), clampFireworkHdrChannel(displayColor.g * coolTint), clampFireworkHdrChannel(displayColor.b * coolTint))
          } else {
            linePositionAttr.setXYZ(lineVertex, 0, -10000, 0)
            linePositionAttr.setXYZ(lineVertex + 1, 0, -10000, 0)
            lineColorAttr.setXYZ(lineVertex, 0, 0, 0)
            lineColorAttr.setXYZ(lineVertex + 1, 0, 0, 0)
          }
        }
      }
      }
      if (p.life <= 0) {
        const group = p.group
        positionAttr.setXYZ(p.index, 0, -10000, 0)
        colorAttr.setXYZ(p.index, 0, 0, 0)
        for (let j = 0; j < TRAIL_SEGMENT_COUNT * 12; j++) {
          const trailIndex = p.index * TRAIL_SEGMENT_COUNT * 12 + j
          trailPositionAttr.setXYZ(trailIndex, 0, -10000, 0)
          trailColorAttr.setXYZ(trailIndex, 0, 0, 0)
        }
        for (let j = 0; j < TRAIL_SEGMENT_COUNT * 2; j++) {
          const lineIndex = p.index * TRAIL_SEGMENT_COUNT * 2 + j
          linePositionAttr.setXYZ(lineIndex, 0, -10000, 0)
          lineColorAttr.setXYZ(lineIndex, 0, 0, 0)
        }
        particles.splice(i, 1)
        const remaining = (groupParticleCounts.get(group) ?? 1) - 1
        if (remaining <= 0) disposeParticleGroup(group)
        else groupParticleCounts.set(group, remaining)
      }
    }
    // 同一爆炸组每帧只提交一次 GPU buffer 更新标记。
    for (const group of dirtyGroups) {
      if (!groupParticleCounts.has(group)) continue
      const cloud = group.children[0] as THREE.Points
      const trailCloud = group.children[1] as THREE.Mesh
      const lineCloud = group.children[3] as THREE.LineSegments
      trailCloud.visible = ribbonTrailsEnabled
      lineCloud.visible = !ribbonTrailsEnabled
      ;(cloud.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
      ;(cloud.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true
      ;(cloud.geometry.attributes.aSparkSize as THREE.BufferAttribute).needsUpdate = true
      ;(trailCloud.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
      ;(trailCloud.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true
      ;(lineCloud.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
      ;(lineCloud.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true
    }
    }
  }
  waterUniforms.uTime.value = simulationElapsed
  if (!paused) {
    waterPulseAge = Math.min(99, waterPulseAge + frameDelta)
    for (let i = burstFlashes.length - 1; i >= 0; i--) {
      const flash = burstFlashes[i]
      flash.age += frameDelta
      const visual = getBurstFlashVisual(flash.age, flash.life, flash.baseScale)
      flash.sprite.scale.setScalar(visual.scale)
      flash.material.opacity = THREE.MathUtils.clamp(visual.opacity * (flash.intensityScale ?? 1), 0, 0.72)
      flash.material.color.setRGB(clampFireworkHdrChannel(flash.material.color.r, 1.5), clampFireworkHdrChannel(flash.material.color.g, 1.5), clampFireworkHdrChannel(flash.material.color.b, 1.5))
      if (!Number.isFinite(flash.age) || !Number.isFinite(flash.life) || flash.age >= flash.life) {
        scene.remove(flash.sprite)
        flash.material.dispose()
        burstFlashes.splice(i, 1)
      }
    }
    for (let i = waterReflections.length - 1; i >= 0; i--) {
      const reflection = waterReflections[i]
      reflection.age += frameDelta
      const fade = Math.max(0, 1 - reflection.age / reflection.life)
      ;(reflection.object.material as THREE.LineBasicMaterial).opacity = 0.085 * fade * fade
      if (reflection.age >= reflection.life) {
        scene.remove(reflection.object)
        reflection.object.geometry.dispose()
        ;(reflection.object.material as THREE.Material).dispose()
        waterReflections.splice(i, 1)
      }
    }
  }
  waterUniforms.uPulseAge.value = waterPulseAge
  waterUniforms.uFlashStrength.value = Math.exp(-waterPulseAge * 3.1)
  updateBackdrop()
  const renderEffects = getVisualEffectsProfile(quality, IS_TOUCH_DEVICE, getCurrentRenderProfile().tier)
  sparks.render(simulationElapsed)
  plumes.render(renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)))
  if (cinemaPass.enabled) {
    // 水面线跟随摄像机视角。
    waterlineScratch.set(0, -14, -30).project(camera)
    cinemaPass.uniforms.uHorizon.value = THREE.MathUtils.clamp((waterlineScratch.y + 1) / 2, 0.08, 0.45)
    cinemaPass.uniforms.uWater.value = cinemaPass.uniforms.uPhoto.value && !waterToggle.checked ? 0 : 1
    if (cinemaPass.uniforms.uPhoto.value) cinemaPass.uniforms.uHorizon.value = Number(waterHeight.value) / 100
    cinemaPass.uniforms.uTime.value = simulationElapsed
    // 用照片当背景时不叠加假星星。
    stars.visible = !cinemaPass.uniforms.uPhoto.value
    // 照片上也不叠加地面网格。
    floor.visible = !viewingMode && !cinemaPass.uniforms.uPhoto.value
    if (!paused) cinemaPass.uniforms.uFlash.value = decaySkyFlash(cinemaPass.uniforms.uFlash.value as number, skyFlashClock.getDelta())
    else skyFlashClock.getDelta()
    cinemaPass.uniforms.uAspect.value = camera.aspect
  }
  if (renderEffects.bloomEnabled) composer.render()
  else renderer.render(scene, camera)
  pinPrograms(renderer.info.programs, pinnedPrograms)
  // 爆开瞬间只有一团闪光；星体数量创新高后稍等花形展开，再截作品预览图。
  if (fireworkSession && !sessionFinished && particles.length + plumes.count > sessionPeakParticleCount) {
    sessionPeakParticleCount = particles.length + plumes.count
    sessionCaptureAt = simulationElapsed + (plumes.count ? 1.5 : 0.45)
  }
  const captureDue = sessionCaptureAt > 0 && simulationElapsed >= sessionCaptureAt
  // 还没有任何预览图时先截一张保底。
  if (particles.length + plumes.count > 0 && (captureDue || (sessionCapturePending && !sessionThumbnail))) {
    if (captureDue) sessionCaptureAt = 0
    captureFireworkSessionFrame()
  }
  if (fireworkSession && !sessionFinished && !sessionCapturePending && !hasActiveFireworkObjects()) finishFireworkSession()
  fpsFrames++
  const now = performance.now()
  const sampleDuration = now - fpsLastTime
  if (sampleDuration >= 500 && document.visibilityState === 'visible') {
    const fps = Math.round((fpsFrames * 1000) / sampleDuration)
    const fpsElement = document.querySelector<HTMLElement>("#fps-value")
    const particleElement = document.querySelector<HTMLElement>("#particle-value")
    const qualityElement = document.querySelector<HTMLElement>("#quality-value")
    if (fpsElement) fpsElement.textContent = String(fps)
    if (particleElement) particleElement.textContent = String(particles.length)
    if (qualityElement) qualityElement.textContent = quality
    const mobile = IS_TOUCH_DEVICE
    const profile = getCurrentRenderProfile()
    const adaptiveStep = stepAdaptivePixelRatio(renderer.getPixelRatio(), profile.pixelRatio, fps, mobile, adaptiveDprState)
    adaptiveDprState = adaptiveStep.state
    if (Math.abs(adaptiveStep.nextPixelRatio - renderer.getPixelRatio()) >= 0.01) {
      adaptivePixelRatio = adaptiveStep.nextPixelRatio
      // 改清晰度会清空画布，留到下一帧绘制前再做，避免画面闪黑。
      ratioResizePending = true
    }
    fpsFrames = 0
    fpsLastTime = now
  }
}
animate()
document.querySelector('#loading')?.remove()

document.querySelector('#launch')!.addEventListener('click', () => {
  unlockAudio()
  if (drawnStrokes.some(stroke => stroke.length > 1)) {
    launchCustomDrawing()
    return
  }
  enterViewingMode()
  launchSelected()
  if (hasActiveFireworkObjects()) beginFireworkSession('single')
})
document.querySelector('#return-create')!.addEventListener('click', event => {
  event.stopPropagation()
  exitViewingMode()
  resetFireworkSession()
})

const drawCanvas = document.createElement('canvas')
drawCanvas.className = 'draw-canvas'
drawCanvas.setAttribute('aria-label', '手绘烟花图案区域')
stage.append(drawCanvas)
const drawContext = drawCanvas.getContext('2d')!
let drawingPointer: number | null = null
function resizeDrawCanvas() {
  const rect = stage.getBoundingClientRect()
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  drawCanvas.width = Math.max(1, Math.round(rect.width * ratio))
  drawCanvas.height = Math.max(1, Math.round(rect.height * ratio))
  drawContext.setTransform(ratio, 0, 0, ratio, 0, 0)
  drawContext.clearRect(0, 0, rect.width, rect.height)
  if (drawnStrokes.length) paintDrawnShape()
}
function cloneDrawing(strokes: DrawingStroke[]): DrawingStroke[] {
  return strokes.map(stroke => stroke.map(([x, y]) => [x, y] as [number, number]))
}

function hasActiveFireworkObjects(): boolean {
  return rockets.length > 0 || particles.length > 0 || smokeClouds.length > 0 || plumes.count > 0 || sparks.count > 0 ||
    burstFlashes.length > 0 || pendingLaunches.length > 0 || pendingBursts.length > 0 || fountainEmitters.length > 0 || showQueue.length > 0 ||
    showRunning || waterReflections.length > 0
}

function beginFireworkSession(kind: FireworkSession['kind'], strokes: DrawingStroke[] = [], showPlanId?: string) {
  // 上一场已经结束且没打开保存窗口时，直接开始新的一场。
  if (fireworkSession && sessionFinished && document.querySelector<HTMLElement>('#firework-result')!.hidden) resetFireworkSession()
  if (fireworkSession) return
  fireworkSession = {
    kind, strokes: cloneDrawing(strokes), presetId: selectedPresetId,
    color: selectedColor, power, quality, ...(showPlanId ? { showPlanId } : {}),
  }
  sessionCapturePending = true
  sessionPeakParticleCount = 0
  sessionThumbnail = ''
  sessionFinished = false
  document.querySelector<HTMLElement>('#firework-result')!.hidden = true
}

function captureFireworkSessionFrame() {
  sessionCapturePending = false
  sessionPeakParticleCount = Math.max(sessionPeakParticleCount, particles.length + plumes.count)
  try {
    const source = renderer.domElement
    const width = Math.min(960, source.width)
    const height = Math.max(1, Math.round(source.height * width / Math.max(1, source.width)))
    const capture = document.createElement('canvas')
    capture.width = width
    capture.height = height
    const context = capture.getContext('2d')
    if (!context) throw new Error('无法创建截图画布。')
    context.drawImage(source, 0, 0, width, height)
    sessionThumbnail = capture.toDataURL('image/jpeg', 0.82)
  } catch (error) {
    console.warn('Firework screenshot capture failed:', error)
    sessionThumbnail = ''
  }
}

function finishFireworkSession() {
  if (!fireworkSession || sessionFinished) return
  sessionFinished = true
  const panel = document.querySelector<HTMLElement>('#firework-result')!
  const preview = document.querySelector<HTMLImageElement>('#result-preview')!
  const status = document.querySelector<HTMLElement>('#result-status')!
  preview.hidden = !sessionThumbnail
  if (sessionThumbnail) preview.src = sessionThumbnail
  document.querySelector<HTMLInputElement>('#result-title')!.value =
    fireworkSession.kind === 'custom' ? '我的手绘烟花' : fireworkSession.kind === 'show' ? '我的组合烟花' : '我的烟花作品'
  document.querySelector<HTMLButtonElement>('#result-save')!.disabled = !sessionThumbnail
  status.textContent = sessionThumbnail
    ? '演出已结束。保存后可在作品库查看，并使用原始图案和参数重新发射。'
    : '演出已结束，但截图捕获失败；本次作品无法保存。'
  // 不再自动弹窗打断观赏，只在角落给一个几秒后消失的保存按钮。
  const chip = document.querySelector<HTMLButtonElement>('#result-chip')!
  chip.hidden = false
  window.clearTimeout(resultChipTimer)
  resultChipTimer = window.setTimeout(() => { chip.hidden = true }, 6000)
  panel.hidden = true
}

let resultChipTimer = 0
function hideResultChip() {
  window.clearTimeout(resultChipTimer)
  document.querySelector<HTMLElement>('#result-chip')!.hidden = true
}

function resetFireworkSession() {
  fireworkSession = null
  sessionCaptureAt = 0
  sessionCapturePending = false
  sessionThumbnail = ''
  sessionFinished = false
  hideResultChip()
  document.querySelector<HTMLElement>('#firework-result')!.hidden = true
  document.querySelector<HTMLElement>('#gallery-panel')!.hidden = true
}

async function saveCurrentFirework() {
  if (!fireworkSession || !sessionThumbnail) return
  const status = document.querySelector<HTMLElement>('#result-status')!
  const button = document.querySelector<HTMLButtonElement>('#result-save')!
  const title = document.querySelector<HTMLInputElement>('#result-title')!.value.trim() || '未命名烟花'
  button.disabled = true
  status.textContent = '正在保存到本机作品库…'
  const work: GalleryWork = {
    schemaVersion: 1,
    id: 'firework-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    kind: fireworkSession.kind,
    ...(fireworkSession.showPlanId ? { showPlanId: fireworkSession.showPlanId } : {}),
    title, createdAt: Date.now(), thumbnail: sessionThumbnail,
    strokes: cloneDrawing(fireworkSession.strokes),
    presetId: fireworkSession.presetId, color: fireworkSession.color,
    power: fireworkSession.power, quality: fireworkSession.quality,
  }
  try {
    await saveGalleryWork(work)
    status.textContent = '已保存到当前浏览器的本机作品库。'
    button.textContent = '已保存'
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : '保存失败，请稍后重试。'
    button.disabled = false
  }
}

async function openGallery() {
  document.querySelector<HTMLElement>('#firework-result')!.hidden = true
  const panel = document.querySelector<HTMLElement>('#gallery-panel')!
  const list = document.querySelector<HTMLElement>('#gallery-list')!
  const status = document.querySelector<HTMLElement>('#gallery-status')!
  panel.hidden = false
  list.replaceChildren()
  status.textContent = '正在读取本机作品库…'
  try {
    const works = await listGalleryWorks()
    status.textContent = works.length ? '共保存 ' + works.length + ' 件作品。作品仅存放在此浏览器中。' : '作品库还是空的。完成一场烟花演出后，可以在结果页保存作品。'
    for (const work of works) {
      const card = document.createElement('article')
      card.className = 'gallery-card'
      const image = document.createElement('img')
      image.src = work.thumbnail
      image.alt = work.title
      const details = document.createElement('div')
      details.className = 'gallery-card-details'
      const title = document.createElement('strong')
      title.textContent = work.title
      const date = document.createElement('small')
      date.textContent = new Date(work.createdAt).toLocaleString()
      const actions = document.createElement('div')
      actions.className = 'gallery-card-actions'
      const replay = document.createElement('button')
      replay.type = 'button'
      replay.textContent = '重新发射'
      replay.addEventListener('click', () => replayGalleryWork(work))
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.textContent = '删除'
      remove.addEventListener('click', async () => {
        if (!window.confirm('确定删除“' + work.title + '”吗？此操作无法撤销。')) return
        try {
          await deleteGalleryWork(work.id)
          await openGallery()
        } catch (error) {
          status.textContent = error instanceof Error ? error.message : '删除失败。'
        }
      })
      const share = document.createElement('button')
      share.type = 'button'
      share.textContent = '分享'
      share.addEventListener('click', () => { void shareWork(work, status) })
      actions.append(replay, share, remove)
      details.append(title, date, actions)
      card.append(image, details)
      list.append(card)
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : '读取作品库失败。'
  }
}

function replayGalleryWork(work: GalleryWork) {
  resetFireworkSession()
  selectedColor = work.color
  selectedPresetId = work.presetId
  power = work.power
  quality = work.quality
  document.querySelector<HTMLSelectElement>('#drawer-quality')!.value = work.quality
  resize()
  document.querySelector<HTMLSelectElement>('#firework-preset')!.value = work.presetId
  document.querySelector<HTMLInputElement>('#power')!.value = String(work.power)
  document.querySelector('#power-value')!.textContent = ['小型', '中等', '大型'][work.power]
  document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(button => {
    button.classList.toggle('active', button.dataset.quality === work.quality)
  })
  document.querySelectorAll<HTMLButtonElement>('.color').forEach(button => {
    button.classList.toggle('active', button.dataset.color === work.color)
  })
  if (work.kind === 'custom') {
    drawnStrokes = cloneDrawing(work.strokes)
    paintDrawnShape()
    launchCustomDrawing()
    return
  }
  if (work.kind === 'show' && work.showPlanId) {
    document.querySelector<HTMLSelectElement>('#show-plan')!.value = work.showPlanId
    enterViewingMode()
    launchShow()
    return
  }
  enterViewingMode()
  launchSelected()
  if (hasActiveFireworkObjects()) beginFireworkSession('single')
}

document.querySelector('#result-chip')!.addEventListener('click', event => {
  event.stopPropagation()
  hideResultChip()
  document.querySelector<HTMLElement>('#firework-result')!.hidden = false
})
document.querySelector('#result-save')!.addEventListener('click', () => { void saveCurrentFirework() })
document.querySelector('#result-replay')!.addEventListener('click', () => {
  if (!fireworkSession) return
  const current = fireworkSession
  const work: GalleryWork = {
    schemaVersion: 1, id: 'replay-current', kind: current.kind,
    ...(current.showPlanId ? { showPlanId: current.showPlanId } : {}),
    title: '重新发射', createdAt: Date.now(),
    thumbnail: sessionThumbnail || 'data:image/jpeg;base64,AA==',
    strokes: cloneDrawing(current.strokes), presetId: current.presetId,
    color: current.color, power: current.power, quality: current.quality,
  }
  replayGalleryWork(work)
})
async function shareWork(work: GalleryWork, status: HTMLElement) {
  try {
    const link = location.origin + location.pathname + SHARE_PREFIX + await encodeShareCode(work)
    try {
      await navigator.clipboard.writeText(link)
      status.textContent = '分享链接已复制，发给朋友打开即可观看。'
    } catch {
      window.prompt('请复制下面的分享链接：', link)
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : '生成分享链接失败。'
  }
}
document.querySelector('#result-share')!.addEventListener('click', () => {
  if (!fireworkSession) return
  const current = fireworkSession
  void shareWork({
    schemaVersion: 1, id: 'share-current', kind: current.kind,
    ...(current.showPlanId ? { showPlanId: current.showPlanId } : {}),
    title: document.querySelector<HTMLInputElement>('#result-title')!.value.trim() || '我的烟花',
    createdAt: Date.now(), thumbnail: 'data:image/jpeg;base64,AA==',
    strokes: cloneDrawing(current.strokes), presetId: current.presetId,
    color: current.color, power: current.power, quality: current.quality,
  }, document.querySelector<HTMLElement>('#result-status')!)
})
document.querySelector('#result-create')!.addEventListener('click', () => {
  resetFireworkSession()
  exitViewingMode()
})
document.querySelector('#result-gallery')!.addEventListener('click', () => { void openGallery() })
document.querySelector('#gallery-open')!.addEventListener('click', () => { void openGallery() })
const controlPanel = document.querySelector<HTMLElement>('#control-panel')!
const panelCollapseButton = document.querySelector<HTMLButtonElement>('#panel-collapse')!
const panelReopenButton = document.querySelector<HTMLButtonElement>('#panel-reopen')!
function setControlPanelCollapsed(collapsed: boolean) {
  root.classList.toggle('panel-collapsed', collapsed)
  panelCollapseButton.setAttribute('aria-expanded', String(!collapsed))
  panelCollapseButton.textContent = collapsed ? '展开' : '收起'
  document.querySelector<HTMLButtonElement>('#settings-open')?.setAttribute('aria-expanded', String(!collapsed))
  panelReopenButton.hidden = !collapsed
  controlPanel.setAttribute('aria-hidden', String(collapsed))
  if ('inert' in controlPanel) controlPanel.inert = collapsed
  requestAnimationFrame(resize)
}
function openSettingsDrawer() {
  if (viewingMode) exitViewingMode()
  setControlPanelCollapsed(false)
}
panelCollapseButton.addEventListener('click', () => setControlPanelCollapsed(true))
panelReopenButton.addEventListener('click', openSettingsDrawer)
const settingsOpenButton = document.querySelector<HTMLButtonElement>('#settings-open')!
settingsOpenButton.addEventListener('click', openSettingsDrawer)
// 桌面与手机统一采用单层高级抽屉；高频操作始终留在画布底部工具栏。
// 打开页面时先让出完整夜空，需要时再从“设置”展开。
setControlPanelCollapsed(true)
const immersiveToggle = document.querySelector<HTMLButtonElement>('#immersive-toggle')!
const immersiveExit = document.querySelector<HTMLButtonElement>('#immersive-exit')!
function setImmersiveMode(enabled: boolean) {
  document.documentElement.classList.toggle('firework-immersive', enabled)
  immersiveExit.hidden = !enabled
  immersiveToggle.hidden = enabled
}
immersiveToggle.addEventListener('click', () => setImmersiveMode(true))
immersiveExit.addEventListener('click', () => setImmersiveMode(false))

document.querySelector('#gallery-close')!.addEventListener('click', () => {
  document.querySelector<HTMLElement>('#gallery-panel')!.hidden = true
})

function paintDrawnShape() {
  const rect = stage.getBoundingClientRect()
  drawContext.clearRect(0, 0, rect.width, rect.height)
  drawContext.strokeStyle = tint()
  drawContext.lineWidth = 3
  drawContext.lineCap = 'round'
  drawContext.lineJoin = 'round'
  drawContext.shadowColor = tint()
  drawContext.shadowBlur = 12
  for (const stroke of drawnStrokes) {
    if (stroke.length < 2) continue
    drawContext.beginPath()
    stroke.forEach(([x, y], index) => {
      const px = (x + 1) * 0.5 * rect.width
      const py = (1 - y) * 0.5 * rect.height
      if (index === 0) drawContext.moveTo(px, py)
      else drawContext.lineTo(px, py)
    })
    drawContext.stroke()
  }
  drawContext.shadowBlur = 0
  const selected = selectedStrokeIndex === null ? null : drawnStrokes[selectedStrokeIndex]
  if (selected && selected.length) {
    const xs = selected.map(point => (point[0] + 1) * 0.5 * rect.width)
    const ys = selected.map(point => (1 - point[1]) * 0.5 * rect.height)
    const pad = 9
    drawContext.save()
    drawContext.strokeStyle = '#fff0b8'
    drawContext.lineWidth = 1.25
    drawContext.setLineDash([5, 4])
    drawContext.shadowColor = '#ffcf83'
    drawContext.shadowBlur = 7
    drawContext.strokeRect(Math.min(...xs) - pad, Math.min(...ys) - pad,
      Math.max(1, Math.max(...xs) - Math.min(...xs) + pad * 2),
      Math.max(1, Math.max(...ys) - Math.min(...ys) + pad * 2))
    drawContext.restore()
  }
}
function setDrawingMode(enabled: boolean) {
  drawingMode = enabled
  drawCanvas.style.pointerEvents = enabled ? 'auto' : 'none'
  drawCanvas.style.cursor = enabled ? (drawingTool === 'eraser' ? 'cell' : drawingTool === 'stamp' ? 'copy' : drawingTool === 'select' ? 'move' : 'crosshair') : 'default'
  document.querySelector('#draw-mode')!.textContent = enabled ? '✓ 完成绘制' : '✎ 开始绘制'
  document.querySelector('#draw-status')!.textContent = enabled ? '可连续绘制多条独立笔画；点击“撤销上一笔”可逐笔撤回。' : drawnStrokes.length ? '图案已保存，可以发射或继续绘制。' : '开启绘制后，在夜空区域画出你想要的烟花轮廓。'
  document.querySelector('#stage-hint')!.textContent = enabled ? '绘制模式：可画多条互不连接的线条' : '拖动旋转视角 · 双指 / 滚轮缩放 · 点击空白处发射'
}
function saveDrawingHistory() {
  drawingHistory.push(cloneDrawing(drawnStrokes))
  drawingRedoHistory.length = 0
  if (drawingHistory.length > MAX_DRAWING_HISTORY) drawingHistory.shift()
}
drawCanvas.addEventListener('pointerdown', event => {
  if (!drawingMode || drawingPointer !== null) return
  event.preventDefault()
  drawCanvas.setPointerCapture(event.pointerId)
  drawingPointer = event.pointerId
  if (drawingTool === 'select') {
    const rect = drawCanvas.getBoundingClientRect()
    const point: [number, number] = [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2]
    const index = findDrawingStrokeAtPoint(drawnStrokes, point)
    selectedStrokeIndex = index >= 0 ? index : null
    selectionStart = selectedStrokeIndex === null ? null : point
    selectedStrokeOriginal = selectedStrokeIndex === null ? null : cloneDrawing([drawnStrokes[selectedStrokeIndex]])[0]
    if (selectedStrokeIndex !== null) {
      saveDrawingHistory()
      document.querySelector('#draw-status')!.textContent = '已选中第 ' + (selectedStrokeIndex + 1) + ' 笔；拖动可移动，使用选中笔画缩放按钮调整大小。'
    } else {
      document.querySelector('#draw-status')!.textContent = '没有选中笔画；请点击线条附近。'
    }
    paintDrawnShape()
    if (selectedStrokeIndex === null) {
      drawingPointer = null
      if (drawCanvas.hasPointerCapture(event.pointerId)) drawCanvas.releasePointerCapture(event.pointerId)
    }
    return
  }
  if (drawingTool === 'fill') {
    const rect = drawCanvas.getBoundingClientRect()
    const point: [number, number] = [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2]
    const fill = fillClosedDrawingAtPoint(drawnStrokes, point)
    if (!fill.length) {
      document.querySelector('#draw-status')!.textContent = '填充失败：请点击一个已闭合轮廓的内部；开放线条不能填充。'
      drawingPointer = null
      if (drawCanvas.hasPointerCapture(event.pointerId)) drawCanvas.releasePointerCapture(event.pointerId)
      return
    }
    saveDrawingHistory()
    drawnStrokes.push(...fill)
    activeStroke = null
    paintDrawnShape()
    document.querySelector('#draw-status')!.textContent = '区域填充完成；填充线条会随图案一起发射，可撤销。'
    drawingPointer = null
    if (drawCanvas.hasPointerCapture(event.pointerId)) drawCanvas.releasePointerCapture(event.pointerId)
    return
  }
  saveDrawingHistory()
  if (drawingTool === 'stamp') {
    const shape = document.querySelector<HTMLSelectElement>('#draw-stamp-shape')!.value as 'heart' | 'star' | 'circle' | 'flower'
    const rect = drawCanvas.getBoundingClientRect()
    const point: [number, number] = [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2]
    drawnStrokes.push(...createDrawingStamp(shape, point, 0.16))
    activeStroke = null
    paintDrawnShape()
    document.querySelector('#draw-status')!.textContent = '印章已放置，可以继续盖章、变换或发射。'
    return
  }
  if (drawingTool === 'eraser') {
    activeStroke = null
    const rect = drawCanvas.getBoundingClientRect()
    const point: [number, number] = [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2]
    drawnStrokes = eraseDrawingAtPoint(drawnStrokes, point)
    selectedStrokeIndex = null
    paintDrawnShape()
    return
  }
  activeStroke = []
  drawnStrokes.push(activeStroke)
  const rect = drawCanvas.getBoundingClientRect()
  activeStroke.push([((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2])
  paintDrawnShape()
})
drawCanvas.addEventListener('pointermove', event => {
  if (!drawingMode || drawingPointer !== event.pointerId) return
  const rect = drawCanvas.getBoundingClientRect()
  const point: [number, number] = [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2]
  if (drawingTool === 'select') {
    if (selectedStrokeIndex !== null && selectionStart && selectedStrokeOriginal) {
      drawnStrokes[selectedStrokeIndex] = moveDrawingStroke(selectedStrokeOriginal, [point[0] - selectionStart[0], point[1] - selectionStart[1]])
      paintDrawnShape()
    }
    return
  }
  if (drawingTool === 'eraser') { drawnStrokes = eraseDrawingAtPoint(drawnStrokes, point); selectedStrokeIndex = null; paintDrawnShape(); return }
  if (!activeStroke) return
  const last = activeStroke[activeStroke.length - 1]
  if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.018) {
    if (activeStroke.length < 1200) activeStroke.push(point)
    paintDrawnShape()
  }
})
function finishDrawing(event: PointerEvent) {
  if (drawingPointer !== event.pointerId) return
  if (drawingTool === 'select' && event.type === 'pointercancel' && selectedStrokeIndex !== null && selectedStrokeOriginal) {
    drawnStrokes[selectedStrokeIndex] = selectedStrokeOriginal.map(([x, y]) => [x, y])
    paintDrawnShape()
  }
  if (event.type === 'pointerup' && activeStroke && drawingTool === 'pen') {
    const rect = drawCanvas.getBoundingClientRect()
    const point: [number, number] = [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2]
    const last = activeStroke[activeStroke.length - 1]
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.004) activeStroke.push(point)
    const sourceStroke = activeStroke
    const smoothEnabled = document.querySelector<HTMLInputElement>('#draw-smooth')?.checked ?? true
    const symmetry = Number(document.querySelector<HTMLSelectElement>('#draw-symmetry')?.value ?? 1)
    const mirror = document.querySelector<HTMLInputElement>('#draw-mirror')?.checked ?? false
    const prepared = smoothEnabled ? smoothDrawingStroke(sourceStroke) : sourceStroke
    const copies = createSymmetricStrokes(prepared, symmetry, mirror)
    const sourceIndex = drawnStrokes.indexOf(sourceStroke)
    if (sourceIndex >= 0) drawnStrokes.splice(sourceIndex, 1, ...copies)
    paintDrawnShape()
  }
  activeStroke = null
  drawingPointer = null
  selectionStart = null
  selectedStrokeOriginal = null
  if (drawCanvas.hasPointerCapture(event.pointerId)) drawCanvas.releasePointerCapture(event.pointerId)
  const pointCount = drawnStrokes.reduce((sum, stroke) => sum + stroke.length, 0)
  document.querySelector('#draw-status')!.textContent = pointCount > 1 ? '已记录 ' + drawnStrokes.length + ' 笔、' + pointCount + ' 个采样点。' : '轨迹太短，请重新绘制。'
}
drawCanvas.addEventListener('pointerup', finishDrawing)
drawCanvas.addEventListener('pointercancel', finishDrawing)
document.querySelector('#draw-mode')!.addEventListener('click', () => setDrawingMode(!drawingMode))
document.querySelector('#draw-undo')!.addEventListener('click', () => {
  if (!drawingHistory.length) {
    document.querySelector('#draw-status')!.textContent = '没有可撤销的笔画。'
    return
  }
  drawingRedoHistory.push(cloneDrawing(drawnStrokes))
  drawnStrokes = drawingHistory.pop()!
  selectedStrokeIndex = null
  paintDrawnShape()
  document.querySelector('#draw-status')!.textContent = '已撤销最后一笔；当前共 ' + drawnStrokes.length + ' 笔。'
})
document.querySelector('#draw-redo')!.addEventListener('click', () => {
  if (!drawingRedoHistory.length) { document.querySelector('#draw-status')!.textContent = '没有可重做的操作。'; return }
  drawingHistory.push(cloneDrawing(drawnStrokes))
  drawnStrokes = drawingRedoHistory.pop()!
  selectedStrokeIndex = null
  paintDrawnShape()
  document.querySelector('#draw-status')!.textContent = '已恢复操作；当前共 ' + drawnStrokes.length + ' 笔。'
})
function setDrawingTool(tool: 'pen' | 'eraser' | 'stamp' | 'fill' | 'select') {
  drawingTool = tool
  const pen = document.querySelector<HTMLButtonElement>('#draw-pen')!
  const eraser = document.querySelector<HTMLButtonElement>('#draw-eraser')!
  const stamp = document.querySelector<HTMLButtonElement>('#draw-stamp')!
  const fill = document.querySelector<HTMLButtonElement>('#draw-fill')!
  const select = document.querySelector<HTMLButtonElement>('#draw-select')!
  pen.classList.toggle('active', tool === 'pen'); pen.setAttribute('aria-pressed', String(tool === 'pen'))
  eraser.classList.toggle('active', tool === 'eraser'); eraser.setAttribute('aria-pressed', String(tool === 'eraser'))
  stamp.classList.toggle('active', tool === 'stamp'); stamp.setAttribute('aria-pressed', String(tool === 'stamp'))
  fill.classList.toggle('active', tool === 'fill'); fill.setAttribute('aria-pressed', String(tool === 'fill'))
  select.classList.toggle('active', tool === 'select'); select.setAttribute('aria-pressed', String(tool === 'select'))
  drawCanvas.style.cursor = tool === 'eraser' ? 'cell' : tool === 'stamp' ? 'copy' : tool === 'select' ? 'move' : 'crosshair'
  document.querySelector('#draw-status')!.textContent = tool === 'eraser' ? '橡皮擦已启用：沿着要删除的线条滑动。' : tool === 'stamp' ? '印章已启用：点击画布放置选中的图案。' : tool === 'fill' ? '桶形填充已启用：点击闭合轮廓内部，填充会转为烟花发射轨迹。' : tool === 'select' ? '选择工具已启用：点击一笔独立线条，再拖动移动或单独缩放。' : '画笔已启用：继续绘制独立笔画。'
}
function applyDrawingTransform(options: { rotation?: number; scale?: number; mirrorX?: boolean }) {
  if (!drawnStrokes.length) { document.querySelector('#draw-status')!.textContent = '请先绘制或导入图案。'; return }
  saveDrawingHistory()
  drawnStrokes = transformDrawing(drawnStrokes, options)
  paintDrawnShape()
  document.querySelector('#draw-status')!.textContent = '图案变换已应用，可撤销或继续编辑。'
}
document.querySelector('#draw-pen')!.addEventListener('click', () => setDrawingTool('pen'))
document.querySelector('#draw-eraser')!.addEventListener('click', () => setDrawingTool('eraser'))
document.querySelector('#draw-stamp')!.addEventListener('click', () => setDrawingTool('stamp'))
document.querySelector('#draw-fill')!.addEventListener('click', () => setDrawingTool('fill'))
document.querySelector('#draw-select')!.addEventListener('click', () => setDrawingTool('select'))
function scaleSelectedDrawing(factor: number) {
  if (selectedStrokeIndex === null || !drawnStrokes[selectedStrokeIndex]) {
    document.querySelector('#draw-status')!.textContent = '请先使用选择工具选中一笔图案。'
    return
  }
  saveDrawingHistory()
  drawnStrokes[selectedStrokeIndex] = scaleDrawingStroke(drawnStrokes[selectedStrokeIndex], factor)
  paintDrawnShape()
  document.querySelector('#draw-status')!.textContent = '选中笔画已单独缩放，可撤销。'
}
document.querySelector('#draw-selected-smaller')!.addEventListener('click', () => scaleSelectedDrawing(0.8))
document.querySelector('#draw-selected-larger')!.addEventListener('click', () => scaleSelectedDrawing(1.25))
document.querySelector('#draw-rotate-left')!.addEventListener('click', () => applyDrawingTransform({ rotation: -Math.PI / 12 }))
document.querySelector('#draw-rotate-right')!.addEventListener('click', () => applyDrawingTransform({ rotation: Math.PI / 12 }))
document.querySelector('#draw-flip')!.addEventListener('click', () => applyDrawingTransform({ mirrorX: true }))
document.querySelector('#draw-smaller')!.addEventListener('click', () => applyDrawingTransform({ scale: 0.85 }))
document.querySelector('#draw-larger')!.addEventListener('click', () => applyDrawingTransform({ scale: 1.18 }))
document.querySelector('#draw-clear')!.addEventListener('click', () => {
  if (!drawnStrokes.length) {
    document.querySelector('#draw-status')!.textContent = '画布已经是空的。'
    return
  }
  saveDrawingHistory()
  drawnStrokes = []
  activeStroke = null
  selectedStrokeIndex = null
  const rect = stage.getBoundingClientRect()
  drawContext.clearRect(0, 0, rect.width, rect.height)
  document.querySelector('#draw-status')!.textContent = '图案已清除。'
})
document.querySelector('#draw-launch')!.addEventListener('click', () => {
  unlockAudio()
  launchCustomDrawing()
})

const textFireworkInput = document.querySelector<HTMLTextAreaElement>('#text-firework-input')!
const textFireworkStatus = document.querySelector<HTMLElement>('#text-firework-status')!
const textFireworkWeight = document.querySelector<HTMLSelectElement>('#text-firework-weight')!
document.querySelector<HTMLButtonElement>('#text-firework-generate')!.addEventListener('click', () => {
  const value = textFireworkInput.value.replace(/\r/g, '').trim()
  if (!value) {
    textFireworkStatus.textContent = '请先输入要生成的文字。'
    return
  }
  const lines = value.split('\n').map(line => line.trim()).filter(Boolean).slice(0, 2)
  if (!lines.length) {
    textFireworkStatus.textContent = '请先输入要生成的文字。'
    return
  }
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 384
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    textFireworkStatus.textContent = '当前浏览器无法生成文字轮廓。'
    return
  }
  context.clearRect(0, 0, canvas.width, canvas.height)
  const weight = textFireworkWeight.value === '700' ? '700' : '900'
  const fontFamily = 'system-ui, "Noto Sans CJK SC", "Microsoft YaHei", sans-serif'
  let fontSize = 200
  const maxWidth = 700
  const maxHeight = lines.length === 1 ? 270 : 300
  const measureAt = (size: number) => {
    context.font = weight + ' ' + size + 'px ' + fontFamily
    return Math.max(...lines.map(line => context.measureText(line).width))
  }
  while (fontSize > 28 && (measureAt(fontSize) > maxWidth || fontSize * lines.length * 1.18 > maxHeight)) fontSize -= 2
  context.font = weight + ' ' + fontSize + 'px ' + fontFamily
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = '#ffffff'
  const lineHeight = fontSize * 1.18
  const firstY = canvas.height / 2 - (lines.length - 1) * lineHeight / 2
  lines.forEach((line, index) => context.fillText(line, canvas.width / 2, firstY + index * lineHeight, maxWidth))
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  const strokes = extractImageStrokes(pixels.data, canvas.width, canvas.height, {
    maxStrokes: 180, maxPoints: 2400,
  })
  if (!strokes.length) {
    textFireworkStatus.textContent = '没有提取到文字轮廓，请更换较粗字体或缩短文字。'
    return
  }
  saveDrawingHistory()
  drawnStrokes = cloneDrawing(strokes)
  activeStroke = null
  paintDrawnShape()
  textFireworkStatus.textContent = '文字轮廓制作完成（' + lines.length + ' 行）。请点击“发射我的图案”让文字在夜空中绽放。'
  document.querySelector('#draw-status')!.textContent = '文字轮廓已就绪，共 ' + strokes.length + ' 笔；点击“发射我的图案”开始绽放。'
})
const imageFileInput = document.querySelector<HTMLInputElement>('#image-file')!
const imageThreshold = document.querySelector<HTMLInputElement>('#image-threshold')!
const imageThresholdValue = document.querySelector<HTMLOutputElement>('#image-threshold-value')!
const imageForeground = document.querySelector<HTMLSelectElement>('#image-foreground')!
const imageSourcePreview = document.querySelector<HTMLImageElement>('#image-source-preview')!
const imagePreviewEmpty = document.querySelector<HTMLElement>('#image-preview-empty')!
const imageOutlinePreview = document.querySelector<HTMLCanvasElement>('#image-outline-preview')!
const imageOutlineContext = imageOutlinePreview.getContext('2d')!
let imageObjectUrl: string | null = null
const imageImportButton = document.querySelector<HTMLButtonElement>('#image-import')!
const imageStatus = document.querySelector<HTMLElement>('#image-status')!
function updateImageTrace() {
  if (!loadedImagePixels) return
  imagePreviewStrokes = extractImageStrokes(loadedImagePixels.data, loadedImagePixels.width, loadedImagePixels.height, {
    threshold: Number(imageThreshold.value), foreground: imageForeground.value as 'auto' | 'dark' | 'light', maxStrokes: 180, maxPoints: 2400,
  })
  imageImportButton.disabled = imagePreviewStrokes.length === 0
  if (imageOutlineContext) {
    imageOutlineContext.clearRect(0, 0, imageOutlinePreview.width, imageOutlinePreview.height)
    imageOutlineContext.fillStyle = '#080d1a'
    imageOutlineContext.fillRect(0, 0, imageOutlinePreview.width, imageOutlinePreview.height)
    imageOutlineContext.strokeStyle = '#f3c47f'
    imageOutlineContext.lineWidth = 1.5
    imageOutlineContext.lineJoin = 'round'
    imageOutlineContext.lineCap = 'round'
    for (const stroke of imagePreviewStrokes) {
      if (stroke.length < 2) continue
      imageOutlineContext.beginPath()
      stroke.forEach(([x, y], index) => {
        const px = (x + 1) * imageOutlinePreview.width / 2
        const py = (1 - y) * imageOutlinePreview.height / 2
        if (index === 0) imageOutlineContext.moveTo(px, py)
        else imageOutlineContext.lineTo(px, py)
      })
      imageOutlineContext.stroke()
    }
  }
  imageStatus.textContent = imagePreviewStrokes.length
    ? '已识别 ' + imagePreviewStrokes.length + ' 条轮廓线。点击导入后可继续手绘、撤销或发射。'
    : '没有识别到轮廓，请调整阈值或换一张图片。'
}
imageFileInput.addEventListener('change', async () => {
  const generation = ++imageLoadGeneration
  const file = imageFileInput.files?.[0]
  loadedImagePixels = null
  imagePreviewStrokes = []
  if (imageObjectUrl) URL.revokeObjectURL(imageObjectUrl)
  imageObjectUrl = null
  imageSourcePreview.hidden = true
  imageSourcePreview.removeAttribute('src')
  if (imageOutlineContext) imageOutlineContext.clearRect(0, 0, imageOutlinePreview.width, imageOutlinePreview.height)
  imagePreviewEmpty.hidden = false
  imageImportButton.disabled = true
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    imageStatus.textContent = '格式不支持，请选择 PNG、JPG 或 WebP。'
    return
  }
  if (file.size > 10 * 1024 * 1024) {
    imageStatus.textContent = '图片超过 10MB，请先压缩后再导入。'
    return
  }
  let bitmap: ImageBitmap | null = null
  try {
    imageObjectUrl = URL.createObjectURL(file)
    imageSourcePreview.src = imageObjectUrl
    imageSourcePreview.hidden = false
    imagePreviewEmpty.hidden = true
    bitmap = await createImageBitmap(file)
    // A slower decode from an earlier selection must never overwrite the
    // pixels belonging to the latest file chosen by the user.
    if (generation !== imageLoadGeneration) return
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('当前浏览器无法读取图片像素')
    context.clearRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    loadedImagePixels = { data: context.getImageData(0, 0, width, height).data, width, height }
    updateImageTrace()
  } catch (error) {
    if (generation === imageLoadGeneration) {
      imageStatus.textContent = error instanceof Error ? error.message : '图片读取失败，请更换图片。'
    }
  } finally {
    bitmap?.close()
  }
})
imageForeground.addEventListener('change', updateImageTrace)
imageThreshold.addEventListener('input', () => {
  imageThresholdValue.textContent = imageThreshold.value
  updateImageTrace()
})
imageImportButton.addEventListener('click', () => {
  if (!imagePreviewStrokes.length) return
  saveDrawingHistory()
  drawnStrokes = cloneDrawing(imagePreviewStrokes)
  activeStroke = null
  paintDrawnShape()
  document.querySelector('#draw-status')!.textContent = '图片轮廓已导入，共 ' + drawnStrokes.length + ' 笔，可继续手绘或直接发射。'
})

if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resizeDrawCanvas).observe(stage)
else window.addEventListener('resize', resizeDrawCanvas)
resizeDrawCanvas()

document.querySelector('#sound-toggle')!.addEventListener('click', e => {
  const enabled = toggleSound()
  const button = e.currentTarget as HTMLButtonElement
  button.textContent = enabled ? '声音：开' : '声音：关'
  button.setAttribute('aria-pressed', String(enabled))
  if (enabled) unlockAudio()
})
document.querySelector('#auto')!.addEventListener('click', e => {
  auto = !auto
  ;(e.currentTarget as HTMLButtonElement).textContent = auto ? '演示中' : '演示'
  ;(e.currentTarget as HTMLButtonElement).classList.toggle('active', auto)
})
document.querySelector('#pause')!.addEventListener('click', e => {
  paused = !paused
  if (paused) cancelPendingSounds()
  const label = paused ? '▶ 继续' : 'Ⅱ 暂停'
  ;(e.currentTarget as HTMLButtonElement).textContent = label
  document.querySelector<HTMLButtonElement>('#drawer-pause')!.textContent = label
})
document.querySelector('#drawer-pause')!.addEventListener('click', () => document.querySelector<HTMLButtonElement>('#pause')!.click())
document.querySelector('#drawer-clear')!.addEventListener('click', () => document.querySelector<HTMLButtonElement>('#clear')!.click())
document.querySelector('#clear')!.textContent = '清空'
document.querySelector('#clear')!.addEventListener('click', () => {
  cancelPendingSounds()
  for (const group of [...groupParticleCounts.keys()]) disposeParticleGroup(group)
  cinemaPass.uniforms.uFlash.value = 0
  cinemaPass.uniforms.uLinger.value = 0
  persistencePass.damp = 0
  plumes.clear()
  sparks.clear()
  particles.length = 0
  for (const rocket of rockets) {
    rocket.group.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        object.geometry.dispose()
        const material = object.material
        if (Array.isArray(material)) material.forEach(item => item.dispose())
        else material.dispose()
      }
    })
    scene.remove(rocket.group)
  }
  rockets.length = 0
  for (const cloud of smokeClouds) {
    scene.remove(cloud.points)
    cloud.points.geometry.dispose()
    ;(cloud.points.material as THREE.Material).dispose()
    scene.remove(cloud.centerSprite)
    cloud.centerMaterial.dispose()
  }
  smokeClouds.length = 0
  pendingLaunches.length = 0
  pendingBursts.length = 0
  fountainEmitters.length = 0
  showQueue.length = 0
  showRunning = false
})
function restoreViewportRendering() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (activeBackgroundTexture) {
      fitBackgroundTexture(activeBackgroundTexture)
      backgroundMaterial.map = activeBackgroundTexture
      backgroundMaterial.needsUpdate = true
    }
    resize()
    updateBackdrop()
  }))
}
document.addEventListener('fullscreenchange', restoreViewportRendering)
window.addEventListener('orientationchange', restoreViewportRendering)
document.querySelector('#fullscreen')!.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    const request = document.documentElement.requestFullscreen?.()
    request?.catch(() => { /* Browser permission denial leaves the normal viewport usable. */ })
  } else {
    const exit = document.exitFullscreen?.()
    exit?.catch(() => { /* Browser-level fullscreen exit denial is non-fatal. */ })
  }
})
const showSelect = document.querySelector<HTMLSelectElement>('#show-plan')!
const showDescription = document.querySelector<HTMLElement>('#show-description')!
for (const plan of SHOW_PLANS) {
  const option = document.createElement('option')
  option.value = plan.id
  option.textContent = plan.name
  showSelect.append(option)
}
showSelect.addEventListener('change', () => {
  showDescription.textContent = getShowPlan(showSelect.value).description
})
document.querySelector('#launch-show')!.addEventListener('click', () => { unlockAudio(); enterViewingMode(); launchShow() })
document.querySelector('#export-show')!.addEventListener('click', () => {
  const plan = getShowPlan(showSelect.value || 'fan')
  const project = createShowProjectFromPlan(plan, tint())
  const errors = validateShowProject(project)
  if (errors.length) { window.alert(`演出项目无法导出：${errors.join('；')}`); return }
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `fire-realm-${project.id}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
})
const presetSelect = document.querySelector<HTMLSelectElement>('#firework-preset')!
const presetDescription = document.querySelector<HTMLElement>('#firework-description')!
for (const preset of FIREWORK_PRESETS) {
  const option = document.createElement('option')
  option.value = preset.id
  option.textContent = preset.name + ' · ' + preset.englishName
  presetSelect.append(option)
}
presetSelect.addEventListener('change', () => {
  selectedPresetId = presetSelect.value
  const chosen = getFireworkPreset(selectedPresetId)
  presetDescription.textContent = chosen.description + (chosen.color ? '（固定颜色）' : '')
  // 换烟花时回到“原”配色，免得之前点过的颜色让每种烟花看起来一样。
  document.querySelector<HTMLButtonElement>('.color-auto')?.click()
})
document.querySelectorAll<HTMLButtonElement>('.color').forEach(btn => btn.addEventListener('click', () => {
  document.querySelector('.color.active')?.classList.remove('active')
  btn.classList.add('active')
  selectedColor = btn.dataset.color || AUTO_COLOR
  if (drawnStrokes.length) paintDrawnShape()
}))
document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(btn => btn.addEventListener('click', () => {
  document.querySelector('[data-quality].active')?.classList.remove('active')
  btn.classList.add('active')
  quality = btn.dataset.quality as Quality
  const drawerQuality = document.querySelector<HTMLSelectElement>('#drawer-quality')
  if (drawerQuality) drawerQuality.value = quality
  adaptivePixelRatio = null
  adaptiveDprState = { lowFpsStreak: 0, highFpsStreak: 0 }
  configureVisualPipeline()
  resize()
}))
document.querySelector<HTMLInputElement>('#power')!.addEventListener('input', e => {
  power = Number((e.target as HTMLInputElement).value)
  document.querySelector('#power-value')!.textContent = ['小型', '中等', '大型'][power]
})
document.querySelector<HTMLSelectElement>('#drawer-quality')!.addEventListener('change', e => {
  const value = (e.target as HTMLSelectElement).value
  document.querySelector<HTMLButtonElement>(`[data-quality="${value}"]`)?.click()
})
document.querySelector<HTMLInputElement>('#physics-scale')!.addEventListener('input', e => {
  physicsGravityMultiplier = Number((e.target as HTMLInputElement).value) / 100
  document.querySelector('#physics-scale-value')!.textContent = Math.round(physicsGravityMultiplier * 100) + '%'
})
document.querySelector<HTMLInputElement>('#bloom-strength')!.addEventListener('input', e => {
  bloomStrengthMultiplier = Number((e.target as HTMLInputElement).value) / 100
  document.querySelector('#bloom-strength-value')!.textContent = Math.round(bloomStrengthMultiplier * 100) + '%'
  configureVisualPipeline()
})

const activePointers = new Map<number, { x: number; y: number }>()
let pinchStartDistance = 0
let pinchStartZoom = cameraDistance
let gestureWasPinch = false

renderer.domElement.addEventListener('pointerdown', e => {
  unlockAudio()
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  renderer.domElement.setPointerCapture(e.pointerId)
  if (activePointers.size === 2) {
    gestureWasPinch = true
    drag = false
    const points = [...activePointers.values()]
    pinchStartDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
    pinchStartZoom = cameraDistance
  } else if (activePointers.size === 1) {
    drag = true
    previous = { x: e.clientX, y: e.clientY }
    pointerStart = { x: e.clientX, y: e.clientY }
  }
})
renderer.domElement.addEventListener('pointermove', e => {
  if (!activePointers.has(e.pointerId)) return
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (activePointers.size >= 2) {
    const points = [...activePointers.values()]
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
    if (pinchStartDistance > 0 && distance > 0) {
      cameraDistance = THREE.MathUtils.clamp(pinchStartZoom * pinchStartDistance / distance, 16, 70)
      updateCamera()
    }
    return
  }
  if (!drag) return
  const dx = e.clientX - previous.x, dy = e.clientY - previous.y
  if (Math.abs(dx) + Math.abs(dy) > 2) {
    yaw -= dx * 0.006
    pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, -0.65, 0.8)
    updateCamera()
  }
  previous = { x: e.clientX, y: e.clientY }
})
renderer.domElement.addEventListener('pointerup', e => {
  const wasSinglePointer = activePointers.size === 1
  const dx = e.clientX - pointerStart.x, dy = e.clientY - pointerStart.y
  activePointers.delete(e.pointerId)
  if (wasSinglePointer && drag && !gestureWasPinch && Math.hypot(dx, dy) < 7) {
    const resultOpen = !document.querySelector<HTMLElement>('#firework-result')!.hidden
    const galleryOpen = !document.querySelector<HTMLElement>('#gallery-panel')!.hidden
    if (!resultOpen && !galleryOpen) {
      if (!viewingMode) enterViewingMode()
      launchAt(e.clientX, e.clientY)
    }
  }
  drag = false
  pinchStartDistance = 0
  if (activePointers.size === 0) gestureWasPinch = false
})
renderer.domElement.addEventListener('pointercancel', e => {
  activePointers.delete(e.pointerId)
  drag = false
  pinchStartDistance = 0
  if (activePointers.size === 0) gestureWasPinch = false
})
renderer.domElement.addEventListener('wheel', e => {
  cameraDistance = THREE.MathUtils.clamp(cameraDistance + e.deltaY * 0.025, 16, 70)
  updateCamera()
}, { passive: true })

// 打开页面时先在后台把烟花要用的着色器编译好，第一发就不会卡一下。
// 同一轮脚本里生成、编译、清掉，画面上看不到任何东西。
burst(new THREE.Vector3(0, 14, -16), 0, 'peony', 24, false)
renderer.setRenderTarget(getVisualEffectsProfile(quality, IS_TOUCH_DEVICE, getCurrentRenderProfile().tier).bloomEnabled ? composer.readBuffer : null)
renderer.compile(scene, camera)
renderer.setRenderTarget(null)
pinPrograms(renderer.info.programs, pinnedPrograms)
document.querySelector<HTMLButtonElement>('#clear')!.click()
for (const flash of burstFlashes.splice(0)) {
  scene.remove(flash.sprite)
  flash.material.dispose()
}

// 打开别人发来的分享链接：先问一下，点击后再播放（浏览器要求点击后才能出声）。
async function openSharedLink() {
  if (!location.hash.startsWith(SHARE_PREFIX)) return
  const work = await decodeShareCode(location.hash.slice(SHARE_PREFIX.length))
  history.replaceState(null, '', location.pathname + location.search)
  document.querySelector('#shared-panel')?.remove()
  const panel = document.createElement('section')
  panel.id = 'shared-panel'
  panel.className = 'overlay-panel result-panel'
  const title = document.createElement('h2')
  title.textContent = work ? '收到烟花：' + work.title : '这个分享链接无法打开'
  const actions = document.createElement('div')
  actions.className = 'overlay-actions'
  if (work) {
    const play = document.createElement('button')
    play.type = 'button'
    play.className = 'overlay-primary'
    play.textContent = '观看'
    play.addEventListener('click', () => { panel.remove(); unlockAudio(); replayGalleryWork(work) })
    actions.append(play)
  }
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = '关闭'
  close.addEventListener('click', () => panel.remove())
  actions.append(close)
  panel.append(title, actions)
  stage.append(panel)
}
window.addEventListener('hashchange', () => { void openSharedLink() })
void openSharedLink()
