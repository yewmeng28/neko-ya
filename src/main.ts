import Phaser from 'phaser';
import './styles/main.css';
import { createGameConfig } from './game/config';
import { audio } from './game/audio/audio';

// Audio must be unlocked by a real user gesture on iOS; this hooks the first touch.
audio.installUnlockListeners();

new Phaser.Game(createGameConfig('game'));
