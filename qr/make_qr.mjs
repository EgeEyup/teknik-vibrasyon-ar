#!/usr/bin/env node
// Verilen adres için QR kodu üretir. Ek paket gerekmez (Node 18+).
//
//   node qr/make_qr.mjs https://ornek.github.io/teknik-vibrasyon-ar/
//   node qr/make_qr.mjs https://ornek.github.io/teknik-vibrasyon-ar/ --ec Q
//
// Çıktı:  qr.svg            (site kökü, sayfa bunu gösterir)
//         qr/qr-baski.png   (baskı için, 300 dpi)

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const QUIET = 4;        // sessiz bölge, modül
const PNG_MODULE = 40;  // baskı PNG'sinde bir modülün piksel boyu
const PNG_DPI = 300;

// Sürüm 1-20 için blok tabloları (ISO/IEC 18004). İlk eleman kullanılmaz.
const TABLES = {
  Q: {
    bits: 3,
    ecPerBlock: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30],
    blocks: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20],
  },
  H: {
    bits: 2,
    ecPerBlock: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28],
    blocks: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25],
  },
};
const MAX_VERSION = 20;

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const bit = (value, i) => ((value >>> i) & 1) === 1;

// Sürümün toplam kod sözcüğü sayısı (veri + hata düzeltme).
function totalCodewords(version) {
  let modules = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    modules -= (25 * align - 10) * align - 55;
    if (version >= 7) modules -= 36;
  }
  return Math.floor(modules / 8);
}

function dataCodewords(version, ec) {
  return totalCodewords(version) - TABLES[ec].ecPerBlock[version] * TABLES[ec].blocks[version];
}

// GF(256), üreteç polinomu 0x11D
function gfMul(a, b) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((b >>> i) & 1) * a;
  }
  return z;
}

function rsDivisor(degree) {
  const out = new Uint8Array(degree);
  out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      out[j] = gfMul(out[j], root);
      if (j + 1 < degree) out[j] ^= out[j + 1];
    }
    root = gfMul(root, 2);
  }
  return out;
}

function rsRemainder(data, divisor) {
  const out = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ out[0];
    out.copyWithin(0, 1);
    out[out.length - 1] = 0;
    for (let i = 0; i < divisor.length; i++) out[i] ^= gfMul(divisor[i], factor);
  }
  return out;
}

function encodeData(bytes, version, ec) {
  const capacity = dataCodewords(version, ec);
  const bits = [];
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);                              // bayt kipi
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, capacity * 8 - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity * 8; pad ^= 0xec ^ 0x11) push(pad, 8);

  const data = new Uint8Array(capacity);
  bits.forEach((b, i) => { data[i >>> 3] |= b << (7 - (i & 7)); });
  return data;
}

function addErrorCorrection(data, version, ec) {
  const { ecPerBlock, blocks } = TABLES[ec];
  const ecLength = ecPerBlock[version];
  const count = blocks[version];
  const total = totalCodewords(version);
  const shortBlocks = count - (total % count);
  const shortData = Math.floor(total / count) - ecLength;
  const divisor = rsDivisor(ecLength);

  const parts = [];
  for (let i = 0, offset = 0; i < count; i++) {
    const length = shortData + (i < shortBlocks ? 0 : 1);
    const chunk = data.subarray(offset, offset + length);
    offset += length;
    parts.push({ chunk, ec: rsRemainder(chunk, divisor) });
  }

  const out = [];
  for (let i = 0; i <= shortData; i++) {
    for (const p of parts) if (i < p.chunk.length) out.push(p.chunk[i]);
  }
  for (let i = 0; i < ecLength; i++) for (const p of parts) out.push(p.ec[i]);
  return out;
}

function alignmentPositions(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const out = [6];
  for (let pos = version * 4 + 10; out.length < count; pos -= step) out.splice(1, 0, pos);
  return out;
}

function penalty(m) {
  const n = m.length;
  let score = 0;
  let dark = 0;
  const get = [(a, b) => m[a][b], (a, b) => m[b][a]];
  const finder = [1, 0, 1, 1, 1, 0, 1];
  for (const at of get) {
    for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b <= n; b++) {
        if (b < n && at(a, b) === at(a, b - 1)) { run++; continue; }
        if (run >= 5) score += run - 2;
        run = 1;
      }
      for (let b = 0; b + 7 <= n; b++) {
        if (!finder.every((v, i) => at(a, b + i) === (v === 1))) continue;
        const light = (from) => [0, 1, 2, 3].every((i) => {
          const p = from + i;
          return p < 0 || p >= n || !at(a, p);
        });
        if (light(b - 4) || light(b + 7)) score += 40;
      }
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1]
        && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}

