import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { generateKitchenTextures } from '../src/game/art/kitchenArt';

/**
 * A contact sheet of the kitchen props, for checking the pixel art by eye (this game cannot be seen without a browser).
 * It only runs when asked:  KITCHEN_SHEET=1 npx vitest run scripts/kitchen-sheet.preview.test.ts
 * and writes .preview/kitchen-sheet.png (git-ignored).
 */
type Op = { c: number; x: number; y: number; w: number; h: number };

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(w: number, h: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

describe.skipIf(!process.env.KITCHEN_SHEET)('kitchen props contact sheet', () => {
  it('writes .preview/kitchen-sheet.png', () => {
    const textures = new Map<string, { w: number; h: number; px: Uint8Array }>();
    const scene = {
      textures: { exists: (k: string) => textures.has(k) },
      add: {
        graphics: () => {
          const ops: Op[] = [];
          let colour = 0;
          return {
            fillStyle: (c: number) => (colour = c),
            fillRect: (x: number, y: number, w: number, h: number) => ops.push({ c: colour, x, y, w, h }),
            generateTexture: (key: string, w: number, h: number) => {
              const px = new Uint8Array(w * h * 4);
              for (const o of ops) {
                for (let yy = o.y; yy < o.y + o.h; yy++) {
                  for (let xx = o.x; xx < o.x + o.w; xx++) {
                    if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
                    const i = (yy * w + xx) * 4;
                    px[i] = (o.c >> 16) & 255;
                    px[i + 1] = (o.c >> 8) & 255;
                    px[i + 2] = o.c & 255;
                    px[i + 3] = 255;
                  }
                }
              }
              textures.set(key, { w, h, px });
            },
            destroy: () => undefined,
          };
        },
      },
    };
    generateKitchenTextures(scene as never);

    const Z = 4; // zoom
    const cell = 64;
    const keys = [...textures.keys()];
    const cols = 6;
    const rows = Math.ceil(keys.length / cols);
    const W = cols * cell * Z;
    const H = rows * cell * Z;
    const out = new Uint8Array(W * H * 4);
    for (let i = 0; i < out.length; i += 4) {
      out[i] = 0xe8;
      out[i + 1] = 0xd6;
      out[i + 2] = 0xb5;
      out[i + 3] = 255;
    }
    keys.forEach((k, n) => {
      const t = textures.get(k)!;
      const ox = (n % cols) * cell * Z + 4 * Z;
      const oy = Math.floor(n / cols) * cell * Z + 4 * Z;
      for (let y = 0; y < t.h; y++) {
        for (let x = 0; x < t.w; x++) {
          const s = (y * t.w + x) * 4;
          if (!t.px[s + 3]) continue;
          for (let dy = 0; dy < Z; dy++) {
            for (let dx = 0; dx < Z; dx++) {
              const d = ((oy + y * Z + dy) * W + (ox + x * Z + dx)) * 4;
              out[d] = t.px[s];
              out[d + 1] = t.px[s + 1];
              out[d + 2] = t.px[s + 2];
              out[d + 3] = 255;
            }
          }
        }
      }
    });
    mkdirSync('.preview', { recursive: true });
    writeFileSync('.preview/kitchen-sheet.png', png(W, H, out));
    console.log(keys.join(', '));
  });
});
