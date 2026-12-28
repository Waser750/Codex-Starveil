const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

async function run() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(6000)
    const ui = s => page.locator('#summit-controls').locator(s)
    const toggle = ui('#threadLine')
    async function open() {
      await page.locator('#root[data-demo]').waitFor()
      await page.locator('#appearance').click()
      await toggle.waitFor()
    }
    async function check(on) {
      assert.equal(await toggle.isChecked(), on)
      const lines = await page.locator('#app-shell-sidebar [data-sidebar-cycle-item]').evaluateAll(rows =>
        rows.map(el => getComputedStyle(el).boxShadow.includes(' 3px 0px 0px 0px inset')))
      assert.deepEqual(lines, [on, false, false])
    }
    await page.goto(pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href)
    await open()
    await check(false)
    for (const key of ['fjord', 'ink', 'orbit', 'snow']) {
      await ui('[data-scene=' + key + ']').click()
      await ui('[data-scene=' + key + '][aria-pressed=true]').waitFor()
      await ui('#save:enabled').waitFor()
      await check(false)
      await toggle.check()
      await check(true)
      await toggle.uncheck()
      await check(false)
    }
    await toggle.check()
    await ui('[data-scene=ink]').click()
    await ui('[data-scene=ink][aria-pressed=true]').waitFor()
    await check(true)
    for (const value of [true, false]) {
      await toggle.setChecked(value)
      await ui('#save').click()
      await ui('#status').filter({ hasText: '已保存到预览页' }).waitFor()
      await page.reload()
      await open()
      await check(value)
    }
    assert.deepEqual(errors, [])
    console.log('PASS optional current thread line, four themes, persistence and reduced motion')
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
