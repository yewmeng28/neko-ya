import Phaser from 'phaser';
import { generatePlaceholderTextures } from '../art/placeholders';
import { buildCatAtlas } from '../art/atlas';
import { MOCHI_ANIMS, MOCHI_FUR } from '../art/cats/mochi';

/**
 * Loads assets. Until real art exists, textures are drawn in code by
 * `generatePlaceholderTextures` under the keys listed in `art/keys.ts`.
 * Replacing a placeholder = loading a real image under the same key here.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  create(): void {
    generatePlaceholderTextures(this);
    buildCatAtlas(this, 'mochi', MOCHI_FUR, MOCHI_ANIMS);
    this.scene.start('MainMenu');
  }
}
