import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { CafeScene } from './scenes/CafeScene';

/** Logical canvas size. Everything is authored in these pixels (see docs/ART_BIBLE.md). */
export const LOGICAL_WIDTH = 360;
export const LOGICAL_HEIGHT = 640;

export function createGameConfig(parent: string): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: LOGICAL_WIDTH,
    height: LOGICAL_HEIGHT,
    backgroundColor: '#3b2a20',
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    input: {
      activePointers: 2,
      touch: { capture: true },
    },
    scene: [BootScene, PreloadScene, MainMenuScene, CafeScene],
  };
}