/** Metni QR matrisine çevirir. `true` koyu modüldür. */
export function encodeQr(text, { ec = 'H', mask = null, minVersion = 1 } = {}) {
  const bytes = new TextEncoder().encode(text);
  let version = minVersion;
  while (version <= MAX_VERSION
    && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > dataCodewords(version, ec) * 8) version++;
  if (version > MAX_VERSION) throw new Error('Adres bu QR üretici için fazla uzun.');

  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { modules[y][x] = dark; fixed[y][x] = true; };

  // Zamanlama çizgileri
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }

  // Köşe kareleri ve ayırıcılar
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, ring !== 2 && ring !== 4);
      }
    }
  }

  // Hizalama kareleri
  const align = alignmentPositions(version);
  const last = align.length - 1;
  align.forEach((cx, i) => align.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }));

  // Biçim bilgisi (hata düzeltme düzeyi + maske)
  const drawFormat = (m) => {
    const data = (TABLES[ec].bits === 3 ? 0b11 : 0b10) << 3 | m;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) set(8, i, bit(bits, i));
    set(8, 7, bit(bits, 6));
    set(8, 8, bit(bits, 7));
    set(7, 8, bit(bits, 8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(bits, i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(bits, i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(bits, i));
    set(8, size - 8, true);
  };
  drawFormat(0);

  // Sürüm bilgisi
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, bit(bits, i));
      set(b, a, bit(bits, i));
    }
  }

  // Veri, sağ alttan zikzak
  const codewords = addErrorCorrection(encodeData(bytes, version, ec), version, ec);
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
        if (fixed[y][x] || index >= codewords.length * 8) continue;
        modules[y][x] = bit(codewords[index >>> 3], 7 - (index & 7));
        index++;
      }
    }
  }

  const applyMask = (m) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[m](x, y)) modules[y][x] = !modules[y][x];
    }
  };
  let best = mask;
  if (best === null) {
    let lowest = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      const score = penalty(modules);
      if (score < lowest) { lowest = score; best = m; }
      applyMask(m);
    }
  }
  applyMask(best);
  drawFormat(best);
  return { modules, size, version, mask: best, ec };
}

export function toSvg({ modules, size }) {
  const full = size + QUIET * 2;
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!modules[y][x]) continue;
      let width = 1;
      while (x + width < size && modules[y][x + width]) width++;
      path += `M${x + QUIET} ${y + QUIET}h${width}v1h-${width}z`;
      x += width - 1;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" width="${full * 8}" height="${full * 8}" shape-rendering="crispEdges">`
    + `<path fill="#fff" d="M0 0h${full}v${full}H0z"/><path fill="#000" d="${path}"/></svg>\n`;
}

function crc32(buffer) {
  let crc = ~0;
  for (const b of buffer) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

export function toPng({ modules, size }, scale = PNG_MODULE) {
  const width = (size + QUIET * 2) * scale;
  const stride = 1 + Math.ceil(width / 8);
  const raw = Buffer.alloc(stride * width, 0xff);   // 1 bit gri ton, 1 = beyaz
  for (let y = 0; y < width; y++) {
    raw[y * stride] = 0;
    const row = modules[Math.floor(y / scale) - QUIET];
    if (!row) continue;
    for (let x = 0; x < width; x++) {
      if (row[Math.floor(x / scale) - QUIET]) raw[y * stride + 1 + (x >>> 3)] &= ~(0x80 >>> (x & 7));
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(width, 4);
  header[8] = 1;
  const density = Buffer.alloc(9);
  const perMetre = Math.round(PNG_DPI / 0.0254);
  density.writeUInt32BE(perMetre, 0);
  density.writeUInt32BE(perMetre, 4);
  density[8] = 1;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('pHYs', density),
    chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function main(argv) {
  const args = [...argv];
  let ec = 'H';
  const flag = args.indexOf('--ec');
  if (flag !== -1) ec = (args.splice(flag, 2)[1] ?? '').toUpperCase();
  const [address] = args;

  if (args.length !== 1 || !TABLES[ec]) {
    console.error('Kullanım: node qr/make_qr.mjs <https adresi> [--ec Q|H]');
    process.exit(1);
  }
  if (!URL.canParse(address) || !/^https?:$/.test(new URL(address).protocol)) {
    console.error(`Geçerli bir http(s) adresi değil: ${address}`);
    process.exit(1);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const svgPath = join(here, '..', 'qr.svg');
  const pngPath = join(here, 'qr-baski.png');
  const qr = encodeQr(address, { ec });
  writeFileSync(svgPath, toSvg(qr));
  writeFileSync(pngPath, toPng(qr));

  const full = qr.size + QUIET * 2;
  const cm = ((full * PNG_MODULE) / PNG_DPI) * 2.54;
  console.log(`Adres : ${address}`);
  console.log(`QR    : sürüm ${qr.version}, düzey ${qr.ec}, ${qr.size}x${qr.size} modül + ${QUIET} modül sessiz bölge`);
  console.log(`Yazıldı: ${relative(process.cwd(), svgPath)}, ${relative(process.cwd(), pngPath)} (${full * PNG_MODULE} px, 300 dpi'de ${cm.toFixed(1)} cm)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
