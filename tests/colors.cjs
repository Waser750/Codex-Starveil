// Offline palette regression. The two PNGs are generated in memory and never saved.
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const preview = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href
const scenes = ['fjord', 'ink', 'orbit', 'snow']
const parts = ['side', 'editor', 'bubble', 'card']
const wide = { width: 1440, height: 976 }

async function wallpaper(page, color) {
  const png = await page.evaluate(fill => {
    const image = document.createElement('canvas')
    image.width = 128
    image.height = 80
    const g = image.getContext('2d')
    g.fillStyle = fill
    g.fillRect(0, 0, image.width, image.height)
    return image.toDataURL('image/png').split(',')[1]
  }, color)
  return { name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }
}

// Compare the actual rendered palette, not just the value shown by the picker.
async function snapshot(page) {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement)
    const shadow = document.querySelector('#summit-controls').shadowRoot
    const get = s => shadow.querySelector(s)
    const color = key => root.getPropertyValue('--sum-' + key).trim()
    const canvas = document.querySelector('#summit-wall')
    // Chromium treats a file:// JPEG as an opaque origin. Read only our generated PNGs.
    const title = get('#title').textContent
    const pixel = title === '我的壁纸'
      ? canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data : []
    const mode = get('[data-palette][aria-pressed=true]').dataset.palette
    const ids = ['font', 'opacity', 'blur', 'frost', 'side', 'input', 'shade']
    return {
      scene: get('[data-scene][aria-pressed=true]').dataset.scene,
      mode,
      source: mode === 'default' ? null : get('#tonePicker').value,
      image: [title, canvas.width, canvas.height, ...pixel],
      settings: [...ids.map(id => get('#' + id).value), get('#syncFrost').checked, get('#wide').checked],
      palette: {
        side: color('sidebar'), editor: color('composer'), bubble: color('bubble'), card: color('card'),
        accent: color('accent'), preferences: color('pref-accent')
      },
      overrides: mode === 'manual'
        ? Object.fromEntries([...shadow.querySelectorAll('[data-part]')].map(el => [el.dataset.part, el.value]))
        : null
    }
  })
}

function dominant(hex, channel) {
  assert.match(hex, /^#[0-9a-f]{6}$/i)
  const rgb = hex.slice(1).match(/../g).map(x => parseInt(x, 16))
  const [primary] = rgb.splice(channel, 1)
  assert.ok(primary > Math.max(...rgb) + 20, 'Wrong dominant channel for ' + hex)
}

// Include both saved states. Comparing pixels alone cannot detect a re-encoded file.
async function records(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('codex-starveil-v2', 1)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const data = await new Promise((resolve, reject) => {
        const req = db.transaction('skin').objectStore('skin').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      for (const record of data) {
        for (const profile of [record, ...Object.values(record.profiles || {})]) {
          if (profile.image instanceof Blob) {
            const hash = await crypto.subtle.digest('SHA-256', await profile.image.arrayBuffer())
            profile.image = { size: profile.image.size, sha256: Array.from(new Uint8Array(hash)) }
          }
        }
      }
      return data
    } finally { db.close() }
  })
}

