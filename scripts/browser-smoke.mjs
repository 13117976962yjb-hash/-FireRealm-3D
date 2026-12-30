import { spawn } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const port = 4173
const baseUrl = `http://127.0.0.1:${port}`

async function installAudioAudit(page) {
  await page.addInitScript(() => {
    const audit = []
    Object.defineProperty(window, '__fireRealmAudioAudit', { value: audit })
    const NativeAudio = window.Audio
    const AuditedAudio = function (source) {
      const audio = new NativeAudio(source)
      const nativePlay = audio.play.bind(audio)
      audio.play = () => {
        const entry = { src: audio.src, status: 'pending', muted: audio.muted, volume: audio.volume, started: false, maxCurrentTime: 0, duration: null, audio }
        audit.push(entry)
        audio.addEventListener('playing', () => { entry.started = true }, { once: true })
        const recordProgress = () => {
          entry.maxCurrentTime = Math.max(entry.maxCurrentTime, Number.isFinite(audio.currentTime) ? audio.currentTime : 0)
          entry.duration = Number.isFinite(audio.duration) ? audio.duration : entry.duration
        }
        audio.addEventListener('timeupdate', recordProgress)
        audio.addEventListener('ended', () => { recordProgress(); entry.ended = true }, { once: true })
        const result = nativePlay()
        result.then(
          () => { entry.status = 'accepted' },
          error => { entry.status = `rejected:${error?.name ?? 'unknown'}` },
        )
        return result
      }
      return audio
    }
    AuditedAudio.prototype = NativeAudio.prototype
    Object.setPrototypeOf(AuditedAudio, NativeAudio)
    window.Audio = AuditedAudio
  })
}

async function assertAudioRuntime(page, responses, context) {
  // A resolved play() promise alone is insufficient: verify that the unmuted
  // media element decoded data and its playback clock actually advanced.
  try {
    await page.waitForFunction(() =>
      ['840511-rocket-launch.ogg', 'single-firework-burst.ogg'].every(file => {
        const audit = window.__fireRealmAudioAudit ?? []
        return audit.some(entry =>
          entry.src.includes(file) && entry.status === 'accepted' && !entry.muted &&
          entry.volume > 0 && entry.started && entry.maxCurrentTime > 0.04,
        )
      }),
    null, { timeout: 8_000 })
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      audit: (window.__fireRealmAudioAudit ?? []).map(entry => ({
        src: entry.src, status: entry.status, muted: entry.muted, volume: entry.volume,
        started: entry.started, maxCurrentTime: entry.maxCurrentTime, ended: entry.ended,
        paused: entry.audio?.paused, readyState: entry.audio?.readyState,
        networkState: entry.audio?.networkState, currentTime: entry.audio?.currentTime,
        duration: entry.duration ?? entry.audio?.duration, error: entry.audio?.error?.code,
      })),
    }))
    throw new Error(`${context}: unmuted audio failed to decode/progress: ${JSON.stringify({ diagnostic, responses }, null, 2)}; ${error instanceof Error ? error.message : String(error)}`)
  }
  const audit = await page.evaluate(() => (window.__fireRealmAudioAudit ?? []).map(entry => ({
    src: entry.src,
    status: entry.status,
    muted: entry.muted,
    volume: entry.volume,
    started: entry.started,
    maxCurrentTime: entry.maxCurrentTime,
    ended: entry.ended,
    paused: entry.audio?.paused,
    readyState: entry.audio?.readyState,
    currentTime: entry.audio?.currentTime,
    duration: entry.duration ?? entry.audio?.duration,
  })))
  const required = ['840511-rocket-launch.ogg', 'single-firework-burst.ogg']
  const missing = required.filter(file => !audit.some(entry =>
    entry.src.includes(file) && entry.status === 'accepted' && !entry.muted &&
    entry.volume > 0 && entry.started && entry.maxCurrentTime > 0.04,
  ))
  const missingResponses = required.filter(file => !responses.some(item =>
    item.url.includes(file) && item.status >= 200 && item.status < 300,
  ))
  const failedResponses = responses.filter(item => item.status < 200 || item.status >= 300)
  if (missing.length || missingResponses.length || failedResponses.length) {
    throw new Error(`${context}: audio runtime failed: ${JSON.stringify({ missing, missingResponses, failedResponses, audit })}`)
  }
  return audit
}
const mainSource = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8')
const composerRenderCalls = (mainSource.match(/composer\.render\(\)/g) ?? []).length
const directRenderCalls = (mainSource.match(/renderer\.render\(scene, camera\)/g) ?? []).length
if (composerRenderCalls !== 1 || directRenderCalls !== 1) {
  throw new Error(`Expected one composer render path and one low-quality direct render path; got composer=${composerRenderCalls}, direct=${directRenderCalls}`)
}
if (!mainSource.includes('renderer.autoClear = true') || !mainSource.includes('alpha: false') || !mainSource.includes('new OutputPass()')) {
  throw new Error('Renderer clear, opaque canvas, or final OutputPass configuration is missing')
}
// Launch Vite directly rather than through npm/sh so cleanup cannot leave orphan child processes.
const server = spawn(process.execPath, ['./node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, CI: '1' },
})
let serverOutput = ''
server.stdout.on('data', chunk => { serverOutput += chunk.toString() })
server.stderr.on('data', chunk => { serverOutput += chunk.toString() })

