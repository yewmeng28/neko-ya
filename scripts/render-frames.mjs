// Renders every frame file in src/game/art/cats/<folder>/*.txt to a contact sheet PNG so the
// art can be reviewed without running the game.
// Usage: node scripts/render-frames.mjs [folder] [scale] [size] [cat]   -> .preview/<cat>-frames.png
//   folder: frame folder under src/game/art/cats (default: template)   cat: mochi (default), yuki or kuro
import { deflateSync } from 'node:zlib';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const folder = process.argv[2] ?? 'template';
const cat = process.argv[5] ?? 'mochi';
const scale = Number(process.argv[3] ?? 8);
const SIZE = Number(process.argv[4] ?? 32);
const dir = `src/game/art/cats/${folder}`;

// Fur colours per cat. Keep in sync with src/game/data/cats.ts (this script cannot import TypeScript).
const FUR = {
  mochi: { base: 0xe39a4a, light: 0xf0b46c, dark: 0xb86a2e },
  yuki: { base: 0xe9e4dc, light: 0xfaf8f4, dark: 0x9db0c4, cream: 0xffffff, eye: 0x4a6a8a },
  kuro: { base: 0x3b3538, light: 0x5a5154, dark: 0x2a2528, cream: 0x544a4d, eye: 0xf2c14e, outline: 0x120e10 },
};
const f = FUR[cat];
if (!f) throw new Error(`unknown cat "${cat}"`);
const OUTLINE = f.outline ?? 0x3b2a20;
const COLOURS = {
  o: OUTLINE,
  b: f.base,
  l: f.light,
  d: f.dark,
  c: f.cream ?? 0xf6ead3,
  p: 0xe0a0a0,
  e: f.eye ?? OUTLINE,
  h: 0xf6ead3,
  r: 0x6e1c22,
  t: 0xd9605f,
};
const BG = 0xd9a05b; // the café floor, so a cat is judged against what it really stands on
const GRID = 0xcf965a;

function parseFrames(text) {
  const frames = [];
  let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith('#')) continue;
    if (line === '---') {
      cur = [];
      frames.push(cur);
    } else if (line !== '' && cur) cur.push(line);
  }
  return frames;
}

const anims = readdirSync(dir)
  .filter((f) => f.endsWith('.txt'))
  .sort()
  .map((f) => ({ name: f.replace('.txt', ''), frames: parseFrames(readFileSync(`${dir}/${f}`, 'utf8')) }))
  .filter((a) => {
    const ok = a.frames.every((fr) => fr.length === SIZE);
    if (!ok) console.log(`skipping ${a.name}: not ${SIZE}px (legacy)`);
    return ok;
  });

const FW = SIZE;
const FH = SIZE;
const GAP = 2;
const maxFrames = Math.max(...anims.map((a) => a.frames.length));
const W = maxFrames * (FW * scale + GAP * scale) + GAP * scale;
const H = anims.length * (FH * scale + GAP * scale) + GAP * scale;
const px = Buffer.alloc(W * H * 3);
const put = (x, y, c) => {
  const i = (y * W + x) * 3;
  px[i] = (c >> 16) & 255;
  px[i + 1] = (c >> 8) & 255;
  px[i + 2] = c & 255;
};
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, 0xffffff);

anims.forEach((anim, row) => {
  anim.frames.forEach((frame, col) => {
    const ox = GAP * scale + col * (FW + GAP) * scale;
    const oy = GAP * scale + row * (FH + GAP) * scale;
    for (let y = 0; y < FH * scale; y++)
      for (let x = 0; x < FW * scale; x++) {
        const ch = frame[Math.floor(y / scale)]?.[Math.floor(x / scale)];
        const edge = x % scale === 0 || y % scale === 0;
        put(ox + x, oy + y, COLOURS[ch] ?? (edge ? GRID : BG));
      }
    if (frame.length !== FH || frame.some((r) => r.length !== FW)) console.warn(`${anim.name} frame ${col + 1}: not ${FW}x${FH}`);
  });
});

function crc32(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xff;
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
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;
ihdr[9] = 2;
mkdirSync('.preview', { recursive: true });
const out = `.preview/${cat}-frames.png`;
writeFileSync(
  out,
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]),
);
console.log(`wrote ${out} (${anims.map((a) => `${a.name}:${a.frames.length}`).join(', ')})`);