async function test(page, issues) {
  const ui = s => page.locator('#summit-controls').locator(s)
  const read = () => snapshot(page)
  const selected = async scene => {
    await ui('[data-scene=' + scene + '][aria-pressed=true]').waitFor()
    await ui('#save:enabled').waitFor()
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-summit-changing'))
  }
  const open = async scene => {
    await page.locator('#root[data-demo], #load-error:not([hidden])').waitFor()
    assert.deepEqual(issues, [])
    await page.locator('#appearance').click()
    await selected(scene)
    assert.equal(await ui('[data-palette]').count(), 3)
  }
  const visit = async scene => {
    await ui('[data-scene=' + scene + ']').click()
    await selected(scene)
  }
  const choose = async mode => {
    const selector = '[data-palette=' + mode + ']'
    await ui(selector).click()
    await ui(selector + '[aria-pressed=true]').waitFor()
  }
  const expand = async () => {
    if (!await ui('#toneAdvanced').evaluate(el => el.open)) await ui('#toneAdvanced summary').click()
    await ui('#toneAdvanced [data-part=side]').waitFor()
  }
  const save = async () => {
    await ui('#save').click()
    await ui('#status').filter({hasText:'已保存到预览页'}).waitFor()
  }
  const upload = async (image, channel) => {
    await ui('input[type=file]').setInputFiles(image)
    if (await ui('#cropDialog').count()) {
      await ui('[data-aspect=free]').click()
      await ui('#cropReset').click()
      await ui('#cropApply').click()
      await ui('#cropDialog').waitFor({state: 'hidden'})
    }
    await page.waitForFunction(channel => {
      const canvas = document.querySelector('#summit-wall')
      return canvas.width === 128 && canvas.height === 80 &&
        canvas.getContext('2d').getImageData(64, 40, 1, 1).data[channel] > 200
    }, channel)
    await ui('#save:enabled').waitFor()
    const now = await read()
    assert.equal(now.mode, 'auto')
    assert.equal(now.image[0], '我的壁纸')
    dominant(now.source, channel)
    return now
  }
  const manual = async text => {
    await ui('#toneHex').fill(text)
    await ui('#toneHex').press('Enter')
    const now = await read()
    assert.equal(now.mode, 'manual')
    assert.equal(now.source, '#' + text.replace(/^#/, '').toLowerCase())
    return now
  }
  const checkDefault = async (base, prior) => {
    await choose('default')
    const now = await read()
    assert.deepEqual(now.palette, base.palette, 'Default palette should be restored')
    assert.deepEqual(now.image, prior.image, 'Wallpaper was lost')
    assert.deepEqual(now.settings, prior.settings, 'Other settings were lost')
  }
  const tuneSample = async sampled => {
    assert.equal(sampled.mode, 'auto')
    assert.ok(await ui('#tonePicker').isDisabled())
    assert.ok(await ui('#toneHex').evaluate(input => input.readOnly))
    await ui('#tuneSeed').click()
    const tuned = await read()
    assert.equal(tuned.mode, 'manual')
    assert.equal(tuned.source, sampled.source)
    assert.deepEqual(tuned.palette, sampled.palette, 'Fine-tuning must start with the sampled palette')
    assert.ok(await ui('#clearParts').isDisabled())
    assert.equal(await ui('#toneAdvanced [data-set]').count(), 0)
  }

  // Optionally load a trusted previous bundle for the initial save. Reload the
  // same offline origin with the new version to exercise the real IndexedDB path.
  const priorBundle = process.env.STARVEIL_OLD_BUNDLE
  const bundle = new URL('sky.js', preview).href
  const verifyBundle = async file => {
    const expected = require('node:fs').readFileSync(file, 'utf8').trim()
    assert.ok(await page.evaluate(src => starfield.toString() === src, expected), 'Wrong bundle loaded')
  }
  if (priorBundle) await page.route(bundle, route => route.fulfill({
    path: path.resolve(priorBundle), contentType: 'application/javascript'
  }))
  await page.goto(preview)
  if (priorBundle) await verifyBundle(priorBundle)
  await open('fjord')
  if (process.argv.includes('--screenshots')) {
    const capture = async name => {
      await page.mouse.move(0, 0)
      await page.evaluate(() => document.fonts.ready)
      await ui('#tones').scrollIntoViewIfNeeded()
      const { x, y, width, height } = await ui('#tones').boundingBox()
      const clip = { x: x - 12, y: y - 8, width: width + 24, height: height + 16 }
      await page.screenshot({ path: path.join(__dirname, '..', 'docs', name + '.png'), clip })
    }
    await visit('ink')
    await choose('auto')
    await capture('auto')
    await visit('fjord')
    await choose('manual')
    await ui('[data-seed="#71d6c5"]').click()
    await expand()
    await capture('manual')
    await page.reload()
    await open('fjord')
  }
  const red = await wallpaper(page, '#de263b')
  const blue = await wallpaper(page, '#244de2')
  const defaults = {}, saved = {}
  for (const [i, scene] of scenes.entries()) {
    await visit(scene)
    const base = defaults[scene] = await read()
    assert.equal(base.mode, 'default')
    for (const value of Object.values(base.palette)) assert.ok(value, scene + ' has a missing CSS token')
    await ui('#opacity').fill(String(74 + i))
    await ui('#blur').fill(String(4 + i))
    await ui('#font').selectOption(scene === 'ink' ? 'kai' : 'song')
    await choose('auto')
    // The bundled custom-slot JPEG needs its embedded thumbnail on file://.
    const bundled = await read()
    assert.ok(await ui('#tonePreview').isVisible(), scene + ' failed to sample its bundled image')
    assert.doesNotMatch(await ui('#toneHint').textContent(), /未能读取/)
    assert.notDeepEqual(bundled.palette, base.palette)
    assert.match(bundled.source, /^#[a-f0-9]{6}$/)
    console.log('PASS ' + scene + ' bundled sample ' + bundled.source)
    await tuneSample(bundled)
    await choose('auto')
    const warm = await upload(red, 0)
    const cool = await upload(blue, 2)
    for (const key of ['side', 'editor', 'preferences']) {
      assert.notEqual(warm.palette[key], cool.palette[key], scene + ' auto ' + key + ' did not update')
    }
    await choose('manual')
    await ui('#tonePicker').fill('#bd782d')
    assert.equal((await read()).source, '#bd782d')
    const first = await manual('2CA977')
    await ui('#toneHex').fill('#00zz00')
    await ui('#toneHex').press('Enter')
    assert.equal(await ui('#toneHex').getAttribute('aria-invalid'), 'true')
    assert.deepEqual(await read(), first)
    const next = await manual(['#be588c', '#663486', '#dd7819', '#745adb'][i])
    assert.notEqual(first.palette.preferences, next.palette.preferences)
    assert.notEqual(first.palette.side, next.palette.side)
    await expand()
    const colors = scene === 'ink'
      ? ['#d3edfc', '#fbe3cb', '#ede6fc', '#e8f3db']
      : ['#112e42', '#442413', '#362243', '#172f25']
    let previous = next
    for (const [j, key] of parts.entries()) {
      await ui('#toneAdvanced input[type=color][data-part=' + key + ']').fill(colors[j])
      const current = await read()
      // The displayed color may be contrast-corrected, but the original input must survive.
      assert.equal(current.overrides[key], colors[j])
      assert.notEqual(current.palette[key], previous.palette[key], scene + ' failed to update ' + key)
      for (const other of parts) {
        if (other !== key) assert.equal(current.palette[other], previous.palette[other], 'Changed ' + other)
      }
      previous = current
    }
    await checkDefault(base, previous)
    await choose('manual')
    assert.deepEqual(await read(), previous, scene + ' manual history was lost')
    // Save distinct modes and wallpaper pixels to detect cross-profile leakage.
    if (scene === 'ink') {
      await choose('auto')
      const sampled = await upload(red, 0)
      await tuneSample(sampled)
      await expand()
      const field = ui('[data-hex=bubble]')
      await field.fill('000000')
      await field.press('Enter')
      const corrected = await read()
      assert.equal(corrected.overrides.bubble, '#000000')
      assert.notEqual(corrected.palette.bubble, '#000000')
      assert.match(await ui('#toneHint').textContent(), /对比度/)
      await ui('#clearParts').click()
      assert.deepEqual((await read()).palette, sampled.palette)
      await choose('auto')
    } else if (scene === 'orbit') await choose('default')
    saved[scene] = await read()
    console.log('PASS ' + scene + ': default, red/blue extraction, manual hex, four overrides, restore')
  }
  await save()
  const oldRecords = await records(page)
  assert.equal(oldRecords.length, 2)
  const current = oldRecords[0]
  for (const profile of [current, ...Object.values(current.profiles)]) {
    assert.ok(profile.image.size > 0 && profile.image.sha256.length === 32)
  }
  if (priorBundle) await page.unroute(bundle)
  await page.reload()
  await open('snow')
  await verifyBundle(path.resolve(__dirname, '..', 'sky.js'))
  assert.deepEqual(await records(page), oldRecords)
  console.log('PASS four wallpaper SHA-256s, current and previous records unchanged')
  const verifyProfiles = async () => {
    for (const scene of scenes) {
      await visit(scene)
      assert.deepEqual(await read(), saved[scene], scene + ' profile mismatch')
    }
  }
  await verifyProfiles()
  await visit('fjord')
  await checkDefault(defaults.fjord, saved.fjord)
  await save()
  await page.reload()
  await open('fjord')
  assert.equal((await read()).mode, 'default')
  await ui('#undo').click()
  await selected('snow')
  await verifyProfiles()
  console.log('PASS per-theme settings, saved image pixels, reload and previous save')

  await expand()
  for (const width of [390, 340]) {
    await page.setViewportSize({width, height: 780})
    for (const selector of ['section', '#toneHex', '#toneAdvanced', ...parts.map(k => '[data-part=' + k + ']')]) {
      const target = ui(selector)
      await target.scrollIntoViewIfNeeded()
      const fits = await target.evaluate(node => {
        const box = node.getBoundingClientRect()
        return box.width > 0 && box.height > 0 && box.left >= 0 && box.right <= innerWidth + 1 &&
          box.top >= 0 && box.bottom <= innerHeight + 1 && node.scrollWidth <= node.clientWidth + 1
      })
      assert.ok(fits, 'Clipped palette control at ' + width + 'px: ' + selector)
    }
  }
  await manual('#cc8042')
  await checkDefault(defaults.snow, saved.snow)
  assert.deepEqual(issues, [])
  console.log('PASS narrow palette controls, offline only')
}

async function run() {
  const browser = await chromium.launch({
    headless: true, executablePath: process.env.CHROME_PATH || undefined,
    args: ['--disable-background-networking', '--disable-component-update', '--disable-extensions',
      '--host-resolver-rules=MAP * ~NOTFOUND']
  })
  try {
    const ctx = await browser.newContext({
      offline: true, locale: 'zh-CN', viewport: wide, reducedMotion: 'reduce', serviceWorkers: 'block'
    })
    const issues = []
    ctx.on('request', req => {
      if (!/^(file|blob|data):/.test(req.url())) issues.push('External request: ' + req.url().slice(0, 120))
    })
    ctx.on('requestfailed', req => issues.push('Unloaded resource: ' + req.url().slice(0, 120)))
    const page = await ctx.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror', error => issues.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') issues.push(msg.text().slice(0, 200)) })
    await test(page, issues)
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