async function waitForServer() {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl)
      if (response.ok) return
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`Vite did not become ready.
${serverOutput}`)
}

let browser
try {
  await waitForServer()
  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const pageErrors = []
  const consoleErrors = []
  const desktopAudioResponses = []
  page.on('response', response => {
    if (/\/(?:audio|audio-review)\//.test(response.url())) {
      desktopAudioResponses.push({ url: response.url(), status: response.status() })
    }
  })
  await installAudioAudit(page)
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 30_000 })
  await page.waitForSelector('#stage canvas', { timeout: 15_000 })
  await page.waitForFunction(() => !document.querySelector('#loading'), { timeout: 15_000 })
  await page.waitForFunction(() => document.querySelector('#stage-hint')?.classList.contains('is-faded'), { timeout: 5_000 })
  const overlayAboveToolbar = await page.evaluate(() =>
    Number(getComputedStyle(document.querySelector('#firework-result')).zIndex) >
    Number(getComputedStyle(document.querySelector('#stage-toolbar')).zIndex))
  if (!overlayAboveToolbar) throw new Error('Save-result overlay must render above the floating toolbar')
  const toolbarReady = await page.evaluate(() => {
    const toolbar = document.querySelector('#stage-toolbar')
    return Boolean(toolbar &&
      toolbar.contains(document.querySelector('#launch')) &&
      toolbar.contains(document.querySelector('#auto')) &&
      toolbar.contains(document.querySelector('#firework-preset')) &&
      toolbar.contains(document.querySelector('.colors')) &&
      toolbar.contains(document.querySelector('.quality')) &&
      toolbar.contains(document.querySelector('#pause')) &&
      toolbar.contains(document.querySelector('#clear')))
  })
  if (!toolbarReady) throw new Error('High-frequency firework controls are not all in the bottom toolbar')

  // Desktop controls must float over, not shrink, the main drawing stage.
  const desktopStageBefore = await page.locator('#stage').boundingBox()
  const desktopPanel = page.locator('#control-panel')
  if (await desktopPanel.isVisible()) throw new Error('Desktop control panel should start collapsed')
  await page.locator('#panel-reopen').click()
  await desktopPanel.waitFor({ state: 'visible' })
  const desktopPanelRect = await desktopPanel.boundingBox()
  if (!desktopStageBefore || !desktopPanelRect || desktopStageBefore.width < 1200) {
    throw new Error(`Desktop canvas was unexpectedly narrowed by controls: ${JSON.stringify({ desktopStageBefore, desktopPanelRect })}`)
  }
  await page.locator('#panel-collapse').click()
  await desktopPanel.waitFor({ state: 'hidden' })
  if (!(await page.locator('#panel-reopen').isVisible())) throw new Error('Desktop panel reopen control is missing')
  await page.locator('#panel-reopen').click()
  await desktopPanel.waitFor({ state: 'visible' })
  await page.locator('#immersive-toggle').click()
  if (!(await page.evaluate(() => document.documentElement.classList.contains('firework-immersive')))) throw new Error('Immersive mode did not hide the interface')
  if (!(await page.locator('#immersive-exit').isVisible())) throw new Error('Immersive restore control is missing')
  await page.locator('#immersive-exit').click()
  if (await page.evaluate(() => document.documentElement.classList.contains('firework-immersive'))) throw new Error('Immersive mode did not restore the interface')
  const desktopStageAfter = await page.locator('#stage').boundingBox()
  if (!desktopStageAfter || Math.abs(desktopStageAfter.width - desktopStageBefore.width) > 2) {
    throw new Error(`Desktop stage width changed when toggling controls: ${JSON.stringify({ desktopStageBefore, desktopStageAfter })}`)
  }

  const canvas = page.locator('#stage canvas').first()
  const dimensions = await canvas.evaluate(element => ({ width: element.width, height: element.height }))
  if (dimensions.width < 320 || dimensions.height < 240) {
    throw new Error(`Renderer canvas has invalid dimensions: ${JSON.stringify(dimensions)}`)
  }

  await page.locator('#launch').click()
  await page.waitForFunction(() => document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })
  await page.waitForFunction(() => Number(document.querySelector('#particle-value')?.textContent ?? 0) > 0, {
    timeout: 15_000,
    message: 'Launch entered viewing mode but no burst particles appeared within 15 seconds; inspect rocket flight, burst scheduling, and browser console logs.',
  })
  const desktopAudioAudit = await assertAudioRuntime(page, desktopAudioResponses, 'Desktop')
  // A non-zero particle count proves the launch reached its aerial burst, creating the smoke shader.
  // Capture the smoke lifecycle, not one arbitrary frame.
  await page.waitForTimeout(250)
  await mkdir('artifacts', { recursive: true })
  await page.screenshot({ path: 'artifacts/fire-realm-desktop-burst-early.png', fullPage: true })
  await page.waitForTimeout(900)
  await page.screenshot({ path: 'artifacts/fire-realm-desktop-burst-mid.png', fullPage: true })
  await page.waitForTimeout(1700)
  await page.screenshot({ path: 'artifacts/fire-realm-desktop-burst-late.png', fullPage: true })

  const glState = await canvas.evaluate(element => {
    const gl = element.getContext('webgl2')
    if (!gl) return { available: false, contextLost: true, error: -1 }
    return { available: true, contextLost: gl.isContextLost(), error: gl.getError() }
  })
  if (!glState.available || glState.contextLost || glState.error !== 0) {
    throw new Error(`WebGL runtime check failed: ${JSON.stringify(glState)}`)
  }

  await page.locator('#return-create').click()
  await page.waitForFunction(() => !document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })

  // Diagnostic A/B: desktop balanced mode uses EffectComposer + Bloom;
  // power-saving mode uses the direct renderer. Capture the same burst in
  // both paths so a post-processing visibility regression cannot hide.
  await page.waitForFunction(() => Number(document.querySelector('#particle-value')?.textContent ?? 0) === 0, { timeout: 8_000 })
  await page.locator('#toolbar-quality [data-quality="省电"]').click()
  await page.locator('#launch').click()
  await page.waitForFunction(() => document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })
  await page.waitForFunction(() => Number(document.querySelector('#particle-value')?.textContent ?? 0) > 0, { timeout: 15_000 })
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'artifacts/fire-realm-desktop-direct-render-burst.png', fullPage: true })
  const directRenderParticleCount = await page.locator('#particle-value').textContent()
  await page.locator('#return-create').click()
  await page.waitForFunction(() => !document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })
  await page.locator('#toolbar-quality [data-quality="均衡"]').click()

  // Sky sketch: draw two strokes directly on the sky and let them launch by themselves.
  await page.locator('#sketch-open').click()
  const sketchBounds = await page.locator('#sketch-canvas').boundingBox()
  if (!sketchBounds) throw new Error('Sky sketch canvas is not visible')
  for (const [from, to] of [[0.3, 0.4], [0.6, 0.7]]) {
    await page.mouse.move(sketchBounds.x + sketchBounds.width * from, sketchBounds.y + sketchBounds.height * 0.3)
    await page.mouse.down()
    await page.mouse.move(sketchBounds.x + sketchBounds.width * to, sketchBounds.y + sketchBounds.height * 0.5, { steps: 4 })
    await page.mouse.up()
  }
  await page.waitForFunction(() => Number(document.querySelector('#stage')?.dataset.sketchBurstCount ?? 0) > 0, { timeout: 30_000 })
  await page.locator('#sketch-close').click()
  await page.locator('#clear').click()

  // Exercise the real hand-drawing path: draw a star, launch it, and prove
  // that a custom rocket and a custom-shaped burst were actually created.
  await page.locator('#draw-mode').click()
  const drawingCanvas = page.locator('#stage canvas.draw-canvas')
  const drawingBounds = await drawingCanvas.boundingBox()
  if (!drawingBounds) throw new Error('Drawing canvas is not visible for custom-firework test')
  const star = Array.from({ length: 11 }, (_, index) => {
    const angle = -Math.PI / 2 + index * Math.PI / 5
    const radius = index === 10 ? 0.34 : (index % 2 === 0 ? 0.34 : 0.15)
    return {
      x: drawingBounds.x + drawingBounds.width * (0.5 + Math.cos(angle) * radius),
      y: drawingBounds.y + drawingBounds.height * (0.5 - Math.sin(angle) * radius),
    }
  })
  await page.mouse.move(star[0].x, star[0].y)
  await page.mouse.down()
  for (const point of star.slice(1)) await page.mouse.move(point.x, point.y, { steps: 3 })
  await page.mouse.up()
  await page.locator('#draw-launch').click()
  await page.waitForFunction(() => Number(document.querySelector('#stage')?.dataset.customRocketCount ?? 0) > 0, { timeout: 5_000 })
  await page.waitForFunction(() => document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })
  const drawingOverlayVisibility = await drawingCanvas.evaluate(element => getComputedStyle(element).visibility)
  if (drawingOverlayVisibility !== 'hidden') throw new Error('Drawing preview overlay remains visible during viewing mode')
  await page.waitForFunction(() => Number(document.querySelector('#stage')?.dataset.customBurstCount ?? 0) > 0, { timeout: 10_000 })
  const customBurst = await page.locator('#stage').evaluate(element => ({
    rocketCount: element.dataset.customRocketCount,
    burstCount: element.dataset.customBurstCount,
    sampleCount: element.dataset.customBurstSamples,
  }))
  if (Number(customBurst.sampleCount) < 100) throw new Error(`Custom burst did not retain enough outline samples: ${JSON.stringify(customBurst)}`)
  await page.screenshot({ path: 'artifacts/fire-realm-desktop-custom-burst-early.png', fullPage: true })
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'artifacts/fire-realm-desktop-custom-burst-mid.png', fullPage: true })
  await page.waitForTimeout(900)
  await page.screenshot({ path: 'artifacts/fire-realm-desktop-custom-burst-late.png', fullPage: true })
  await page.locator('#return-create').click()
  await page.waitForFunction(() => !document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })

  const fatalConsole = consoleErrors.filter(message =>
    /THREE\.WebGLProgram|Shader Error|GL_INVALID|WebGL.*error|Uncaught/i.test(message),
  )
  if (pageErrors.length || fatalConsole.length) {
    throw new Error(`Browser runtime errors:\npage: ${pageErrors.join('\n')}\nconsole: ${fatalConsole.join('\n')}`)
  }

  // 分享链接端到端：打开链接 → 观看 → 保存 → 从作品库分享 → 打开生成的链接。
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
  const sharePayload = {
    v: 1, k: 'custom', t: '分享测试', p: 'peony', c: '#ffbd65', w: 1, q: '均衡',
    s: [[-500, -500, 500, -500, 500, 500, -500, 500, -500, -500]],
  }
  const appUrl = page.url().split('#')[0]
  await page.goto(`${appUrl}#w=j${Buffer.from(JSON.stringify(sharePayload)).toString('base64url')}`)
  const sharedPanel = page.locator('#shared-panel')
  await sharedPanel.getByText('收到烟花：分享测试').waitFor({ timeout: 10_000 })
  await page.screenshot({ path: 'artifacts/fire-realm-share-received.png' })
  await sharedPanel.getByRole('button', { name: '观看' }).click()
  await sharedPanel.waitFor({ state: 'detached' })
  await page.locator('#result-chip').click({ timeout: 90_000 })
  await page.locator('#result-title').fill('分享往返')
  await page.locator('#result-save').click()
  await page.getByText('已保存到当前浏览器的本机作品库。').waitFor({ timeout: 10_000 })
  await page.locator('#result-gallery').click()
  await page.locator('.gallery-card').filter({ hasText: '分享往返' }).getByRole('button', { name: '分享' }).click()
  await page.getByText('分享链接已复制').waitFor({ timeout: 10_000 })
  const sharedLink = await page.evaluate(() => navigator.clipboard.readText())
  if (!sharedLink.startsWith(`${appUrl}#w=`)) throw new Error(`Unexpected share link: ${sharedLink.slice(0, 120)}`)
  await page.goto(sharedLink)
  await sharedPanel.getByText('收到烟花：分享往返').waitFor({ timeout: 10_000 })
  if (pageErrors.length) throw new Error(`Errors during share flow: ${pageErrors.join('\n')}`)

  console.log(JSON.stringify({ dimensions, glState, directRenderParticleCount, customBurst, drawingOverlayVisibility, desktopAudioAudit, pageErrors, fatalConsole, screenshot: 'artifacts/fire-realm-browser-smoke.png' }, null, 2))

  // Release the desktop WebGL context before creating mobile contexts. SwiftShader
  // has a small context budget in CI; keeping three canvases alive can make the
  // final 320px regression page fail before its renderer is initialized.
  await page.close()

  // Emulate a touch-first Android-sized viewport as a responsive/input regression check.
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  try {
    const mobilePage = await mobileContext.newPage()
    const mobileErrors = []
    const mobileAudioResponses = []
    mobilePage.on('pageerror', error => mobileErrors.push(error.message))
    mobilePage.on('response', response => {
      if (/\/(?:audio|audio-review)\//.test(response.url())) {
        mobileAudioResponses.push({ url: response.url(), status: response.status() })
      }
    })
    await installAudioAudit(mobilePage)
    await mobilePage.goto(baseUrl, { waitUntil: 'networkidle', timeout: 30_000 })
    await mobilePage.waitForSelector('#stage canvas', { timeout: 15_000 })
    const mobilePanel = mobilePage.locator('#control-panel')
    const mobileReopen = mobilePage.locator('#panel-reopen')
    if (await mobilePanel.isVisible()) throw new Error('Mobile control panel should start collapsed')
    if (!(await mobileReopen.isVisible())) throw new Error('Mobile panel reopen control is missing')
    await mobileReopen.tap()
    await mobilePanel.waitFor({ state: 'visible' })
    await mobilePage.locator('#launch').tap()
    await mobilePage.waitForFunction(() => document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })
    await mobilePage.waitForFunction(() => Number(document.querySelector('#particle-value')?.textContent ?? 0) > 0, { timeout: 8_000 })
    const mobileAudioAudit = await assertAudioRuntime(mobilePage, mobileAudioResponses, 'Touch viewport')
    const mobileToolbarLayout = await mobilePage.evaluate(() => {
      const ids = ['#toolbar-launch', '#toolbar-preset', '#toolbar-actions', '#panel-reopen', '#toolbar-colors', '#toolbar-quality', '#immersive-toggle']
      const items = ids.map(id => {
        const element = document.querySelector(id)
        if (!element) return { id, missing: true }
        const rect = element.getBoundingClientRect()
        return { id, display: getComputedStyle(element).display, x: rect.x, y: rect.y, width: rect.width, height: rect.height }
      }).filter(item => !item.missing && item.display !== 'none' && item.width > 0 && item.height > 0)
      const overlaps = []
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j]
        if (Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
            Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1) overlaps.push([a.id, b.id])
      }
      return { display: getComputedStyle(document.querySelector('#stage-toolbar')).display, items, overlaps }
    })
    if (mobileToolbarLayout.display !== 'grid' || mobileToolbarLayout.overlaps.length) {
      throw new Error(`Mobile viewing toolbar controls overlap: ${JSON.stringify(mobileToolbarLayout)}`)
    }
    await mobilePage.waitForTimeout(250)
    await mkdir('artifacts', { recursive: true })
    await mobilePage.screenshot({ path: 'artifacts/fire-realm-mobile-burst-early.png', fullPage: true })
    await mobilePage.waitForTimeout(900)
    await mobilePage.screenshot({ path: 'artifacts/fire-realm-mobile-burst-mid.png', fullPage: true })
    await mobilePage.waitForTimeout(1700)
    await mobilePage.screenshot({ path: 'artifacts/fire-realm-mobile-burst-late.png', fullPage: true })
    const mobileState = await mobilePage.locator('#stage canvas').first().evaluate(element => {
      const gl = element.getContext('webgl2')
      return {
        width: element.width,
        height: element.height,
        viewportWidth: window.innerWidth,
        contextAvailable: Boolean(gl),
        contextLost: gl ? gl.isContextLost() : true,
        glError: gl ? gl.getError() : -1,
        renderTier: document.querySelector('#stage').dataset.renderTier,
        renderPixelRatio: Number(document.querySelector('#stage').dataset.renderPixelRatio),
        particleLimit: Number(document.querySelector('#stage').dataset.particleLimit),
      }
    })
    if (mobileState.width < 160 || mobileState.height < 240 || !mobileState.contextAvailable || mobileState.contextLost || mobileState.glError !== 0) {
      throw new Error(`Mobile WebGL check failed: ${JSON.stringify(mobileState)}`)
    }
    if (!String(mobileState.renderTier).startsWith('mobile-') || mobileState.renderPixelRatio > 1.5 || mobileState.particleLimit < 850) {
      throw new Error(`Mobile adaptive render profile failed: ${JSON.stringify(mobileState)}`)
    }
    if (mobileErrors.length) throw new Error(`Mobile browser errors: ${mobileErrors.join('\
')}`)
    await mobilePage.locator('#return-create').tap()
    await mobilePage.waitForFunction(() => !document.documentElement.classList.contains('firework-viewing'), { timeout: 5_000 })

    // Verify the control panel can be collapsed after the launch workflow,
    // then reopened as a bounded, internally scrollable mobile bottom sheet.
    if (await mobilePanel.isVisible()) {
      await mobilePage.locator('#panel-collapse').tap()
      await mobilePanel.waitFor({ state: 'hidden' })
    }
    const beforePanel = await mobilePage.locator('#stage').boundingBox()
    await mobileReopen.tap()
    await mobilePanel.waitFor({ state: 'visible' })
    const panelLayout = await mobilePage.evaluate(() => {
      const stage = document.querySelector('#stage').getBoundingClientRect()
      const panel = document.querySelector('#control-panel').getBoundingClientRect()
      return {
        stage: { top: stage.top, height: stage.height, width: stage.width },
        panel: { top: panel.top, height: panel.height, width: panel.width },
        viewportHeight: window.innerHeight,
        clearStageRatio: Math.max(0, panel.top - stage.top) / stage.height,
        panelMaxHeight: getComputedStyle(document.querySelector('#control-panel')).maxHeight,
        panelOverflowY: getComputedStyle(document.querySelector('#control-panel')).overflowY,
      }
    })
    const toolbarBounds = await mobilePage.locator('#stage-toolbar').boundingBox()
    if (panelLayout.panel.height < panelLayout.viewportHeight * 0.18 ||
        panelLayout.panel.height > panelLayout.viewportHeight * 0.27 ||
        panelLayout.clearStageRatio < 0.667 ||
        panelLayout.panel.top <= panelLayout.stage.top ||
        panelLayout.panelOverflowY !== 'auto' ||
        (toolbarBounds && toolbarBounds.y + toolbarBounds.height >= panelLayout.panel.top)) {
      throw new Error(`Mobile settings drawer does not preserve two-thirds canvas visibility or overlaps toolbar: ${JSON.stringify({ panelLayout, toolbarBounds })}`)
    }
    await mobilePage.locator('#panel-collapse').tap()
    await mobilePage.waitForFunction(() => document.querySelector('#control-panel').getAttribute('aria-hidden') === 'true')
    const afterCollapse = await mobilePage.locator('#stage canvas').first().evaluate(element => ({ width: element.width, height: element.height }))
    if (afterCollapse.width < 160 || afterCollapse.height < 240) throw new Error(`Canvas failed to resize after collapsing controls: ${JSON.stringify(afterCollapse)}`)
    console.log(JSON.stringify({ mobileState, panelLayout, mobileToolbarLayout, afterCollapse, mobileAudioAudit, mobileErrors, screenshot: 'artifacts/fire-realm-mobile-smoke.png' }, null, 2))
  } finally {
    await mobileContext.close()
  }

  // Narrow Android viewport regression: verify no horizontal overflow and
  // that the bottom drawer preserves at least two-thirds of the stage.
  const narrowContext = await browser.newContext({
    viewport: { width: 320, height: 720 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  try {
    const narrowPage = await narrowContext.newPage()
    await narrowPage.goto(baseUrl, { waitUntil: 'networkidle', timeout: 30_000 })
    await narrowPage.waitForSelector('#stage canvas', { timeout: 15_000 })
    const narrowInitial = await narrowPage.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      panelHidden: getComputedStyle(document.querySelector('#control-panel')).display === 'none',
      canvas: {
        width: document.querySelector('#stage canvas').width,
        height: document.querySelector('#stage canvas').height,
      },
      renderTier: document.querySelector('#stage').dataset.renderTier,
      renderPixelRatio: Number(document.querySelector('#stage').dataset.renderPixelRatio),
      particleLimit: Number(document.querySelector('#stage').dataset.particleLimit),
    }))
    if (narrowInitial.canvas.width < 160 || narrowInitial.canvas.height < 240) {
      throw new Error(`Narrow mobile canvas backing size is too small: ${JSON.stringify(narrowInitial)}`)
    }
    if (narrowInitial.documentWidth > narrowInitial.viewportWidth) {
      throw new Error(`Narrow mobile layout has horizontal overflow: ${JSON.stringify(narrowInitial)}`)
    }
    if (!narrowInitial.panelHidden) throw new Error('Narrow mobile control panel should start collapsed')
    const settingsButton = narrowPage.locator('#settings-open')
    if (!(await settingsButton.isVisible())) throw new Error('Topbar settings entry is missing on narrow mobile')
    await settingsButton.tap()
    await narrowPage.locator('#control-panel').waitFor({ state: 'visible' })
    const advancedControlsVisible = await narrowPage.locator('#drawer-quality').isVisible() && await narrowPage.locator('#physics-scale').isVisible() && await narrowPage.locator('#bloom-strength').isVisible() && await narrowPage.locator('#drawer-pause').isVisible() && await narrowPage.locator('#drawer-clear').isVisible()
    if (!advancedControlsVisible) throw new Error('Physics/Bloom advanced controls are missing from the settings drawer')
    const drawerGeometry = await narrowPage.locator('#control-panel').evaluate(el => {
      const rect = el.getBoundingClientRect()
      return { height: rect.height, viewportHeight: window.innerHeight, overflowY: getComputedStyle(el).overflowY }
    })
    if (drawerGeometry.height < drawerGeometry.viewportHeight * 0.18 ||
        drawerGeometry.height > drawerGeometry.viewportHeight * 0.27 ||
        drawerGeometry.overflowY !== 'auto') {
      throw new Error(`Mobile settings drawer is clipped or oversized: ${JSON.stringify(drawerGeometry)}`)
    }
    await narrowPage.locator('#panel-collapse').tap()
    await narrowPage.locator('#control-panel').waitFor({ state: 'hidden' })
    if (!(await narrowPage.locator('#panel-reopen').isVisible())) throw new Error('Collapsed settings drawer has no reopen control')
    if (!String(narrowInitial.renderTier).startsWith('mobile-') || narrowInitial.renderPixelRatio > 1.5 || narrowInitial.particleLimit < 850) {
      throw new Error(`Narrow mobile adaptive render profile failed: ${JSON.stringify(narrowInitial)}`)
    }
    await narrowPage.locator('#panel-reopen').tap()
    const narrowPanel = narrowPage.locator('#control-panel')
    await narrowPanel.waitFor({ state: 'visible' })
    const narrowLayout = await narrowPage.evaluate(() => {
      const stage = document.querySelector('#stage').getBoundingClientRect()
      const panel = document.querySelector('#control-panel').getBoundingClientRect()
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        stageHeight: stage.height,
        panelHeight: panel.height,
        clearStageRatio: Math.max(0, panel.top - stage.top) / stage.height,
        panelMaxHeight: getComputedStyle(document.querySelector('#control-panel')).maxHeight,
        panelPosition: getComputedStyle(document.querySelector('#control-panel')).position,
        panelOverflowY: getComputedStyle(document.querySelector('#control-panel')).overflowY,
        toolbarVisible: getComputedStyle(document.querySelector('#stage-toolbar')).display !== 'none',
      }
    })
    if (narrowLayout.panelPosition !== 'absolute' || narrowLayout.panelOverflowY !== 'auto' || !narrowLayout.toolbarVisible) {
      throw new Error(`Narrow mobile drawer or toolbar styles are not applied: ${JSON.stringify(narrowLayout)}`)
    }
    if (narrowLayout.documentWidth > narrowLayout.viewportWidth) {
      throw new Error(`Narrow mobile controls cause horizontal overflow: ${JSON.stringify(narrowLayout)}`)
    }
    const toolbarLayout = await narrowPage.locator('#stage-toolbar').evaluate(element => {
      const root = element.getBoundingClientRect()
      const ids = ['#toolbar-launch', '#toolbar-preset', '#toolbar-colors', '#toolbar-actions', '#toolbar-quality', '#immersive-toggle']
      const controls = ids.map(id => {
        const node = document.querySelector(id)
        const rect = node.getBoundingClientRect()
        return { id, visible: getComputedStyle(node).display !== 'none' && rect.width > 0, inside: rect.left >= root.left - 1 && rect.right <= root.right + 1 }
      })
      return { clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, controls }
    })
    if (toolbarLayout.scrollWidth > toolbarLayout.clientWidth + 1 || toolbarLayout.controls.some(item => !item.visible || !item.inside)) {
      throw new Error(`Mobile toolbar controls are clipped: ${JSON.stringify(toolbarLayout)}`)
    }
    if (narrowLayout.clearStageRatio < 0.667 || narrowLayout.panelHeight > 170) {
      throw new Error(`Narrow mobile controls obscure more than one-third of the canvas: ${JSON.stringify(narrowLayout)}`)
    }
    const narrowToolbar = await narrowPage.locator('#stage-toolbar').boundingBox()
    const narrowPanelBox = await narrowPanel.boundingBox()
    if (narrowToolbar && narrowPanelBox && narrowToolbar.y + narrowToolbar.height >= narrowPanelBox.y) {
      throw new Error(`Narrow mobile toolbar overlaps the settings drawer: ${JSON.stringify({ narrowToolbar, narrowPanelBox })}`)
    }
    const drawingLaunch = narrowPage.locator('#draw-launch')
    await drawingLaunch.scrollIntoViewIfNeeded()
    const drawingLaunchReachable = await drawingLaunch.evaluate(element => {
      const panel = document.querySelector('#control-panel').getBoundingClientRect()
      const control = element.getBoundingClientRect()
      return control.top >= panel.top && control.bottom <= panel.bottom
    })
    if (!(await drawingLaunch.isVisible()) || !drawingLaunchReachable) throw new Error('Drawing launch control is not reachable inside the scrollable narrow mobile drawer')
    await narrowPanel.evaluate(element => { element.scrollTop = 0 })
    if (!(await narrowPage.locator('#panel-collapse').isVisible())) throw new Error('Settings drawer close control is not reachable after scrolling back to top')
    await narrowPage.setViewportSize({ width: 800, height: 360 })
    await narrowPage.waitForTimeout(150)
    const landscapeState = await narrowPage.locator('#stage').evaluate(element => ({
      tier: element.dataset.renderTier,
      pixelRatio: Number(element.dataset.renderPixelRatio),
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    }))
    if (!String(landscapeState.tier).startsWith('mobile-') || landscapeState.pixelRatio > 1.5 || landscapeState.width <= landscapeState.height) {
      throw new Error(`Touch landscape viewport lost the mobile render cap: ${JSON.stringify(landscapeState)}`)
    }
    console.log(JSON.stringify({ narrowInitial, narrowLayout, toolbarLayout, landscapeState, drawingLaunchReachable: true }, null, 2))
  } finally {
    await narrowContext.close()
  }
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}
