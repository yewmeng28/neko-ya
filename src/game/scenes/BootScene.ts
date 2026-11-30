import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    // Block the iOS long-press / context menu and pinch gestures on the canvas.
    this.game.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.scene.start('Preload');
  }
}
