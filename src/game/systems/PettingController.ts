import Phaser from 'phaser';
import { PAL } from '../art/palette';
import { FRAME_SIZE } from '../art/frames';
import { BELLY_ZONES, SIT_ZONES, zoneAt, type Zone } from '../data/petZones';
import { traitsFor } from '../data/cats';
import { catStateFor } from '../state/catState';
import { TUNING } from '../tuning';
import type { CatSprite } from '../entities/CatSprite';
import { audio } from '../audio/audio';
import { PettingSystem, type PetState } from './PettingSystem';
import { PetBehaviour, type PetPhase, type PetReaction } from './PetBehaviour';
import { addFriendship, heartsOf, trustOf } from './Friendship';
import { afterPetting } from './Needs';
import { worldToFrame } from './hit';

export const HEART_KEY = 'fx:heart';
const MAX_HEARTS = 3;
/** The cat draw scale the petting speeds in TUNING were tuned at (the café). */
const REFERENCE_SCALE = 2;

export function ensureHeartTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(HEART_KEY)) return;
  const rows = ['.oo.oo.', 'oppoppo', 'opppppo', '.opppo.', '..opo..', '...o...'];
  const g = scene.add.graphics();
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle(ch === 'o' ? PAL.outline : PAL.dustyPink, 1);
      g.fillRect(x, y, 1, 1);
    }),
  );
  g.generateTexture(HEART_KEY, 7, 6);
  g.destroy();
}

const ON_BACK: PetPhase[] = ['rolling', 'belly', 'unrolling'];

/**
 * Glue between Phaser pointer events, the pure PettingSystem (what the finger is doing) and the pure
 * PetBehaviour (how the cat responds), plus the visible and audible reaction:
 *
 *  - the head, chin or back settle Mochi into his happy kneading pose; he kneads faster as he enjoys it;
 *  - once he is comfortable he may roll onto his back (with a happy chirp), where the touch zones
 *    switch to belly-up ones: rubbing the belly gives stronger purring and faster paw wiggles;
 *  - when the rub stops for a while he rolls back, then calms down to idle;
 *  - he purrs throughout, louder as intensity rises, fading out naturally;
 *  - hearts float up while it is going well, and petting earns friendship (see Friendship), which
 *    in turn is the trust that shy cats need;
 *  - personality shows as reactions (backing away, running off to play, grabbing a finger): the
 *    behaviour decides, this announces them through `onReaction` for the screen to act out.
 */
export class PettingController {
  private readonly system = new PettingSystem(TUNING.petting, (x, y) => zoneAt(this.activeZones(), x, y));
  private behaviour: PetBehaviour | null = null;
  private cat: CatSprite | null = null;
  private lastHeartAt = -Infinity;
  private hearts = 0;
  private chirped = false;
  private requested = '';
  private lastUpdateAt: number | null = null;
  /** While held (a treat is being eaten) the cat is not petted and the behaviour is paused. */
  private heldUntil = -Infinity;
  private lastPointerX = 0;
  private last: PetState = { touching: false, zone: null, intensity: 0, gesture: 'none', speed: 0 };

