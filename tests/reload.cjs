// Exercise the desktop payload on an offline fixture, without starting the launcher.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '..')
const read = (name, encoding) => fs.readFileSync(path.join(root, name), encoding)
const preview = pathToFileURL(path.join(root, 'preview.html')).href
const source = read('sky.js', 'utf8')
const jpeg = read('default.jpg', 'base64')
// Use exactly the expression built by start.py. Re-evaluate it on every hot swap.
const payload = (image = jpeg) => '(' + source + ')("data:image/jpeg;base64,' + image + '", false)'

async function run() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: [
      '--disable-background-networking', '--disable-component-update',
      '--disable-extensions', '--host-resolver-rules=MAP * ~NOTFOUND'
    ]
  })
  try {
    const ctx = await browser.newContext({
      offline: true, locale: 'zh-CN', viewport: {width: 1220, height: 560}, serviceWorkers: 'block'
    })
    const issues = []
    ctx.on('request', req => {
      if (!/^(file|blob|data):/.test(req.url())) issues.push('External request: ' + req.url())
    })
    ctx.on('requestfailed', req => issues.push('Unloaded resource: ' + req.url().slice(0, 120)))
    const page = await ctx.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror', e => issues.push(e.message))
    page.on('console', msg => {
      if (msg.type() === 'error') issues.push(msg.text().slice(0, 200))
    })

    // Keep the file origin, styles and interaction fixtures. Skip only the preview bootstrap.
    const html = read('preview.html', 'utf8')
    const body = html.replace(/<script src="sky\.js"><\/script>/, '')
      .replace(/<script>\s*async function startPreview\([\s\S]*?<\/script>/, '')
    assert.doesNotMatch(body, /startPreview|src="sky\.js"/)
    await page.route(preview, route => route.fulfill({contentType: 'text/html; charset=utf-8', body}))
    await page.goto(preview)
    const controls = page.locator('#summit-controls')
    const ui = selector => controls.locator(selector)
    const shortcut = () => page.keyboard.press('Control+Alt+b')
    const single = async () => {
      assert.equal(await controls.count(), 1)
      assert.equal(await page.locator('#summit-wall').count(), 1)
      assert.equal(await page.evaluate(() => document.adoptedStyleSheets.length), 2)
      assert.deepEqual(issues, [])
    }
    const replace = async () => {
      const old = await controls.elementHandle()
      assert.equal(await page.evaluate(payload()), true)
      assert.equal(await old.evaluate(node => node.isConnected), false)
      await old.dispose()
      await single()
    }

    assert.equal(await controls.count(), 0)
    assert.equal(await page.evaluate(payload()), true)
    await single()
    assert.equal(await ui('section').isVisible(), false)
    await page.evaluate(() => previewMotion())
    await shortcut()
    await ui('[data-scene=snow]').click()
    await ui('[data-scene=snow][aria-pressed=true]').waitFor()
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-summit-changing'))
    await ui('#font').selectOption('song')
    await ui('#blur').fill('8')
    const settings = async () => {
      assert.equal(await ui('#blur').inputValue(), '8')
      assert.equal(await ui('#frost').inputValue(), '8')
      assert.equal(await ui('[data-scene=snow]').getAttribute('aria-pressed'), 'true')
      assert.equal(await page.locator('#summit-wall').evaluate(c => getComputedStyle(c).filter), 'blur(8px)')
      for (const selector of ['#app-shell-sidebar', '[data-user-message-bubble]', '.markdown', '.composer-placeholder']) {
        assert.match(await page.locator(selector).evaluate(el => getComputedStyle(el).fontFamily), /SimSun/)
      }
    }
    await settings()
    const input = page.locator('.composer-placeholder')
    await input.fill('保留这一段观星草稿')
    await input.evaluate(el => getSelection().setBaseAndExtent(el.firstChild, 2, el.firstChild, 6))
    const setScroll = el => {
      el.scrollTop = 72
      return el.scrollTop
    }
    assert.equal(await page.locator('article').evaluate(setScroll), 72)
    assert.equal(await ui('section').evaluate(setScroll), 72)
    const draft = async () => {
      assert.equal(await input.textContent(), '保留这一段观星草稿')
      assert.equal(await input.evaluate(el => document.activeElement === el), true)
      assert.equal(await page.evaluate(() => getSelection().toString()), '这一段观')
      assert.equal(await page.locator('article').evaluate(el => el.scrollTop), 72)
      assert.equal(await ui('section').evaluate(el => el.scrollTop), 72)
    }
    await draft()
    await replace()
    await draft()
    await settings()
    assert.equal(await ui('#font').inputValue(), 'song')
    console.log('PASS desktop hot swap, unsaved font and blur, panel and thread scroll, composer draft and selection')

    // A bad JPEG must leave the active runtime attached and usable.
    const current = await controls.elementHandle()
    await assert.rejects(page.evaluate(payload('AA==')), /InvalidStateError|decode/i)
    assert.equal(await current.evaluate(node => node.isConnected), true)
    await current.dispose()
    await single()
    await draft()
    await settings()

    // The unconfirmed local family is a separate draft, not the applied typeface.
    await ui('#font').selectOption('custom')
    await ui('#fontName').fill('Starveil Test Font')
    await ui('#fontName').evaluate(el => el.setSelectionRange(2, 9))
    await replace()
    await settings()
    assert.equal(await ui('#font').inputValue(), 'custom')
    assert.deepEqual(await ui('#fontName').evaluate(el => [
      el.value, el.selectionStart, el.selectionEnd, el.getRootNode().activeElement === el
    ]), ['Starveil Test Font', 2, 9, true])
    console.log('PASS failed decode keeps old runtime, next swap restores local font draft and focus')

    await ui('#toggle').click()
    await replace()
    assert.equal(await page.locator('html[data-summit]').count(), 0)
    assert.equal(await ui('section').isVisible(), false)
    await shortcut()
    await ui('#toggle').click()
    await settings()
    await shortcut()
    await ui('section').waitFor({state: 'visible'})
    await shortcut()
    await ui('section').waitFor({state: 'hidden'})
    await single()

    // A full page reload in the same context must discard unsaved edits.
    await page.reload()
    assert.equal(await page.evaluate(payload()), true)
    await single()
    assert.equal(await ui('[data-scene=fjord]').getAttribute('aria-pressed'), 'true')
    assert.equal(await ui('#font').inputValue(), 'auto')
    assert.equal(await ui('#blur').inputValue(), '0')
    console.log('PASS paused skin, reactivation, single instance, shortcut and cold reload defaults')
  } finally {
    await browser.close()
  }
}

run().catch(e => { console.error(e); process.exitCode = 1 })
