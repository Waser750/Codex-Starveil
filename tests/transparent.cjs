// Offline desktop geometry. No running client or debug port required.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')
const root = path.join(__dirname, '..')
const source = fs.readFileSync(process.env.STARVEIL_BUNDLE || path.join(root, 'sky.js'), 'utf8')
const image = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, 'default.jpg'), 'base64')

async function run() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined })
  try {
    const page = await browser.newPage({ offline: true, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.setContent(`<!doctype html><html data-codex-os="win32" data-codex-window-type="electron" data-theme="dark" class="dark">
      <meta charset="UTF-8"><style>
      * {box-sizing:border-box} body {margin:0;color:var(--sum-text)} button {font:inherit;color:inherit;background:transparent;border:none} #menu {height:26px}
      main {height:calc(100vh - 26px);position:relative;--app-shell-header-height:46px}
      header {position:absolute;inset:0 0 auto;height:46px;z-index:20;background:black;pointer-events:none}
      #action {pointer-events:auto;height:35px}
      #work {height:100%;display:flex;overflow:hidden}
      #work[class] {padding-top:var(--app-shell-header-height)}
      #right {width:23%}
      #pane,#frame,#row,#focus,#layout {display:flex;flex:1;min-height:0;min-width:0;flex-direction:column}
      #pane {overflow:hidden}
      #frame {margin-top:var(--app-shell-main-content-frame-top-offset);--thread-content-top-inset:32px;--thread-scroll-padding-top:28px}
      #layout {padding-top:var(--thread-scroll-edge,0px)}
      #scroll {flex:1;overflow:auto;--body-y:var(--thread-content-top-inset);--focus-y:var(--thread-scroll-padding-top);
        padding-top:calc(var(--body-y) - var(--thread-scroll-edge,0px));scroll-padding-top:calc(var(--focus-y) - var(--thread-scroll-edge,0px))}
      #text {height:2600px;text-align:center;line-height:32px}
      #foot {height:74px;flex:none}
      </style><body><div id="root"><div id="menu">文件　编辑　视图　帮助</div>
      <main data-app-shell-main-surface="default">
        <header data-app-shell-header-edge-scroll><button id="action">观星笔记 ▾</button></header>
        <div id="work"><div id="pane" data-app-shell-main-pane>
          <div id="frame" class="mt-(--app-shell-main-content-frame-top-offset) frame-sywadT">
          <div id="row"><div id="focus" data-app-shell-focus-area="main">
            <div id="layout" class="group/thread-scroll-layout pt-(--thread-scroll-edge)">
              <div id="scroll" class="thread-scroll-container defaultScrollContainer-wYmJMw" data-mcp-app-scroll-host="true">
                <div id="text" data-message-author-role="assistant">今晚的观测计划<br>日落后先看西侧的行星。<br>随后寻找北极星。</div>
              </div><div id="foot">输入消息</div>
            </div>
          </div></div></div>
        </div><aside id="right"></aside></div>
      </main></div></body></html>`)
    if (process.env.STARVEIL_NATIVE_CSS) {
      await page.evaluate(css => {
        const style = document.createElement('style')
        style.textContent = css
        document.head.prepend(style)
      }, fs.readFileSync(process.env.STARVEIL_NATIVE_CSS, 'utf8'))
    }
    await page.evaluate(({source, image}) => (new Function('return (' + source + ')'))()(image, false), {source, image})
    await page.waitForSelector('html[data-summit]')
    await page.evaluate(() => document.querySelector('#summit-controls').shadowRoot.querySelector('#note').style.setProperty('display','none','important'))
    for (const scene of ['fjord', 'snow', 'ink', 'orbit']) {
      await page.evaluate(key => document.querySelector('#summit-controls').shadowRoot.querySelector('[data-scene='+key+']').click(), scene)
      await page.waitForFunction(key => {
        const ui = document.querySelector('#summit-controls').shadowRoot
        return ui.querySelector('[data-scene='+key+']').ariaPressed === 'true' && !ui.querySelector('#save').disabled
      }, scene)
      for (const [width, pad, margin, edge, skip] of [
        [1220,46,0,0], [460,0,46,0], [930,52,0,20], [860,0,0,20],
        [720,46,0,0,'tabs'], [820,0,46,0,'compact'], [900,46,0,0,'other'],
        [920,46,0,0,'split'], [740,0,46,0,'split'], [920,46,0,0,'retained']
      ]) {
        await page.setViewportSize({ width, height: 680 })
        const state = await page.evaluate(({pad, margin, edge, skip}) => {
          const q = id => document.getElementById(id)
          const y = id => q(id).getBoundingClientRect().top
          const w = q('work'), s = q('scroll')
          if (pad) w.className = 'pt-(--app-shell-header-height)'
          else w.removeAttribute('class')
          w.style.setProperty('--app-shell-header-height', pad+'px')
          w.style.setProperty('--app-shell-main-content-frame-top-offset', margin+'px')
          w.style.setProperty('--thread-scroll-edge', edge+'px')
          q('row').toggleAttribute('data-app-shell-tab-row', skip === 'tabs')
          q('layout').classList.toggle('pt-(--thread-scroll-edge)', skip !== 'compact')
          q('focus').dataset.appShellFocusArea = skip === 'other' ? 'right-panel' : 'main'
          const side = q('right')
          if (skip === 'split' || skip === 'retained') side.dataset.appShellFocusArea = 'right-panel'
          else delete side.dataset.appShellFocusArea
          side.inert = skip === 'retained'
          s.scrollTop = 0
          const start = y('text')
          s.scrollTop = start - 26
          return [y('scroll'), start, y('text'), y('right'), y('foot'), y('action'),
            parseFloat(getComputedStyle(s).scrollPaddingTop), getComputedStyle(document.querySelector('header')).backgroundColor,
            document.elementFromPoint(s.clientWidth/2, 33)?.id]
        }, {pad, margin, edge, skip})
        const inset = pad + margin, reserved = skip && skip !== 'retained'
        assert.deepEqual(state, [26 + (reserved ? inset+edge : 0), 58+inset, 26, 26+pad, 606, 26,
          28+(reserved ? -edge : inset), 'rgba(0, 0, 0, 0)', reserved ? (pad ? 'work' : 'pane') : 'text'], [scene,width,state].join(' '))
        if (width === 460 && process.env.STARVEIL_SHOT) await page.screenshot({path: process.env.STARVEIL_SHOT+scene+'.png',clip:{x:0,y:0,width,height:158}})
        await page.locator('#action').click({trial:true,timeout:2000})
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS transparent scroll, toolbar hit testing, menu, composer, sibling pane and layout exclusions across four themes')
  } finally {
    await browser.close()
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
