import Phaser from 'phaser';
import './styles/main.css';
import { createGameConfig } from './game/config';
import { audio } from './game/audio/audio';
import { persistence } from './game/save';
import { startCloud } from './cloud';
import { initAccount } from './ui/account';
import { layoutView } from './game/constants';

// Audio must be unlocked by a real user gesture on iOS; this hooks the first touch.
audio.restoreSettings();
audio.installUnlockListeners();

async function start(): Promise<void> {
  // Load the save before the game starts, so every scene sees the restored state. This never throws
  // and never waits more than a few seconds: a bad save or broken storage just means a fresh start.
  await persistence.init();
  persistence.start();
  // Online saving (Supabase) switches on when this build has the settings; never blocks or breaks the game.
  initAccount(startCloud());
  // Register the offline service worker in production builds so the installed PWA works offline.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
  measureView();
  const game = new Phaser.Game(createGameConfig('game'));
  keepFitted(game);
}

/**
 * Keep the canvas fitted to the screen. On iOS the visible area changes without a window resize (the Safari toolbars slide, the
 * page is restored from the Home Screen, the phone turns), and during start-up it is still settling, so refit on every signal
 * and a few times just after launch.
 */
function keepFitted(game: Phaser.Game): void {
  const refit = (): void => void game.scale.refresh();
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', () => setTimeout(refit, 150));
  window.addEventListener('pageshow', refit);
  window.visualViewport?.addEventListener('resize', refit);
  for (const ms of [50, 300, 1000, 2500]) setTimeout(refit, ms);
}

/** Size the canvas to the whole screen, and keep the content clear of the notch and home bar (see layoutView). */
function measureView(): void {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const top = parseFloat(cs.paddingTop) || 0;
  const bottom = parseFloat(cs.paddingBottom) || 0;
  probe.remove();
  const stage = document.getElementById('stage');
  layoutView(stage?.clientWidth || window.innerWidth, stage?.clientHeight || window.innerHeight, top, bottom);
}

void start();
