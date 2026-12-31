// 临时自测脚本：只在 claude/tmp-selftest 分支使用，不合并。
import { spawn } from 'node:child_process'
import { copyFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:4173/-FireRealm-3D/'
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function serve() {
  const child = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { stdio: 'ignore', detached: true })
  for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) return () => process.kill(-child.pid) } catch {} await sleep(500) }
  throw new Error('server not ready')
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
async function open(viewport, mobile, noDraw) {
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 })
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  if (noDraw) await page.addInitScript(() => {
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) WebGL2RenderingContext.prototype[name] = () => {}
  })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => !document.querySelector('#loading'))
  return page
}
const click = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel)
async function shot(page, name) {
  const data = await page.screenshot({ type: 'jpeg', quality: 60 })
  console.log(`SHOT ${name} ${data.toString('base64')}`)
}
async function check(name, fn) {
  try { console.log(`RESULT ${name} ${JSON.stringify(await fn())}`) }
  catch (e) { console.log(`RESULT ${name} FAILED ${String(e.message).split('\n')[0]}`) }
}

// 性能：屏蔽绘图命令，只测脚本计算量；CPU 降速 4 倍模拟手机。
async function perf(label) {
  await check(`perf-${label}`, async () => {
    const page = await open({ width: 390, height: 844 }, true, true)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.evaluate(() => { window.__frames = 0; const tick = () => { window.__frames++; requestAnimationFrame(tick) }; tick() })
    await click(page, '#launch'); await click(page, '#auto')
    await sleep(4000)
    const read = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
    const a = await read(), f = await page.evaluate(() => window.__frames)
    await sleep(15000)
    const b = await read(), frames = await page.evaluate(() => window.__frames) - f
    await page.context().close()
    return { fps: +(frames / (b.Timestamp - a.Timestamp)).toFixed(1), scriptMsPerFrame: +((b.ScriptDuration - a.ScriptDuration) * 1000 / frames).toFixed(2), busyPercent: Math.round(100 * (b.TaskDuration - a.TaskDuration) / (b.Timestamp - a.Timestamp)) }
  })
}

let stop = await serve()
await check('landscape-background-panel', async () => {
  const page = await open({ width: 844, height: 390 }, true)
  await click(page, '#background-open'); await sleep(800)
  await shot(page, 'landscape-panel')
  return page.evaluate(() => [...document.querySelectorAll('.background-sheet button, .background-sheet select')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.textContent.trim(), Math.round(r.top), Math.round(r.bottom)] }))
})
await check('upload-delete-photo', async () => {
  const page = await open({ width: 390, height: 844 }, true)
  const png = await page.screenshot()
  await click(page, '#background-open')
  await page.locator('#real-background-file').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png })
  const del = page.locator('#real-background-delete')
  await del.waitFor({ state: 'visible', timeout: 15000 })
  await del.click(); const confirm = await del.textContent(); await del.click(); await sleep(800)
  await page.reload({ waitUntil: 'networkidle' }); await sleep(1500)
  return { confirm, visibleAfterReload: await del.evaluate(e => !e.hidden), options: await page.locator('#real-background-select option').allTextContents() }
})
for (const [name, viewport, mobile] of [['mobile', { width: 390, height: 844 }, true], ['desktop', { width: 1280, height: 720 }, false]]) {
  await check(`burst-${name}`, async () => {
    const page = await open(viewport, mobile)
    await click(page, '#launch')
    await page.waitForFunction(() => Number(document.querySelector('#particle-value').textContent) > 0, null, { timeout: 30000 })
    await sleep(700); await shot(page, `${name}-burst`)
    await sleep(1200); await shot(page, `${name}-late`)
    const fps = await page.locator('#fps-value').textContent()
    await page.context().close()
    return { fps }
  })
}
await perf('current')
stop()
await copyFile('variant/main.ts', 'src/main.ts')
stop = await serve()
await perf('pr22')
stop()
console.log(`RESULT errors ${JSON.stringify(errors)}`)
await browser.close()
await writeFile('/dev/null', '')
process.exit(0)
