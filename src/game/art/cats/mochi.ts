import { defineAnim } from '../frames';
import type { FurPalette } from '../atlas';
import idle from './mochi/idle.txt?raw';
import blink from './mochi/blink.txt?raw';
import sleep from './mochi/sleep.txt?raw';
import walk from './mochi/walk.txt?raw';
import relaxed from './mochi/relaxed.txt?raw';
import roll from './mochi/roll.txt?raw';
import belly from './mochi/belly.txt?raw';

export const MOCHI_FUR: FurPalette = { base: 0xe39a4a, light: 0xf0b46c, dark: 0xb86a2e }; // orange tabby

/**
 * Mochi's animations (32x32, side view, faces right). One text file per animation; add a
 * file and a line here to add one. Replacing a file with a real artist's PNG sheet later
 * only changes the atlas loader.
 *
 * `roll` plays once and ends on the first `belly` frame, so `roll` -> `belly` is seamless;
 * playing `roll` in reverse returns him to `relaxed` (the roll-back).
 *
 * `yawn.txt` and `happy.txt` in the folder are 48px drafts from a different style
 * experiment; they are not loaded.
 */
export const MOCHI_ANIMS = [
  defineAnim('idle', idle, 2, true),
  defineAnim('blink', blink, 7, false),
  defineAnim('sleep', sleep, 1, true),
  defineAnim('walk', walk, 8, true),
  defineAnim('relaxed', relaxed, 3, true),
  defineAnim('roll', roll, 6, false),
  defineAnim('belly', belly, 6, true),
];
