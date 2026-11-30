// Generates placeholder PWA icons (a pixel cat face) with no dependencies.
// Usage: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BG = [0x3b, 0x2a, 0x20];
const FUR = [0xd9, 0xa0, 0x5b];
const FUR_DARK = [0x8a, 0x5a, 0x3b];
const EAR_IN = [0xe0, 0xa0, 0xa0];
const EYE = [0x3b, 0x2a, 0x20];
const CREAM = [0xf6, 0xea, 0xd3];

// 16×16 design, scaled up with nearest-neighbour. Chars map to colours.
const ART = [
  '................',
  '................',
  '..dd........dd..',
  '.dffd......dffd.',
  '.dfpfddddddfpfd.',
  '.dffffffffffffd.',
  'dffffffffffffffd',
  'dffeffffffffeffd',
  'dffeffffffffeffd',
  'dffffffffffffffd',
  'dffffffppffffffd',
  '.dffffccccffffd.',
  '.dffffffffffffd.',
  '..ddffffffffdd..',
  '....dddddddd....',
  '................',
];
const COLOURS = { '.': BG, d: FUR_DARK, f: FUR, p: EAR_IN, e: EYE, c: CREAM };

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size) {
  const scale = Math.floor(size / 16);
  const offset = Math.floor((size - scale * 16) / 2);
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const ax = Math.min(15, Math.max(0, Math.floor((x - offset) / scale)));
      const ay = Math.min(15, Math.max(0, Math.floor((y - offset) / scale)));
      const inArt = x >= offset && y >= offset && x < offset + scale * 16 && y < offset + scale * 16;
      const col = inArt ? COLOURS[ART[ay][ax]] : BG;
      const i = y * (size * 3 + 1) + 1 + x * 3;
      raw[i] = col[0];
      raw[i + 1] = col[1];
      raw[i + 2] = col[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
for (const size of [180, 192, 512]) {
  writeFileSync(`public/icons/icon-${size}.png`, png(size));
  console.log(`wrote public/icons/icon-${size}.png`);
}
