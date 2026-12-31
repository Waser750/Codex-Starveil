// Save a real crop with the previous version, then fork it on the same offline origin.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { createHash } = require('node:crypto')
const { chromium } = require('playwright')
const root = path.resolve(__dirname, '..')
const sample = path.join(root, 'wallpapers/ink/wall.webp')
const hash = createHash('sha256').update(fs.readFileSync(sample)).digest('hex')

async function run() {
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || undefined})
  try {
    const p = await browser.newPage({offline: true, serviceWorkers: 'block', reducedMotion: 'reduce',
      viewport: {width: 1280, height: 900}})
    p.setDefaultTimeout(6000)
    const errors = []
    p.on('pageerror', err => errors.push(err.message))
    const ui = s => p.locator('#summit-controls').locator(s)
    const click = s => ui(s).click()
    const open = async () => {
      await p.locator('#root[data-demo]').waitFor()
      await p.locator('#appearance').click()
      await ui('#save:enabled').waitFor()
    }
    const save = async () => {
      await click('#save')
      await ui('#status').filter({hasText:'已保存到预览页'}).waitFor()
    }
    const records = () => p.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('codex-starveil-v2', 1)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      try {
        const record = await new Promise((resolve, reject) => {
          const r = db.transaction('skin').objectStore('skin').get('current')
          r.onsuccess = () => resolve(r.result)
          r.onerror = () => reject(r.error)
        })
        for (const profile of [record, ...Object.values(record.profiles), ...(record.library || []).map(x => x.p)]) {
          for (const k of ['image', 'original']) {
            if (!profile[k]) continue
            const bytes = await crypto.subtle.digest('SHA-256', await profile[k].arrayBuffer())
            profile[k] = [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, '0')).join('')
          }
        }
        return record
      } finally { db.close() }
    })
    const prior = process.env.STARVEIL_OLD_BUNDLE
    const bundle = pathToFileURL(path.join(root, 'sky.js')).href
    if (prior) await p.route(bundle, r => r.fulfill({path:path.resolve(prior), contentType:'application/javascript'}))
    await p.goto(pathToFileURL(path.join(root, 'preview.html')).href)
    await open()
    await click('[data-choice=off]')
    await ui('#font').selectOption('song')
    await ui('input[type=file]').setInputFiles(sample)
    const crop = async target => {
      await click('#cropIn')
      await click(target)
      await ui('#cropDialog').waitFor({state:'hidden'})
    }
    await crop('#cropApply')
    await save()
    const old = await records()
    assert.equal(old.profiles.fjord.original, hash)
    if (prior) await p.unroute(bundle)
    await p.reload()
    await open()
    assert.deepEqual(await records(), old)
    await click('#thumb canvas')
    await crop('#cropNew')
    await ui('#font').selectOption('auto')
    await click('#threadLine')
    await save()
    const one = await records()
    assert.deepEqual(one.profiles, old.profiles)
    assert.equal(one.library[0].p.original, hash)
    assert.ok(one.library[0].p.crop.w < old.profiles.fjord.crop.w)
    assert.notEqual(one.library[0].p.image, old.profiles.fjord.image)
    assert.equal(one.library[0].line, true)
    await click('#libAdd')
    await ui('#libName').fill('晨光')
    await click('#libConfirm')
    await click('#threadLine')
    await ui('#font').selectOption('song')
    await click('#libManage')
    const action = (i, name) => click('#libRows > .row:nth-child(' + i + ') [data-action=' + name + ']')
    await action(2, 'up')
    await action(2, 'rename')
    await ui('#libName').fill('晨光')
    await click('#libConfirm')
    assert.ok(await ui('#libName').isVisible())
    await ui('#libName').fill('纸上清晨')
    await click('#libConfirm')
    await save()
    const two = await records()
    assert.deepEqual(two.library.map(x => x.name), ['晨光','纸上清晨'])
    assert.deepEqual(two.library[1], {...one.library[0], name:'纸上清晨'})
    assert.equal(two.selected, two.library[0].id)
    assert.equal(two.library[0].line, false)
    assert.notEqual(two.library[0].p.font, two.library[1].p.font)
    await p.reload()
    await open()
    assert.equal(await ui('#title').innerText(), '晨光')
    await click('#libManage')
    if (process.argv.includes('--screenshots')) {
      await ui('section').evaluate(el => { el.scrollTop = 0 })
      await p.mouse.move(1, 1)
      await ui('section').screenshot({path:path.join(root, 'docs/library.png')})
    }
    await action(1,'remove')
    await click('#libKeep')
    await action(1,'remove')
    await click('#libDelete')
    await ui('#libRows > .row:only-child').waitFor()
    await save()
    assert.deepEqual((await records()).library, [two.library[1]])
    await click('#undo')
    await ui('#libRows > .row:nth-child(2)').waitFor()
    assert.deepEqual(await records(), two)
    await click('#close')
    // Desktop-only structures absent from the ordinary preview.
    await p.evaluate(() => {
      document.documentElement.dataset.codexOs = 'win32'
      const box = document.createElement('div')
      box.id = 'interaction-test'
      box.style.cssText = 'position:fixed;inset:40px 40px auto;z-index:999999'
      box.innerHTML = `
        <main data-app-shell-main-surface="default" class="rounded-s-xl-base" style="border-radius:12px">
          <div class="messaging-root messaging-embedded">
            <div class="message-row">
              <div class="message-inline-actions message-inline-actions--orbit" style="height:110px">
                <button class="message-action-button" style="width:30px;height:30px">↩</button>
              </div>
            </div>
          </div>
          <div role="menu" data-radix-menu-content class="no-drag">
            <div data-sidebar-destination="builtin:automations">Scheduled</div>
          </div>
        </main>`
      document.body.append(box)
    })
    const target = s => p.locator('#interaction-test ' + s)
    const bg = s => target(s).evaluate(e => getComputedStyle(e).backgroundColor)
    const transparent = 'rgba(0, 0, 0, 0)'
    assert.equal(await target('main').evaluate(e => getComputedStyle(e).borderTopLeftRadius), '0px')
    await target('button').hover()
    assert.equal(await bg('.message-inline-actions'), transparent)
    assert.notEqual(await bg('button'), transparent)
    assert.equal(await target('button').evaluate(e => getComputedStyle(e).borderRadius), '50%')
    const row = '[data-sidebar-destination]'
    const idle = await bg(row)
    await target(row).hover()
    await p.waitForTimeout(260)
    assert.notEqual(await bg(row), idle)
    assert.deepEqual(errors, [])
    console.log('PASS Dot action backdrop, More hover and Windows wallpaper corners')
    console.log('PASS original and cropped wallpaper, independent themes, ordering, rename, deletion and undo')
  } finally { await browser.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
