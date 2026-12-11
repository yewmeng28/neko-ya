import Phaser from 'phaser';
import { PAL } from './palette';
import { FRAME_SIZE, frameProblems, type AnimDef } from './frames';
import { catColours, shadeCatPixel, type FurPalette } from './furPalette';

export type { FurPalette } from './furPalette';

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

  const colours = catColours(fur);

  const all = anims.flatMap((a) => a.frames.map((frame, i) => ({ name: `${a.name}_${i}`, frame })));
  const canvasTex = scene.textures.createCanvas(key, FRAME_SIZE * all.length, FRAME_SIZE);
  if (!canvasTex) throw new Error(`Could not create atlas texture for ${catId}`);
  const ctx = canvasTex.getContext();

  all.forEach(({ name, frame }, index) => {
    const ox = index * FRAME_SIZE;
    frame.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = shadeCatPixel(frame, x, y, fur, colours);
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

/** A soft, rounded oval pixel shadow shared by all cats. */
export function ensureShadowTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SHADOW_KEY)) return;
  const g = scene.add.graphics();
  g.fillStyle(PAL.outline, 1);
  g.fillRect(5, 0, 16, 1);
  g.fillRect(2, 1, 22, 1);
  g.fillRect(1, 2, 24, 1);
  g.fillRect(2, 3, 22, 1);
  g.fillRect(5, 4, 16, 1);
  g.generateTexture(SHADOW_KEY, 26, 5);
  g.destroy();
}
