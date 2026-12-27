// Sweep solid palette tokens. Wallpaper compositing and user opacity are separate.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const src = fs.readFileSync(path.resolve(__dirname, '../src/skin.js'), 'utf8')
const start = src.indexOf('  const colorParts=')
const end = src.indexOf('  let extracted,')
assert.ok(start > 0 && end > start)
const { makeTone, readTone } = vm.runInNewContext(src.slice(start, end) + '({makeTone, readTone})')

function lum(value) {
  assert.match(value, /^#[a-f0-9]{6}$/)
  return value.slice(1).match(/../g).reduce((y, pair, i) => {
    const v = parseInt(pair, 16) / 255
    const linear = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    return y + [0.2126, 0.7152, 0.0722][i] * linear
  }, 0.05)
}
function check(a, b) {
  const contrast = Math.max(a / b, b / a)
  assert.ok(contrast >= 4.5, 'Contrast ratio ' + contrast)
  lowest = Math.min(lowest, contrast)
}
assert.equal(readTone(null).mode, 'default')
assert.equal(readTone({mode:'manual', seed:'url(example)'}).mode, 'default')
const sample = readTone({mode:'manual', seed:'#AB01CD', parts:{bubble:'#AB01CD', side:'#abc', extra:'#123456'}})
assert.equal(sample.seed, '#ab01cd')
assert.deepEqual(Object.keys(sample.parts), ['bubble'])
let lowest = Infinity, count = 0
const levels = Array.from({length:16}, (_, i) => (i * 17).toString(16).padStart(2, '0'))
for (const light of [true, false]) {
  for (const r of levels) for (const g of levels) for (const b of levels) {
    const seed = '#' + r + g + b
    for (const parts of [{}, {side:seed, editor:seed, bubble:seed, card:seed}]) {
      const t = makeTone(seed, light, parts)
      const foregrounds = [t.text, t.hint, t.secondary, t.accent].map(lum)
      for (const c of [t.panel, ...Object.values(t.colors), t.cap, t.code, t.active]) {
        const y = lum(c)
        for (const f of foregrounds) check(y, f)
      }
      check(lum(t.on), lum(t.accent))
      count++
    }
  }
}
console.log('PASS validated preferences and', count, 'solid palettes, minimum contrast', lowest.toFixed(3))
