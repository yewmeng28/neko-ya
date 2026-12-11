import Phaser from 'phaser';
import { generatePlaceholderTextures } from '../art/placeholders';
import { generateKitchenTextures } from '../art/kitchenArt';
import { generateCosmeticTextures } from '../art/cosmeticArt';
import { generateUiTextures } from '../art/uiArt';
import { buildCatAtlas } from '../art/atlas';
import { CAT_ANIMS } from '../art/cats/template';
import { CATS } from '../data/cats';
import { COATS, coatCatId } from '../data/visitors';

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
    generateKitchenTextures(this);
    generateCosmeticTextures(this);
    generateUiTextures(this);
    // One atlas per cat: the shared frame template painted in that cat's colours.
    for (const cat of CATS) buildCatAtlas(this, cat.id, cat.fur, CAT_ANIMS);
    // Visiting cats wear one of a handful of coats; each coat is built once and shared.
    for (const coat of COATS) buildCatAtlas(this, coatCatId(coat.id), coat.fur, CAT_ANIMS);
    this.scene.start('MainMenu');
  }
}
