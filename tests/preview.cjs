// Run with Node and Playwright. No desktop, server or existing browser profile is used.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '..')
const preview = pathToFileURL(path.join(root, 'preview.html')).href
const screenshots = process.argv.includes('--screenshots')
const wide = { width: 1440, height: 976 }
const narrow = { width: 390, height: 780 }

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
      offline: true, locale: 'zh-CN', viewport: wide, serviceWorkers: 'block'
    })
    const issues = []
    ctx.on('request', req => {
      if (!/^(file|blob|data):/.test(req.url())) issues.push('External request: ' + req.url())
    })
    ctx.on('requestfailed', req => issues.push('Unloaded resource: ' + req.url().slice(0, 120)))
    const page = await ctx.newPage()
    page.on('pageerror', e => issues.push(e.message))
    page.on('console', msg => {
      if (msg.type() === 'error') issues.push(msg.text().slice(0, 200))
    })
    page.setDefaultTimeout(8000)
    const el = s => page.locator(s)
    const ui = s => el('#summit-controls').locator(s)
    const click = s => el(s).click()
    const panel = async show => {
      if ((await ui('section').getAttribute('hidden') === null) !== show) {
        if (show) await click('#appearance')
        else await ui('#close').click()
      }
      await ui('section').waitFor({ state: show ? 'visible' : 'hidden' })
    }
    const ready = async () => {
      await el('#root[data-demo], #load-error:not([hidden])').waitFor()
      assert.deepEqual(issues, [])
      await el('html[data-summit] #summit-wall').waitFor({ state: 'attached' })
      assert.ok(await el('#summit-wall').evaluate(c => c.width > 1 && c.height > 1))
    }
    const settled = async () => {
      await page.waitForFunction(() => !document.documentElement.hasAttribute('data-summit-changing'))
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const finite = document.getAnimations().filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime))
        await Promise.allSettled(finite.map(a => a.finished))
      })
    }
    const selected = async scene => {
      await ui('[data-scene="' + scene + '"][aria-pressed=true]').waitFor({state:'attached'})
      await ui('#save:enabled').waitFor({state:'attached'})
      await settled()
    }
    const switchTo = async scene => {
      await panel(true)
      await ui('[data-scene="' + scene + '"]').click()
      await selected(scene)
    }
    const save = async () => {
      await ui('#save').click()
      await ui('#status').filter({hasText:'已保存到预览页'}).waitFor()
    }
    const checkFit = async (...selectors) => {
      await settled()
      for (const s of ['html', 'article', 'main>header', ...selectors]) {
        const size = await el(s).evaluate(n => ({
          view: n.clientWidth, content: n.scrollWidth, height: n.clientHeight
        }))
        assert.ok(size.view > 0 && size.height > 0 && size.content <= size.view + 1,
          s + ' is hidden or clipped: ' + JSON.stringify(size))
      }
    }
    const capture = async name => {
      if (!screenshots) return
      fs.mkdirSync(path.join(root, 'docs'), {recursive:true})
      await page.mouse.move(0, 0)
      await settled()
      await page.screenshot({path:path.join(root, 'docs', name + '.png')})
    }

    await page.goto(preview)
    await ready()
    await selected('fjord')
    assert.equal(await ui('[data-scene]').count(), 4)
    assert.equal((await ui('[data-scene=snow]').innerText()).trim(), '自定')
    assert.equal(await el('[data-markdown-table] tbody tr').count(), 3)
    assert.equal(await ui('section').isVisible(), false)
    for (const scene of ['fjord', 'ink', 'orbit']) {
      await switchTo(scene)
      await panel(false)
      await checkFit('#app-shell-sidebar', 'footer.preview')
      const lines = await el('[data-markdown-table] table').evaluate(table => ({
        header: getComputedStyle(table).getPropertyValue('--border-medium'),
        row: getComputedStyle(table).getPropertyValue('--border-light'),
        last: getComputedStyle(table.querySelector('tbody tr:last-child td')).borderBottomWidth
      }))
      assert.match(lines.header, /23%/)
      assert.match(lines.row, /10%/)
      assert.equal(lines.last, '0px')
      await capture(scene)
      await click('#split')
      await el('#file-tile').waitFor()
      await checkFit('aside#side', '#right-strip')
      await click('#file-tile')
      await el('.sim-files input').fill('观测')
      assert.equal(await el('.sim-files button:visible').count(), 1)
      await click('.sim-files button:visible')
      assert.match(await el('.sim-files strong').textContent(), /观测计划/)
      await el('#scene').selectOption('summary')
      assert.equal(await el('[data-summary-row]:visible').count(), 6)
      await click('aside#side section:first-child header button')
      assert.equal(await el('[data-summary-row]:visible').count(), 4)
      await click('#right-strip button[aria-label="关闭摘要"]')
      await el('aside#side').waitFor({state:'hidden'})
      await page.setViewportSize(narrow)
      await checkFit('footer.preview')
      await click('#split')
      await checkFit('aside#side', '#right-strip')
      await click('#right-strip [aria-label="关闭分屏"]')
      await panel(true)
      await checkFit('#summit-controls section')
      await panel(false)
      await page.setViewportSize(wide)
      console.log('PASS ' + scene + ' (wide, narrow, split, files, summary)')
    }

    await page.setViewportSize({width:1024, height:768})
    await click('#split')
    for (const width of ['26', '66', '36']) {
      await el('#pane-width').fill(width)
      await checkFit('aside#side', '#right-strip', 'footer.preview')
    }
    await click('#split')
    await page.setViewportSize(wide)
    await click('#tour')
    assert.equal(await el('#tour').getAttribute('aria-pressed'), 'true')
    await click('#tour')
    assert.equal(await el('#tour').getAttribute('aria-pressed'), 'false')
    for (const view of ['diff', 'web', 'terminal', 'chat', 'empty']) {
      await el('#scene').selectOption(view)
      await el(view === 'empty' ? '[data-summary-panel-variant]' : '[data-viewer=' + view + ']').waitFor()
      await checkFit('#right-strip')
    }
    await el('#scene').selectOption('closed')
    await click('#more')
    await click('#example')
    await click('#send')
    assert.equal(await el('article [data-user-message-bubble]').count(), 2)
    assert.ok(await el('article').evaluate(n => n.scrollTop > 0))
    await click('#theme')
    assert.ok(await el('html.light').count())
    await click('#theme')
    console.log('PASS side views, local composer, scrolling, light and dark shell')

    await switchTo('snow')
    await ui('input[type=file]').setInputFiles(path.join(root, 'default.jpg'))
    await ui('#cropApply').click()
    await ui('#title').filter({hasText:'我的壁纸'}).waitFor()
    await ui('#font').selectOption('song')
    await ui('[data-choice=brisk]').click()
    await ui('#blur').fill('5')
    await ui('#opacity').fill('82')
    await save()
    await page.reload()
    await ready()
    await selected('snow')
    assert.equal(await ui('#title').textContent(), '我的壁纸')
    assert.equal(await ui('#font').inputValue(), 'song')
    assert.equal(await ui('#blur').inputValue(), '5')
    assert.equal(await ui('#opacity').inputValue(), '82')
    assert.equal(await el('html').getAttribute('data-summit-motion'), 'brisk')
    await switchTo('ink')
    assert.equal(await ui('#font').inputValue(), 'auto')
    await save()
    await ui('#undo').click()
    await selected('snow')
    assert.equal(await ui('#title').textContent(), '我的壁纸')
    await ui('#toggle').click()
    await el('html:not([data-summit])').waitFor()
    await page.keyboard.press('Control+Alt+b')
    await ui('#toggle').click()
    await el('html[data-summit]').waitFor()
    await panel(true)
    await ui('#wipe').click()
    await ui('#wipe').click()
    await ui('#status').filter({hasText:'记录已清除'}).waitFor()
    await page.reload()
    await ready()
    await selected('fjord')
    await page.emulateMedia({reducedMotion:'reduce'})
    await el('html:not([data-summit-motion])').waitFor()
    assert.deepEqual(issues, [])
    console.log('PASS custom wallpaper, fonts, sliders, motion, persistence, undo, toggle, clear, offline')
  } finally {
    await browser.close()
  }
}

run().catch(e => { console.error(e); process.exitCode = 1 })
