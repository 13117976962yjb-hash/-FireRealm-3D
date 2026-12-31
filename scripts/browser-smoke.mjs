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

await copyFile('src/main.ts', 'variant/current.ts')
for (const round of [1, 2]) for (const name of ['current', 'pr22', 'trail', 'both']) {
  await copyFile(`variant/${name}.ts`, 'src/main.ts')
  const stop = await serve()
  await perf(`${name}-${round}`)
  stop()
  await sleep(1000)
}
console.log(`RESULT errors ${JSON.stringify(errors)}`)
await browser.close()
process.exit(0)
