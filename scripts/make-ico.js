// Generates assets/icon.ico with 16x16, 32x32, 48x48, 256x256 images
// Uses same Hana design as make-icon.js, pure Node.js, no deps
const zlib = require('zlib')
const fs = require('fs')
const path = require('path')

function drawIcon(SIZE) {
  const img = Buffer.alloc(SIZE * SIZE * 4)
  const S = SIZE / 160

  function px(x, y, r, g, b, a = 255) {
    x = Math.round(x); y = Math.round(y)
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return
    const i = (y * SIZE + x) * 4
    img[i] = r; img[i+1] = g; img[i+2] = b; img[i+3] = a
  }

  function circle(cx, cy, rad, r, g, b, a = 255) {
    const r2 = rad * rad
    for (let dy = -Math.ceil(rad); dy <= Math.ceil(rad); dy++)
      for (let dx = -Math.ceil(rad); dx <= Math.ceil(rad); dx++)
        if (dx*dx + dy*dy <= r2) px(cx+dx, cy+dy, r, g, b, a)
  }

  function fillRect(x, y, w, h, r, g, b, a = 255) {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++)
        px(x+dx, y+dy, r, g, b, a)
  }

  function roundRect(x, y, w, h, rx, r, g, b, a = 255) {
    fillRect(x+rx, y,    w-2*rx, h,      r, g, b, a)
    fillRect(x,    y+rx, w,      h-2*rx, r, g, b, a)
    circle(x+rx,   y+rx,   rx, r, g, b, a)
    circle(x+w-rx, y+rx,   rx, r, g, b, a)
    circle(x+rx,   y+h-rx, rx, r, g, b, a)
    circle(x+w-rx, y+h-rx, rx, r, g, b, a)
  }

  function stroke(x0, y0, x1, y1, r, g, b, width) {
    const dx = x1-x0, dy = y1-y0
    const steps = Math.max(Math.abs(dx), Math.abs(dy)) * 2
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      circle(x0 + dx*t, y0 + dy*t, width/2, r, g, b)
    }
  }

  function quadBezier(p0, p1, p2, r, g, b, width) {
    const steps = 300
    let px_ = p0[0], py_ = p0[1]
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const x = (1-t)*(1-t)*p0[0] + 2*(1-t)*t*p1[0] + t*t*p2[0]
      const y = (1-t)*(1-t)*p0[1] + 2*(1-t)*t*p1[1] + t*t*p2[1]
      stroke(px_, py_, x, y, r, g, b, width)
      px_ = x; py_ = y
    }
  }

  const sc = v => v * S

  // Document page
  roundRect(sc(20), sc(8), sc(120), sc(144), sc(10), 0xea, 0xe4, 0xf8)

  // Branch curves
  quadBezier([sc(36),sc(72)], [sc(60),sc(40)], [sc(100),sc(56)], 0xc0, 0x90, 0xe0, sc(7))
  quadBezier([sc(80),sc(56)], [sc(110),sc(36)], [sc(124),sc(52)], 0xc0, 0x90, 0xe0, sc(5))

  // Blossoms
  const flowers = [[40,68],[68,44],[98,52],[120,46]]
  flowers.forEach(([x, y]) => {
    circle(sc(x), sc(y), sc(13), 0xff, 0x60, 0x80)
    circle(sc(x), sc(y), sc(5),  0xea, 0xe4, 0xf8)
  })

  // Text lines
  const lc = [0xc8, 0xb8, 0xe8]
  fillRect(sc(36), sc(96),  sc(88), sc(6), ...lc)
  fillRect(sc(36), sc(116), sc(88), sc(6), ...lc)
  fillRect(sc(36), sc(136), sc(52), sc(6), ...lc)

  return img
}

function crc32(buf) {
  const table = []
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
    table[i] = c
  }
  let crc = 0xFFFFFFFF
  for (const b of buf) crc = table[(crc ^ b) & 0xFF] ^ (crc >>> 8)
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function chunk(type, data) {
  const t = Buffer.from(type)
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, data])))
  return Buffer.concat([len, t, data, c])
}

function makePng(size) {
  const img = drawIcon(size)
  const W = size, H = size
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4)
  ihdr[8] = 8; ihdr[9] = 6

  const raw = Buffer.alloc(H * (1 + W * 4))
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 4
      const di = y * (1 + W * 4) + 1 + x * 4
      raw[di] = img[si]; raw[di+1] = img[si+1]; raw[di+2] = img[si+2]; raw[di+3] = img[si+3]
    }
  }

  const compressed = zlib.deflateSync(raw)
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', compressed), chunk('IEND', Buffer.alloc(0))])
}

// ICO format: header + directory + PNG data (modern ICO supports embedded PNGs)
const sizes = [16, 32, 48, 256]
const pngs = sizes.map(s => makePng(s))

// ICO header: 6 bytes
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0)  // reserved
header.writeUInt16LE(1, 2)  // type: icon
header.writeUInt16LE(sizes.length, 4)  // count

// Directory entries: 16 bytes each
const dirSize = sizes.length * 16
const dataOffset = 6 + dirSize
let offset = dataOffset

const dirs = []
for (let i = 0; i < sizes.length; i++) {
  const entry = Buffer.alloc(16)
  const s = sizes[i]
  entry[0] = s === 256 ? 0 : s   // width (0 = 256)
  entry[1] = s === 256 ? 0 : s   // height
  entry[2] = 0   // color count
  entry[3] = 0   // reserved
  entry.writeUInt16LE(1, 4)  // planes
  entry.writeUInt16LE(32, 6) // bit count
  entry.writeUInt32LE(pngs[i].length, 8)
  entry.writeUInt32LE(offset, 12)
  dirs.push(entry)
  offset += pngs[i].length
}

const ico = Buffer.concat([header, ...dirs, ...pngs])
const outDir = path.join(__dirname, '..', 'assets')
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico)
console.log('assets/icon.ico created (' + ico.length + ' bytes)')
