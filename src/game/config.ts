import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { CafeScene } from './scenes/CafeScene';
import { PosesScene } from './scenes/PosesScene';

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
    // We use our own Web Audio system (src/game/audio) so Phaser's audio is switched off.
    audio: { noAudio: true },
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
    // PosesScene is a dev tool (/?scene=Poses); excluded from production builds.
    scene: [BootScene, PreloadScene, MainMenuScene, CafeScene, ...(import.meta.env.DEV ? [PosesScene] : [])],
  };
}
