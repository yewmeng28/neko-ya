import { defineAnim } from '../frames';
import idle from './template/idle.txt?raw';
import blink from './template/blink.txt?raw';
import sleep from './template/sleep.txt?raw';
import walk from './template/walk.txt?raw';
import relaxed from './template/relaxed.txt?raw';
import roll from './template/roll.txt?raw';
import belly from './template/belly.txt?raw';
import eat from './template/eat.txt?raw';

/**
 * The animation frames shared by every cat (32x32, side view, faces right). They were drawn as Mochi,
 * and each cat is this same template painted in its own colours (see data/cats.ts and art/atlas.ts), so
 * all cats share one visual language and a new colour of cat costs no new drawing. Cats that need their
 * own silhouette later can get their own frame set; real artist PNG sheets replace a cat's atlas without
 * touching game code.
 *
 * One text file per animation; add a file and a line here to add one for everybody.
 * `roll` plays once and ends on the first `belly` frame, so `roll` -> `belly` is seamless;
 * playing `roll` in reverse returns a cat to `relaxed` (the roll-back).
 *
 * `yawn.txt` and `happy.txt` in the folder are 48px drafts from a different style experiment; they are not loaded.
 */
export const CAT_ANIMS = [
  defineAnim('idle', idle, 2, true),
  defineAnim('blink', blink, 7, false),
  defineAnim('sleep', sleep, 1, true),
  defineAnim('walk', walk, 8, true),
  defineAnim('relaxed', relaxed, 3, true),
  defineAnim('roll', roll, 6, false),
  defineAnim('belly', belly, 6, true),
  defineAnim('eat', eat, 4, true),
];
