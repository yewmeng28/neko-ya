import Phaser from 'phaser';
import './styles/main.css';
import { createGameConfig } from './game/config';
import { audio } from './game/audio/audio';
import { persistence } from './game/save';

// Audio must be unlocked by a real user gesture on iOS; this hooks the first touch.
audio.installUnlockListeners();

async function start(): Promise<void> {
  // Load the save before the game starts, so every scene sees the restored state. This never throws
  // and never waits more than a few seconds: a bad save or broken storage just means a fresh start.
  await persistence.init();
  persistence.start();
  new Phaser.Game(createGameConfig('game'));
}

void start();
