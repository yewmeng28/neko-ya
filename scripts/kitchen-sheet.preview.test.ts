import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { generateKitchenTextures } from '../src/game/art/kitchenArt';
import { generateCosmeticTextures } from '../src/game/art/cosmeticArt';
import { CAT_ANIMS } from '../src/game/art/cats/template';
import { catColours } from '../src/game/art/furPalette';
import { headAnchor } from '../src/game/systems/CatAnchors';
import { COSMETICS } from '../src/game/data/cosmetics';
import { CATS } from '../src/game/data/cats';

/**
 * Contact sheets for checking the pixel art by eye (this game cannot be seen without a browser). They only run when asked:
 *   KITCHEN_SHEET=1 npx vitest run scripts/kitchen-sheet.preview.test.ts
 * and write .preview/kitchen-sheet.png (the kitchen props) and .preview/cosmetics-sheet.png (hats and neckwear on the cats),
 * both git-ignored.
 */
type Op = { c: number; x: number; y: number; w: number; h: number };
type Tex = { w: number; h: number; px: Uint8Array };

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

/** A stand-in for a Phaser scene that records Graphics fillRects and turns them into pixel textures. */
function fakeScene(textures: Map<string, Tex>) {
  return {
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
}

class Canvas {
  readonly px: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
    bg = 0xe8d6b5,
  ) {
    this.px = new Uint8Array(w * h * 4);
    for (let i = 0; i < this.px.length; i += 4) {
      this.px[i] = (bg >> 16) & 255;
      this.px[i + 1] = (bg >> 8) & 255;
      this.px[i + 2] = bg & 255;
      this.px[i + 3] = 255;
    }
  }
  /** Draw a pixel at zoom Z (a block of Z x Z). */
  dot(x: number, y: number, rgb: [number, number, number], z: number): void {
    for (let dy = 0; dy < z; dy++) {
      for (let dx = 0; dx < z; dx++) {
        const X = x * z + dx;
        const Y = y * z + dy;
        if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) continue;
        const d = (Y * this.w + X) * 4;
        this.px[d] = rgb[0];
        this.px[d + 1] = rgb[1];
        this.px[d + 2] = rgb[2];
      }
    }
  }
  tex(t: Tex, ox: number, oy: number, z: number): void {
    for (let y = 0; y < t.h; y++) {
      for (let x = 0; x < t.w; x++) {
        const s = (y * t.w + x) * 4;
        if (t.px[s + 3]) this.dot(ox + x, oy + y, [t.px[s], t.px[s + 1], t.px[s + 2]], z);
      }
    }
  }
  save(path: string): void {
    mkdirSync('.preview', { recursive: true });
    writeFileSync(path, png(this.w, this.h, this.px));
  }
}

const rgbOf = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

describe.skipIf(!process.env.KITCHEN_SHEET)('art contact sheets', () => {
  it('writes .preview/kitchen-sheet.png', () => {
    const textures = new Map<string, Tex>();
    generateKitchenTextures(fakeScene(textures) as never);
    const Z = 4;
    const cell = 64;
    const keys = [...textures.keys()];
    const cols = 6;
    const rows = Math.ceil(keys.length / cols);
    const c = new Canvas(cols * cell * Z, rows * cell * Z);
    keys.forEach((k, n) => c.tex(textures.get(k)!, (n % cols) * cell + 4, Math.floor(n / cols) * cell + 4, Z));
    c.save('.preview/kitchen-sheet.png');
    console.log(keys.join(', '));
  });

  it('writes .preview/cosmetics-sheet.png: hats and neckwear on each pose', () => {
    const textures = new Map<string, Tex>();
    generateCosmeticTextures(fakeScene(textures) as never);
    const Z = 6;
    const poses: [string, number][] = [['idle', 0], ['idle', 1], ['blink', 0], ['walk', 0], ['walk', 1], ['eat', 0], ['sleep', 0], ['relaxed', 0]];
    const outfits: [string, string][] = [['barista-cap', 'apron'], ['chef-hat', 'bandana'], ['party-hat', 'bow-tie']];
    const cell = 46;
    const c = new Canvas(poses.length * cell * Z, outfits.length * cell * Z);
    const fur = CATS.find((x) => x.id === 'yuki')!.fur;
    const colours = catColours(fur);
    outfits.forEach(([hatId, neckId], r) => {
      poses.forEach(([anim, f], col) => {
        const frame = CAT_ANIMS.find((a) => a.name === anim)!.frames[f];
        const ox = col * cell + 7;
        const oy = r * cell + 11;
        frame.forEach((row, y) => [...row].forEach((ch, x) => {
          const colr = colours[ch];
          if (colr !== undefined) c.dot(ox + x, oy + y, rgbOf(colr), Z);
        }));
        const a = headAnchor(frame);
        if (!a) return;
        const neck = textures.get(COSMETICS.find((x) => x.id === neckId)!.texture)!;
        const hat = textures.get(COSMETICS.find((x) => x.id === hatId)!.texture)!;
        c.tex(neck, ox + Math.round(a.x + 1 - neck.w / 2), oy + Math.min(a.y + 11, 32 - neck.h), Z); // as CosmeticOverlay does
        c.tex(hat, ox + Math.round(a.x - hat.w / 2), oy + a.y + 3 - hat.h, Z);
      });
    });
    c.save('.preview/cosmetics-sheet.png');
  });
});
