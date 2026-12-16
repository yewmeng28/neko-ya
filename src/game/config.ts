import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { CafeScene } from './scenes/CafeScene';
import { PlayScene } from './scenes/PlayScene';
import { KitchenScene } from './scenes/KitchenScene';
import { PosesScene } from './scenes/PosesScene';

import { LOGICAL_HEIGHT, LOGICAL_WIDTH, view } from './constants';

export { LOGICAL_HEIGHT, LOGICAL_WIDTH };

export function createGameConfig(parent: string): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: LOGICAL_WIDTH,
    height: view.height,
    backgroundColor: '#3b2a20',
    // We use our own Web Audio system (src/game/audio) so Phaser's audio is switched off.
    audio: { noAudio: true },
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.NO_CENTER, // centred by CSS instead (see styles/main.css)
    },
    input: {
      activePointers: 2,
      touch: { capture: true },
    },
    // PosesScene is a dev tool (/?scene=Poses); excluded from production builds.
    scene: [BootScene, PreloadScene, MainMenuScene, CafeScene, PlayScene, KitchenScene, ...(import.meta.env.DEV ? [PosesScene] : [])],
  };
}
