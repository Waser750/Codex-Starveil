// Exercise the public picker with bundled artwork, without a server or an account.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '..')
const sample = name => path.join(root, 'wallpapers', name, 'wall.webp')

async function run() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage({
      offline: true, serviceWorkers: 'block', viewport: { width: 1440, height: 900 }, locale: 'zh-CN'
    })
    page.setDefaultTimeout(6000)
    const issues = []
    page.on('pageerror', e => issues.push(e.message))
    page.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) issues.push('unexpected request') })
    const ui = sel => page.locator('#summit-controls').locator(sel)
    const click = sel => ui(sel).click()
    const open = async () => {
      await page.locator('#root[data-demo]').waitFor()
      await page.locator('#appearance').click()
      await ui('#save:enabled').waitFor()
    }
    const pick = async name => {
      await ui('input[type=file]').setInputFiles(sample(name))
      await ui('#cropDialog').waitFor()
      await click('[data-draft=auto]')
    }
    const snapshot = draft => page.evaluate(draft => {
      const q = s => document.querySelector('#summit-controls').shadowRoot.querySelector(s)
      const style = getComputedStyle(draft ? q('#cropPreview') : document.documentElement)
      const text = getComputedStyle(draft ? q('#cropText') : document.querySelector('article p'))
      return {
        color: text.color, font: text.fontFamily,
        power: Number(style.getPropertyValue('--sum-crop-power') || 0),
        scheme: draft ? (q('#cropTag').textContent.includes('浅色') ? 'light' : 'dark')
          : style.getPropertyValue('--sum-pref-scheme').trim()
      }
    }, draft)
    const apply = async () => {
      // Drag and zoom preview updates are coalesced into animation frames.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const expected = await snapshot(true)
      await click('#cropApply')
      await ui('#cropDialog').waitFor({ state: 'hidden' })
      assert.deepEqual(await snapshot(false), expected)
      return expected
    }
    await page.goto(pathToFileURL(path.join(root, 'preview.html')).href)
    await open()
    await click('[data-choice=off]')
    await ui('#font').selectOption('song')
    await click('[data-palette=auto]')
    assert.equal(await ui('[data-scheme=default]').getAttribute('aria-pressed'), 'true')
    await pick('ink')
    await click('#cropIn')
    if (process.argv.includes('--screenshots')) {
      await page.mouse.move(0, 0)
      await page.evaluate(() => document.fonts.ready)
      await ui('#cropDialog').screenshot({ path: path.join(root, 'docs', 'crop.png'), animations: 'disabled' })
    }
    const day = await apply()
    assert.equal(day.scheme, 'light')
    assert.equal(day.color, 'rgb(0, 0, 0)')
    assert.match(day.font, /SimSun/)
    assert.equal(await ui('#thumb div').evaluate(el => getComputedStyle(el).backgroundImage), 'none')
    await click('#save')
    await ui('#status').filter({ hasText: '已保存到预览页' }).waitFor()
    const original = await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('codex-starveil-v2', 1)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      try {
        const saved = await new Promise((resolve, reject) => {
          const req = db.transaction('skin').objectStore('skin').get('current')
          req.onsuccess = () => resolve(req.result.profiles.fjord)
          req.onerror = () => reject(req.error)
        })
        const digest = await crypto.subtle.digest('SHA-256', await saved.original.arrayBuffer())
        return { hash: Array.from(new Uint8Array(digest)), width: saved.crop.w }
      } finally { db.close() }
    })
    assert.ok(original.width < 1 && original.width > 0)
    assert.equal(Buffer.from(original.hash).toString('hex'), createHash('sha256').update(fs.readFileSync(sample('ink'))).digest('hex'))
    await page.reload()
    await open()
    assert.deepEqual(await snapshot(false), day)
    await click('#thumb canvas')
    await click('[data-draft=dark]')
    await click('#cropCancel')
    assert.deepEqual(await snapshot(false), day)
    await pick('fjord')
    const night = await apply()
    assert.equal(night.scheme, 'dark')
    assert.notEqual(night.color, day.color)
    await click('#thumb canvas')
    await click('#cropTune')
    await ui('#cropPower').fill('57')
    assert.equal((await apply()).power, 0.57)
    await page.setViewportSize({ width: 340, height: 780 })
    await pick('orbit')
    assert.ok(await ui('#cropDialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    await page.keyboard.press('Escape')
    assert.equal((await snapshot(false)).power, 0.57)
    assert.deepEqual(issues, [])
    console.log('PASS crop, original hash, auto light/dark, preview, thumbnail, manual veil, narrow cancel')
  } finally { await browser.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
