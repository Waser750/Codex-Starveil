// Exercise the built skin with synthetic transcript events in the offline preview.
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
    const ctx = await browser.newContext({
      offline: true, serviceWorkers: 'block', viewport: { width: 1440, height: 976 },
      colorScheme: 'dark', reducedMotion: 'reduce'
    })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', r => {
      if (!/^(file|data|blob):/.test(r.url())) errors.push('Unexpected external request')
    })
    page.setDefaultTimeout(6000)
    const ui = selector => page.locator('#summit-controls').locator(selector)
    await page.goto(pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href)
    await page.locator('html[data-summit] #root[data-demo]').waitFor()
    await page.evaluate(() => {
      document.querySelector('main').insertAdjacentHTML('beforeend', `
        <section id="sample" style="position:fixed;left:48px;top:200px;width:450px;z-index:10">
          <style>
            :where(#sample) .border-t { border-top:3px solid #721a27; flex:1 }
            :where(#sample) ::selection { background-color:#314159; color:white }
          </style>
          <div class="@container/divider text-secondary" style="display:flex;align-items:center">
            <div class="flex-1 border-t border-default"></div>
            <span class="inline-flex text-center">模型已从 A 更改为 B。</span>
            <div class="flex-1 border-t border-default"></div>
          </div>
          <div data-turn-key="demo"><p>观察<strong>星轨</strong>的方向</p></div>
          <div data-user-message-bubble>几点出发？</div>
          <div class="ProseMirror" contenteditable="true">准备出发</div>
          <div data-selection-popup="actions" style="position:relative;width:fit-content">
            <div data-selection-popup-surface style="position:absolute;inset:0"></div>
            <div role="presentation" class="overflow-hidden" style="position:relative">
              <button type="button">引用</button><button type="button">提问</button>
            </div>
          </div>
        </section>`)
    })
    const snapshot = () => page.locator('#sample').evaluate(sample => {
      const style = (s, pseudo) => getComputedStyle(sample.querySelector(s), pseudo)
      const lines = [...sample.querySelectorAll('.border-t')].map(node => {
        const s = getComputedStyle(node)
        return [s.borderTopWidth, s.borderTopStyle, s.borderTopColor, node.clientWidth]
      })
      const ranges = ['p', 'strong', '[data-user-message-bubble]', '.ProseMirror'].map(selector => {
        const s = style(selector, '::selection')
        return [s.backgroundColor, s.color]
      })
      const plate = style('[data-selection-popup-surface]')
      return { lines, ranges, label: style('span').color, menu: plate.backgroundColor,
        radius: plate.borderRadius, button: style('button').backgroundColor }
    })
    const toggle = async () => {
      await page.locator('#appearance').click()
      await ui('#toggle').click()
      await ui('section').waitFor({ state: 'hidden' })
    }
    await toggle()
    const original = await snapshot()
    assert.equal(original.lines[0][0], '3px')
    await toggle()

    const results = []
    for (const scene of ['fjord', 'ink', 'orbit', 'snow']) {
      await page.locator('#appearance').click()
      const pick = '[data-scene=' + scene + ']'
      await ui(pick).click()
      await ui(pick + '[aria-pressed=true]').waitFor()
      await ui('#save:enabled').waitFor({ state: 'attached' })
      await ui('#close').click()
      await ui('section').waitFor({ state: 'hidden' })
      await page.mouse.move(1, 1)
      const current = await snapshot()
      assert.equal(current.lines.length, 2)
      assert.notEqual(current.label, 'rgba(0, 0, 0, 0)')
      for (const [width, style, color, size] of current.lines) {
        assert.deepEqual([width, style, color], ['1px', 'solid', current.label], scene)
        assert.ok(size > 30)
      }
      assert.notEqual(current.ranges[0][0], original.ranges[0][0])
      for (const range of current.ranges) assert.deepEqual(range, current.ranges[0])
      assert.notEqual(current.menu, original.menu)
      assert.notEqual(current.radius, original.radius)
      await page.locator('#sample button').first().hover()
      assert.notEqual((await snapshot()).button, current.button)
      results.push(current)
    }
    for (const key of ['label', 'menu', 'ranges']) {
      assert.equal(new Set(results.map(row => JSON.stringify(row[key]))).size, 4, key)
    }
    await page.mouse.move(1, 1)
    await toggle()
    assert.deepEqual(await snapshot(), original)
    assert.deepEqual(errors, [])
    console.log('PASS four themed 1px dividers, selections, popup hover and restoration')
  } finally {
    await browser.close()
  }
}

run().catch(e => { console.error(e); process.exitCode = 1 })
