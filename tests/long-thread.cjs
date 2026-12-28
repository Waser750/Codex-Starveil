// Exercise the public bundle with a synthetic thread in an offline browser.
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

async function run() {
  const browser = await chromium.launch({
    headless: true, executablePath: process.env.CHROME_PATH || undefined,
    args: ['--disable-background-networking', '--disable-extensions', '--host-resolver-rules=MAP * ~NOTFOUND']
  })
  try {
    const page = await browser.newPage({
      offline: true, serviceWorkers: 'block', viewport: { width: 1440, height: 976 },
      reducedMotion: 'no-preference', colorScheme: 'dark'
    })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) errors.push('Unexpected external request') })
    page.setDefaultTimeout(6000)
    await page.goto(pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href)
    await page.locator('#more').waitFor()
    const count = await page.evaluate(() => {
      const thread = document.querySelector('article')
      thread.innerHTML = ('<div data-turn-key="test"><div data-user-message-bubble>查看记录</div>' +
        '<div class="markdown"><h3>观测笔记</h3>' +
        '<p><strong>星图</strong> <code>field</code> <a href="#map">地图</a></p>'.repeat(8) +
        '</div><button>复制</button></div>').repeat(300)
      thread.scrollTop = thread.scrollHeight
      const editor = document.querySelector('.composer-placeholder')
      editor.classList.add('ProseMirror')
      editor.contentEditable = 'true'
      editor.innerHTML = '<p><br class="ProseMirror-trailingBreak"></p>'
      editor.focus({ preventScroll: true })
      getSelection().collapse(editor.firstChild, 0)
      return thread.querySelectorAll('*').length
    })
    assert(count > 10000)
    const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.evaluate(() => document.fonts.ready)
    await frames()
    const client = await page.context().newCDPSession(page)
    const updates = []
    client.on('Tracing.dataCollected', ({ value }) => {
      for (const e of value) {
        if (e.name === 'UpdateLayoutTree' && Number.isFinite(e.args?.elementCount)) updates.push(e.args.elementCount)
      }
    })
    await client.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline' })
    for (const text of ['g', 'gu', 'guan']) {
      await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
      await frames()
    }
    await client.send('Input.insertText', { text: '观' })
    await frames()
    const complete = new Promise(resolve => client.once('Tracing.tracingComplete', resolve))
    await client.send('Tracing.end')
    await complete
    // Detect transcript-wide invalidations without a machine-dependent timing threshold.
    const peak = Math.max(...updates)
    assert(peak > 0 && peak < count / 5, JSON.stringify({ count, updates }))
    const more = page.locator('#more')
    await more.click()
    await page.locator('#demo-pop [role=menu]').waitFor()
    await more.click()
    await page.locator('#demo-pop [role=menu]').waitFor({ state: 'detached' })
    assert.equal((await page.locator('.composer-placeholder').innerText()).trim(), '观')
    const rail = page.locator('#summit-controls').locator('#rail[data-show]')
    await page.locator('[data-sidebar-cycle-item]').first().hover()
    await rail.waitFor({ state: 'attached' })
    await page.evaluate(() => { document.querySelector('article').scrollTop -= 100 })
    await rail.waitFor({ state: 'detached' })
    await page.evaluate(() => {
      const pane = document.createElement('div')
      pane.setAttribute('role', 'menu')
      pane.style.cssText = 'position:fixed;top:180px;left:410px;z-index:80;padding:20px'
      pane.innerHTML = '<button role="menuitem" data-reasoning-slider>强度</button>' +
        '<button role="menuitemcheckbox" data-reasoning-slider>自动</button>' +
        '<button role="menuitem" id="adjacent" style="border-radius:7px">其他</button>'
      document.body.append(pane)
    })
    for (const role of ['menuitem', 'menuitemcheckbox']) {
      const item = page.locator('[data-reasoning-slider][role=' + role + ']')
      await item.hover()
      assert.equal(await item.evaluate(el => getComputedStyle(el).borderRadius), '999px')
      await item.focus()
      assert.equal(await item.evaluate(el => getComputedStyle(el).borderRadius), '999px')
    }
    assert.equal(await page.locator('#adjacent').evaluate(el => getComputedStyle(el).borderRadius), '7px')
    assert.deepEqual(errors, [])
    console.log('PASS long thread, IME, menu, sidebar and reasoning slider', { count, peak })
  } finally {
    await browser.close()
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
