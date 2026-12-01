import Phaser from 'phaser';
import { generatePlaceholderTextures } from '../art/placeholders';
import { buildCatAtlas } from '../art/atlas';
import { CAT_ANIMS } from '../art/cats/template';
import { CATS } from '../data/cats';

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
    // One atlas per cat: the shared frame template painted in that cat's colours.
    for (const cat of CATS) buildCatAtlas(this, cat.id, cat.fur, CAT_ANIMS);
    this.scene.start('MainMenu');
  }
}
