const zlib = require('zlib')
const fs = require('fs')
const path = require('path')

const W = 256, H = 256
const img = Buffer.alloc(W * H * 4) // RGBA, all transparent

const S = W / 160 // scale from SVG viewBox (160) to PNG (256)

function px(x, y, r, g, b, a = 255) {
  x = Math.round(x); y = Math.round(y)
  if (x < 0 || x >= W || y < 0 || y >= H) return
  const i = (y * W + x) * 4
  img[i] = r; img[i+1] = g; img[i+2] = b; img[i+3] = a
}

function circle(cx, cy, rad, r, g, b, a = 255) {
  const r2 = rad * rad
  for (let dy = -rad; dy <= rad; dy++)
    for (let dx = -rad; dx <= rad; dx++)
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

function sc(v) { return v * S }

// Document page
roundRect(sc(20), sc(8), sc(120), sc(144), sc(10), 0xea, 0xe4, 0xf8)

// Branch curves
quadBezier([sc(36),sc(72)], [sc(60),sc(40)], [sc(100),sc(56)], 0xc0, 0x90, 0xe0, sc(7))
quadBezier([sc(80),sc(56)], [sc(110),sc(36)], [sc(124),sc(52)], 0xc0, 0x90, 0xe0, sc(5))

// Blossoms: outer pink, inner white
const flowers = [[40,68],[68,44],[98,52],[120,46],[44,54],[62,48]]
flowers.forEach(([x, y]) => {
  circle(sc(x), sc(y), sc(13), 0xff, 0x60, 0x80)
  circle(sc(x), sc(y), sc(5),  0xea, 0xe4, 0xf8)
})

// Text lines
const lineColor = [0xc8, 0xb8, 0xe8]
fillRect(sc(36), sc(96),  sc(88), sc(6), ...lineColor)
fillRect(sc(36), sc(116), sc(88), sc(6), ...lineColor)
fillRect(sc(36), sc(136), sc(52), sc(6), ...lineColor)

// PNG encoding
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

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4)
ihdr[8] = 8; ihdr[9] = 6 // 8-bit RGBA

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
const png = Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', compressed), chunk('IEND', Buffer.alloc(0))])

const outDir = path.join(__dirname, '..', 'assets')
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, 'icon.png'), png)
console.log('assets/icon.png created')
