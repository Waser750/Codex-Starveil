'use strict'

// Regenerate raster assets. To edit a scene, run its paint.cjs first.
//   node tools/render.cjs --default-only     requires sharp
//   node tools/render.cjs                    also requires Playwright Chromium
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const sharp = require('sharp')

const root = path.resolve(__dirname, '..')
const art = path.join(root, 'wallpapers')
const width = 1920
const height = 1200

// A quiet, seeded blue field for the custom wallpaper slot. All pixels are
// computed here, including the glow around the handful of brighter stars.
function nightSky() {
  let seed = 0x5196b2f
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
  const rgb = Buffer.alloc(width * height * 3)
  for (let x = 0; x < width; ++x) {
    const u = x / width
    const horizon = 0.67 - 0.56 * u + 0.05 * Math.sin(7 * u)
    for (let y = 0; y < height; ++y) {
      const v = y / height
      const air = Math.exp(-6 * (v - horizon) ** 2)
      const mist = Math.exp(-8 * (u - 0.84) ** 2 - 13 * (v - 0.25) ** 2)
      const dusk = Math.exp(-10 * (u - 0.18) ** 2 - 18 * (v - 0.65) ** 2)
      const noise = 3 * (random() - 0.5)
      const i = 3 * (y * width + x)
      rgb[i] = 8 + 5 * air + 4 * mist + 17 * dusk + noise
      rgb[i + 1] = 13 + 15 * air + 19 * mist + 5 * dusk + noise
      rgb[i + 2] = 30 + 26 * air + 26 * mist + 20 * dusk + noise
    }
  }
  for (let i = 0; i < 1060; ++i) {
    const x = random() * width
    const y = random() * height
    const b = random() ** 4
    const bright = i < 16
    const size = bright ? 1.18 : 0.36 + b * 0.48
    const reach = bright ? 18 : 4
    const tint = random() > 0.9 ? [1, 0.87, 0.72] : [0.79, 0.91, 1]
    const intensity = bright ? 190 : 24 + b * 130
    for (let py = Math.max(0, Math.floor(y - reach)); py < Math.min(height, y + reach); ++py) {
      for (let px = Math.max(0, Math.floor(x - reach)); px < Math.min(width, x + reach); ++px) {
        const d = (x - px) ** 2 + (y - py) ** 2
        const light = intensity * Math.exp(-d / (2 * size * size)) +
          (bright ? 36 * Math.exp(-d / 65) : 0)
        const j = (py * width + px) * 3
        for (let c = 0; c < 3; ++c) {
          rgb[j + c] = Math.min(255, rgb[j + c] + Math.round(light * tint[c]))
        }
      }
    }
  }
  return sharp(rgb, {raw: {width, height, channels: 3}})
}

function thumbnail(image) {
  return sharp(image).resize(172, 106).webp({quality: 84}).toBuffer()
}

async function renderScenes() {
  const {chromium} = require('playwright')
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--disable-background-networking', '--disable-component-update',
      '--disable-extensions', '--host-resolver-rules=MAP * ~NOTFOUND']
  })
  try {
    const page = await browser.newPage({
      viewport: {width, height}, deviceScaleFactor: 1, javaScriptEnabled: false,
      offline: true, serviceWorkers: 'block'
    })
    for (const scene of ['fjord', 'ink', 'orbit']) {
      const folder = path.join(art, scene)
      const url = pathToFileURL(path.join(folder, 'wall.svg')).href
      await page.goto(url, {waitUntil: 'load'})
      if (await page.locator('svg').count() !== 1) throw Error('Expected one SVG: ' + scene)
      const pixels = await page.screenshot({animations: 'disabled'})
      await fs.writeFile(path.join(folder, 'wall.webp'),
        await sharp(pixels).webp({quality: 94, effort: 6}).toBuffer())
      await fs.writeFile(path.join(folder, 'thumb.webp'), await thumbnail(pixels))
      console.log('Rendered', scene)
    }
  } finally {
    await browser.close()
  }
}

async function main() {
  const args = process.argv.slice(2)
  if (args.length > 1 || (args.length && args[0] !== '--default-only')) {
    throw Error('Usage: node tools/render.cjs [--default-only]')
  }
  const jpeg = await nightSky().jpeg({quality: 93, chromaSubsampling: '4:4:4'}).toBuffer()
  await fs.writeFile(path.join(root, 'default.jpg'), jpeg)
  await fs.writeFile(path.join(art, 'default-thumb.webp'), await thumbnail(jpeg))
  console.log('Rendered custom slot')
  if (!args.length) await renderScenes()
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})