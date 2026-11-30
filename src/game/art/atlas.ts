import Phaser from 'phaser';
import { PAL } from './palette';
import { FRAME_SIZE, frameProblems, type AnimDef } from './frames';

/** Three-tone fur ramp. Cream, pink and outline colours are shared by every cat. */
export interface FurPalette {
  base: number;
  light: number;
  dark: number;
}

export const atlasKey = (catId: string): string => `cat:${catId}`;
export const animKey = (catId: string, anim: string): string => `${catId}:${anim}`;
export const SHADOW_KEY = 'cat:shadow';

/**
 * Packs a cat's text frames into one atlas texture and registers a Phaser animation
 * per AnimDef. Frames are named `${anim}_${index}`, exactly as a Texture Packer / Aseprite
 * atlas would be, so a real PNG atlas can be swapped in without changing any game code.
 */
export function buildCatAtlas(scene: Phaser.Scene, catId: string, fur: FurPalette, anims: AnimDef[]): void {
  const key = atlasKey(catId);
  if (scene.textures.exists(key)) return;

  for (const anim of anims) {
    anim.frames.forEach((frame, i) => {
      const problems = frameProblems(frame);
      if (problems.length) throw new Error(`${catId}/${anim.name} frame ${i + 1}: ${problems.join('; ')}`);
    });
  }

  const colours: Record<string, number> = {
    o: PAL.outline,
    b: fur.base,
    l: fur.light,
    d: fur.dark,
    c: PAL.cream,
    p: PAL.dustyPink,
    e: PAL.outline,
    h: PAL.cream,
    r: PAL.mouth,
    t: PAL.tongue,
  };

  const all = anims.flatMap((a) => a.frames.map((frame, i) => ({ name: `${a.name}_${i}`, frame })));
  const canvasTex = scene.textures.createCanvas(key, FRAME_SIZE * all.length, FRAME_SIZE);
  if (!canvasTex) throw new Error(`Could not create atlas texture for ${catId}`);
  const ctx = canvasTex.getContext();

  all.forEach(({ name, frame }, index) => {
    const ox = index * FRAME_SIZE;
    frame.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = colours[row[x]];
        if (c === undefined) continue;
        ctx.fillStyle = '#' + c.toString(16).padStart(6, '0');
        ctx.fillRect(ox + x, y, 1, 1);
      }
    });
    canvasTex.add(name, 0, ox, 0, FRAME_SIZE, FRAME_SIZE);
  });
  canvasTex.refresh();
  canvasTex.setFilter(Phaser.Textures.FilterMode.NEAREST);

  for (const anim of anims) {
    const ak = animKey(catId, anim.name);
    if (scene.anims.exists(ak)) continue;
    scene.anims.create({
      key: ak,
      frames: anim.frames.map((_, i) => ({ key, frame: `${anim.name}_${i}` })),
      frameRate: anim.fps,
      repeat: anim.loop ? -1 : 0,
    });
  }
}

/** A small pixel-aligned blob shadow shared by all cats. */
export function ensureShadowTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SHADOW_KEY)) return;
  const g = scene.add.graphics();
  g.fillStyle(PAL.outline, 1);
  g.fillRect(3, 0, 18, 1);
  g.fillRect(1, 1, 22, 1);
  g.fillRect(3, 2, 18, 1);
  g.generateTexture(SHADOW_KEY, 24, 3);
  g.destroy();
}
