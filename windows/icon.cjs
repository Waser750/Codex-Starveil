'use strict'

// Rebuild the Windows shortcut icon with: node windows/icon.cjs
// All shapes are drawn here. No external fonts or artwork are required.
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')

const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]

function star(x, y, radius) {
  return `<path fill="#faffff" transform="translate(${x} ${y}) scale(${radius})"
    d="M0 -1 C.14 -.27 .19 -.19 .86 0 C.19 .19 .14 .27 0 1 C-.14 .27 -.19 .19 -.86 0 C-.19 -.19 -.14 -.27 0 -1Z"/>`
}

function artwork(size) {
  const tiny = size <= 24
  const radius = tiny ? 61 : 57
  const peak = tiny ? 'M44 233L146 138L256 225Z' : 'M37 236L145 138L162 153L173 158L254 220Z'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 256 256">
  <defs>
    <clipPath id="frame"><rect width="256" height="256" rx="${radius}"/></clipPath>
    <linearGradient id="sky" x2=".3" y2="1">
      <stop stop-color="#081333"/><stop offset=".45" stop-color="#102c5b"/>
      <stop offset=".81" stop-color="#116a91"/><stop offset="1" stop-color="#255eb7"/>
    </linearGradient>
    <radialGradient id="halo">
      <stop stop-color="#e6ffff" stop-opacity=".94"/><stop offset=".27" stop-color="#65e7ff" stop-opacity=".38"/>
      <stop offset="1" stop-color="#3e90fc" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="mist" x1="0" y1="0" x2=".2" y2="1">
      <stop offset=".33" stop-color="#00aaff" stop-opacity="0"/><stop offset=".69" stop-color="#1cdce1" stop-opacity=".2"/>
      <stop offset="1" stop-color="#57f7cb" stop-opacity=".86"/>
    </linearGradient>
    <linearGradient id="veil" x1="0" y1=".6" x2="1" y2=".3">
      <stop stop-color="#34bfed"/><stop offset=".32" stop-color="#40ffd7"/>
      <stop offset=".57" stop-color="#c3ffec"/><stop offset=".83" stop-color="#38fcbc"/>
      <stop offset="1" stop-color="#30cedc"/>
    </linearGradient>
    <linearGradient id="snow" x2=".3" y2="1">
      <stop stop-color="#ffffff"/><stop offset=".4" stop-color="#d6f7ff"/><stop offset="1" stop-color="#458bdc"/>
    </linearGradient>
    <linearGradient id="rock" x2=".5" y2="1">
      <stop stop-color="#1b548d"/><stop offset="1" stop-color="#0a1c46"/>
    </linearGradient>
    <linearGradient id="base" x2=".8" y2=".5">
      <stop stop-color="#163566"/><stop offset="1" stop-color="#081432"/>
    </linearGradient>
  </defs>
  <g clip-path="url(#frame)">
    <rect width="256" height="256" fill="url(#sky)"/>
    <circle cx="69" cy="62" r="65" fill="url(#halo)"/>
    <path fill="url(#mist)" d="M-8 -8H263V10Q226 85 178 91C98 98 80 195 -8 101Z"/>
    <path fill="url(#veil)" d="M-8 97C80 191 98 94 178 87Q226 81 263 6C247 78 220 103 173 112C115 121 72 204 -8 133Z"/>
    ${tiny ? '' : `<path fill="#c9ffed" fill-opacity=".6" d="M-5 105C82 194 108 89 174 90Q225 86 254 25Q222 94 172 96C115 99 68 194 -5 105Z"/>
    <path fill="#4effc6" fill-opacity=".42" d="M81 117C118 76 183 91 212 14C199 72 140 79 81 117Z"/>
    <path fill="#6bdfef" fill-opacity=".5" d="M139 140C179 108 231 135 267 55C240 137 176 113 139 140Z"/>
    ${star(132, 42, 11)}
    <path fill="#99f8ff" d="M29 78h4v4h-4zM159 63h3v3h-3zM94 28h3v3h-3zM221 133h4v4h-4z"/>`}
    ${star(69, 62, tiny ? 52 : 43)}
    <path fill="#286b9f" d="M-8 221L58 164L112 212L220 147L266 176V264H-8Z"/>
    <path fill="#8fe2f8" d="M-4 217L58 164L39 198L55 192L24 219Z"/>
    <path fill="url(#rock)" d="${peak}"/>
    <path fill="${tiny ? '#d9f7ff' : 'url(#snow)'}" d="${tiny
      ? 'M42 234L146 138L128 189L150 180L107 217Z'
      : 'M37 236L145 138L129 174L137 171L111 201L126 195L88 226Z'}"/>
    ${tiny ? '' : `<path fill="#96d3fa" d="M145 138L162 153L173 158L207 184L170 167L175 178L156 163Z"/>
    <path fill="#427dc0" d="M145 138L132 183L148 176L134 201L162 190L157 169Z"/>
    <path fill="#3375aa" d="M199 160L220 147L213 168L194 173Z"/>`}
    <path fill="url(#base)" d="M-6 193L32 197L70 217L111 208L143 214L203 182L262 173V262H-6Z"/>
    ${tiny ? '' : '<path fill="#0b1f44" d="M-4 221L36 207L84 223L123 221L163 231L220 227L264 242V260H-4Z"/>'}
  </g>
  ${tiny ? '' : `<rect x="1.5" y="1.5" width="253" height="253" rx="${radius - 1.5}" fill="none" stroke="#a5e9ff" stroke-opacity=".22" stroke-width="3"/>`}
</svg>`
}

// Small frames use bottom-up 32-bit BGRA and a DWORD-aligned transparency mask.
// An AND bit is set only for fully transparent pixels. Preserve soft alpha edges.
function dib(pixels, size) {
  const stride = Math.ceil(size / 32) * 4
  const mask = 40 + pixels.length
  const out = Buffer.alloc(mask + stride * size)
  out.writeUInt32LE(40, 0)
  out.writeUInt32LE(size, 4)
  out.writeUInt32LE(2 * size, 8)
  out.writeUInt16LE(1, 12)
  out.writeUInt16LE(32, 14)
  out.writeUInt32LE(pixels.length, 20)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src = ((size - 1 - y) * size + x) * 4
      const dst = 40 + (y * size + x) * 4
      if (!pixels[src + 3]) {
        out[mask + y * stride + (x >> 3)] |= 0x80 >> (x & 7)
        continue
      }
      out[dst] = pixels[src + 2]
      out[dst + 1] = pixels[src + 1]
      out[dst + 2] = pixels[src]
      out[dst + 3] = pixels[src + 3]
    }
  }
  return out
}

async function main() {
  const directory = Buffer.alloc(6 + sizes.length * 16)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(sizes.length, 4)
  const frames = [directory]
  let offset = directory.length
  for (const [i, size] of sizes.entries()) {
    const image = sharp(Buffer.from(artwork(size))).resize(size, size).ensureAlpha()
    const frame = size >= 96
      ? await image.png({compressionLevel: 9}).toBuffer()
      : dib(await image.raw().toBuffer(), size)
    const entry = 6 + 16 * i
    directory[entry] = directory[entry + 1] = size % 256
    directory.writeUInt16LE(1, entry + 4)
    directory.writeUInt16LE(32, entry + 6)
    directory.writeUInt32LE(frame.length, entry + 8)
    directory.writeUInt32LE(offset, entry + 12)
    offset += frame.length
    frames.push(frame)
  }
  await fs.writeFile(path.join(__dirname, 'starveil.ico'), Buffer.concat(frames))
  console.log('starveil.ico:', sizes.join(', '), 'px')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