  /** Called when the cat reacts to a touch: act it out (move the cat, show an emote). `fingerX` is where the finger is. */
  onReaction: ((reaction: PetReaction, fingerX: number) => void) | null = null;
  /** Called when petting earns a new whole heart of friendship. */
  onHeartEarned: ((hearts: number) => void) | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    ensureHeartTexture(scene);
  }

  get state(): PetState {
    return this.last;
  }

  get phase(): PetPhase {
    return this.behaviour?.phase ?? 'idle';
  }

  get comfort(): number {
    return this.behaviour?.comfort ?? 0;
  }

  /** The touch zones that apply right now (they change when he rolls onto his back). */
  activeZones(): Zone[] {
    return ON_BACK.includes(this.phase) ? BELLY_ZONES : SIT_ZONES;
  }

  /**
   * Start looking after `cat`: from now on this controller drives his animation and reactions.
   * `comfort` carries over how comfortable he already is (see state/catState.ts).
   */
  attach(cat: CatSprite, comfort = 0): void {
    this.cat = cat;
    this.behaviour = new PetBehaviour(TUNING.comfort, TUNING.petting, traitsFor(cat.catId));
    this.behaviour.comfort = comfort;
    this.system.distanceScale = cat.scaleX / REFERENCE_SCALE;
    this.requested = '';
  }

  /** True while a hold (see `hold`) is in progress. */
  get holding(): boolean {
    return this.scene.time.now < this.heldUntil;
  }

  /** Stop reacting to touches altogether (wand mode: the finger moves a toy, not a hand). `resume` undoes it. */
  suspend(): void {
    this.heldUntil = Infinity;
    this.system.up(this.scene.time.now);
    audio.setPurr(0);
  }

  resume(): void {
    this.heldUntil = -Infinity;
    this.lastUpdateAt = null;
    this.requested = ''; // ask for whatever the behaviour wants again
  }

  /** A good moment to give a treat: he is calm and not being touched. */
  canTreat(): boolean {
    return !this.holding && this.phase === 'idle' && !this.last.touching;
  }

  /**
   * Take over the cat for `ms` to show `anim` (eating a treat): he is not petted, and petting does not
   * react, until it is over. Afterwards the behaviour carries on from idle.
   */
  hold(ms: number, anim: string): void {
    const cat = this.cat;
    if (!cat) return;
    this.heldUntil = this.scene.time.now + ms;
    this.lastUpdateAt = null; // the time spent holding must not count as petting time afterwards
    this.system.up(this.scene.time.now);
    audio.setPurr(0);
    cat.playAnim(anim);
    cat.anims.timeScale = 1;
    this.requested = ''; // when the hold ends, ask for whatever the behaviour wants again
  }

  /** Begin petting `cat` with this finger. */
  begin(cat: CatSprite, pointer: Phaser.Input.Pointer): void {
    if (this.holding) return;
    if (this.cat !== cat || !this.behaviour) this.attach(cat);
    this.chirped = false;
    // The autonomy may have changed his animation (walking, sleeping) since we last asked for one,
    // so re-issue ours on the first update of every touch.
    this.requested = '';
    this.lastPointerX = pointer.worldX;
    const p = this.toFrame(cat, pointer);
    this.system.down(this.scene.time.now, p.x, p.y);
    if (Math.random() < 0.35) audio.meow(); // a little greeting (the audio system throttles repeats)
  }

  /** The cat is no longer being petted at all (deselected): stop the purr right away. */
  cancel(): void {
    this.system.up(this.scene.time.now);
    audio.stopPurr();
  }

  move(pointer: Phaser.Input.Pointer): void {
    if (!this.cat || !pointer.isDown) return;
    this.lastPointerX = pointer.worldX;
    const p = this.toFrame(this.cat, pointer);
    this.system.move(this.scene.time.now, p.x, p.y);
  }

  end(): void {
    this.system.up(this.scene.time.now);
  }

  /** Call once per frame. */
  update(time: number): void {
    const cat = this.cat;
    const behaviour = this.behaviour;
    if (!cat || !behaviour) return;
    if (time < this.heldUntil) return; // busy with a treat

    const st = this.system.update(time);
    this.last = st;
    const state = catStateFor(cat.catId);
    const out = behaviour.update(time, st, trustOf(state.friendship, TUNING.friendship), state.happiness);
    const cfg = TUNING.petting;
    const dt = this.lastUpdateAt === null ? 0 : time - this.lastUpdateAt;
    this.lastUpdateAt = time;

    // Petting he enjoys earns friendship; a new whole heart is an event.
    const enjoying = (out.phase === 'relaxed' || out.phase === 'belly') && st.touching && st.zone !== null && st.zone !== 'paws';
    if (enjoying) {
      const before = heartsOf(state.friendship, TUNING.friendship).hearts;
      state.friendship = addFriendship(state.friendship, st.intensity, dt, TUNING.friendship);
      const after = heartsOf(state.friendship, TUNING.friendship).hearts;
      if (after > before) this.onHeartEarned?.(after);
      state.happiness = afterPetting(state, st.intensity, dt, TUNING.needs).happiness; // petting he enjoys cheers him up
    }

    // A reaction (backing away, running off to play, grabbing a finger) is announced once, with a sound.
    if (out.reaction) {
      if (out.reaction === 'flinch' || out.reaction === 'pull-away') audio.meow();
      else audio.chirp();
      this.onReaction?.(out.reaction, this.lastPointerX);
    }

    // Show the animation the behaviour asks for. Only on change: re-requesting a finished one-shot
    // (the roll) would restart it for a frame.
    const request = `${out.anim}:${out.reverse}`;
    if (request !== this.requested) {
      this.requested = request;
      cat.playAnim(out.anim, out.reverse);
    }
    cat.anims.timeScale = out.timeScale;

    if (out.justStartedRolling) audio.chirp(); // a happy chirp as he flops over

    // Purring: stronger while his belly is being rubbed.
    const bellyRub = out.phase === 'belly' && st.touching && st.zone === 'belly';
    const purr = bellyRub ? Math.min(1, st.intensity * 1.1 + 0.2) : st.intensity;
    const notPurring = out.phase === 'wary' || out.phase === 'playing'; // backing away or off playing: no purr
    audio.setPurr(notPurring ? 0 : out.phase === 'rolling' || out.phase === 'unrolling' ? Math.min(purr, 0.5) : purr);

    if (!this.chirped && st.intensity >= 0.8) {
      this.chirped = true;
      audio.chirp();
    }

    const heartAt = bellyRub ? cfg.heartMinIntensity * 0.7 : cfg.heartMinIntensity;
    if (!notPurring && st.touching && st.intensity >= heartAt && time - this.lastHeartAt >= cfg.heartEveryMs) {
      this.spawnHeart(cat, time, ON_BACK.includes(out.phase) ? 22 : 30);
    }
  }

  /** One line of state for the debug overlay. */
  debugInfo(): string {
    const cat = this.cat;
    if (!cat) return 'friend -';
    const f = catStateFor(cat.catId).friendship;
    const h = heartsOf(f, TUNING.friendship);
    return `friend ${h.hearts}/5 (+${Math.round(h.progress * 100)}%) · trust ${trustOf(f, TUNING.friendship).toFixed(2)}`;
  }

  private toFrame(cat: CatSprite, pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return worldToFrame(pointer.worldX, pointer.worldY, cat.x, cat.y, cat.scaleX, cat.getFacing(), FRAME_SIZE);
  }

  private spawnHeart(cat: CatSprite, time: number, heightPx: number): void {
    if (this.hearts >= MAX_HEARTS) return;
    this.lastHeartAt = time;
    this.hearts++;
    const s = Math.max(1, Math.round(cat.scaleX));
    const hs = Math.min(s, 3); // hearts stay a sensible size on a big cat
    const x = Math.round(cat.x + cat.getFacing() * 6 * s + Phaser.Math.Between(-4, 4) * s);
    const y = Math.round(cat.y - heightPx * s);
    const heart = this.scene.add.image(x, y, HEART_KEY).setScale(hs).setDepth(cat.depth + 10);
    this.scene.tweens.add({
      targets: heart,
      y: y - 14 * hs,
      alpha: 0,
      duration: 1100,
      ease: 'Sine.easeOut',
      onComplete: () => {
        heart.destroy();
        this.hearts--;
      },
    });
  }
}
