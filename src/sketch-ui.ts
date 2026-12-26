/** “画烟花”模式的界面：直接在夜空上画，抬笔后自动发射。 */
import { RAINBOW, type SketchStroke } from './sketch'

const COLORS = ['#ffbd65', '#ff4d6d', '#ff7ad9', '#b79cff', '#66d9ff', '#6dffb0', '#ffffff', RAINBOW]
const AUTO_DELAY_MS = 1300

export function setupSketchMode(stage: HTMLElement, hooks: { onEnter: () => void; onLaunch: (strokes: SketchStroke[]) => boolean }) {
  const root = document.documentElement
  const open = document.createElement('button')
  open.type = 'button'
  open.id = 'sketch-open'
  open.textContent = '✎ 画烟花'

  const layer = document.createElement('div')
  layer.id = 'sketch-layer'
  layer.hidden = true
  layer.innerHTML = `
    <canvas id="sketch-canvas" aria-label="在夜空上画烟花"></canvas>
    <p id="sketch-hint">在夜空上画任意图案，抬笔后自动放出</p>
    <div id="sketch-bar">
      <div id="sketch-colors">${COLORS.map((c, i) => `<button type="button" data-color="${c}" class="${i === 0 ? 'active' : ''}" style="--c:${c === RAINBOW ? 'conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red)' : c}" aria-label="${c === RAINBOW ? '彩虹' : '颜色'}"></button>`).join('')}</div>
      <div id="sketch-actions">
        <label><input type="checkbox" id="sketch-auto" checked> 自动发射</label>
        <button type="button" id="sketch-undo">撤销</button>
        <button type="button" id="sketch-launch" disabled>✦ 发射</button>
        <button type="button" id="sketch-close">退出</button>
      </div>
    </div>`
  stage.append(open, layer)

  const canvas = layer.querySelector('canvas')!
  const context = canvas.getContext('2d')!
  const launchButton = layer.querySelector<HTMLButtonElement>('#sketch-launch')!
  const hint = layer.querySelector<HTMLElement>('#sketch-hint')!
  const autoBox = layer.querySelector<HTMLInputElement>('#sketch-auto')!
  let strokes: SketchStroke[] = []
  let color = COLORS[0]
  let pointer: number | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const cancelAuto = () => { clearTimeout(timer); launchButton.classList.remove('counting') }

  function paint() {
    const ratio = Math.min(devicePixelRatio, 2)
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, width, height)
    context.lineCap = context.lineJoin = 'round'
    context.lineWidth = 5
    context.shadowBlur = 16
    for (const stroke of strokes) {
      const points = stroke.points.length > 1 ? stroke.points : [stroke.points[0], stroke.points[0]]
      for (let i = 1; i < points.length; i++) {
        const shade = stroke.color === RAINBOW ? `hsl(${(i / points.length) * 360} 100% 65%)` : stroke.color
        context.strokeStyle = context.shadowColor = shade
        context.beginPath()
        context.moveTo(points[i - 1][0], points[i - 1][1])
        context.lineTo(points[i][0], points[i][1])
        context.stroke()
      }
    }
    launchButton.disabled = strokes.length === 0
  }

  function launch() {
    cancelAuto()
    if (!strokes.length || !hooks.onLaunch(strokes)) return
    strokes = []
    hint.textContent = '放出去了！接着画下一个'
    paint()
  }

  function setOpen(on: boolean) {
    cancelAuto()
    if (on) hooks.onEnter()
    root.classList.toggle('sketch-mode', on)
    layer.hidden = !on
    open.hidden = on
    strokes = []
    pointer = null
    if (on) paint()
  }

  const at = (event: PointerEvent): [number, number] => {
    const rect = canvas.getBoundingClientRect()
    return [event.clientX - rect.left, event.clientY - rect.top]
  }
  canvas.addEventListener('pointerdown', event => {
    if (pointer !== null) return
    cancelAuto()
    pointer = event.pointerId
    canvas.setPointerCapture(pointer)
    strokes.push({ color, points: [at(event)] })
    hint.textContent = ''
    paint()
  })
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return
    strokes[strokes.length - 1].points.push(at(event))
    paint()
  })
  const finish = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return
    pointer = null
    if (autoBox.checked) {
      // 倒计时内再落笔会取消，方便画多笔图案。
      void launchButton.offsetWidth
      launchButton.classList.add('counting')
      timer = setTimeout(launch, AUTO_DELAY_MS)
    }
  }
  canvas.addEventListener('pointerup', finish)
  canvas.addEventListener('pointercancel', finish)
  layer.querySelectorAll<HTMLButtonElement>('[data-color]').forEach(button => button.addEventListener('click', () => {
    layer.querySelector('[data-color].active')?.classList.remove('active')
    button.classList.add('active')
    color = button.dataset.color!
  }))
  autoBox.addEventListener('change', cancelAuto)
  layer.querySelector('#sketch-undo')!.addEventListener('click', () => { cancelAuto(); strokes.pop(); paint() })
  launchButton.addEventListener('click', launch)
  layer.querySelector('#sketch-close')!.addEventListener('click', () => setOpen(false))
  open.addEventListener('click', () => setOpen(true))
  addEventListener('keydown', event => { if (event.key === 'Escape' && !layer.hidden) setOpen(false) })
  addEventListener('resize', () => { if (!layer.hidden) { cancelAuto(); strokes = []; paint() } })
}
