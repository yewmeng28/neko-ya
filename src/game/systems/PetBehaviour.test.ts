import { describe, expect, it } from 'vitest';
import { PetBehaviour, type PetOutput } from './PetBehaviour';
import type { PetState } from './PettingSystem';
import type { CatTraits } from '../data/cats';
import { TUNING } from '../tuning';

const MOCHI: CatTraits = { rollChancePerSec: 0.6, comfortGain: 1, activity: 1, sleepiness: 1 };
const STEP = 16;

const touch = (zone: PetState['zone'], intensity: number): PetState => ({
  touching: true,
  zone,
  intensity,
  gesture: 'stroke',
  speed: 50,
});
const away: PetState = { touching: false, zone: null, intensity: 0, gesture: 'none', speed: 0 };

/** Step a behaviour through `ms` of the same input. `rng` is constant so tests are deterministic. */
function sim(b: PetBehaviour, t0: number, ms: number, pet: PetState): { t: number; out: PetOutput } {
  let t = t0;
  let out = b.update(t, pet);
  for (let e = STEP; e <= ms; e += STEP) {
    t = t0 + e;
    out = b.update(t, pet);
  }
  return { t, out };
}

const make = (rng: number, traits = MOCHI) => new PetBehaviour(TUNING.comfort, TUNING.petting, traits, () => rng);

describe('PetBehaviour', () => {
  it('settles from idle into the relaxed pose once petting is enjoyable', () => {
    const b = make(0.99);
    expect(sim(b, 0, 100, away).out.phase).toBe('idle');
    expect(sim(b, 100, 100, touch('head', 0.6)).out.phase).toBe('relaxed');
  });

  it('does not settle for the paws, which he does not love', () => {
    const b = make(0.99);
    expect(sim(b, 0, 500, touch('paws', 0.35)).out.phase).toBe('idle');
  });

  it('builds comfort while petted and loses it slowly when left alone', () => {
    const b = make(0.99);
    const a = sim(b, 0, 2000, touch('head', 0.8));
    expect(a.out.comfort).toBeGreaterThan(0.3);
    const c = sim(b, a.t, 2000, away);
    expect(c.out.comfort).toBeLessThan(a.out.comfort);
    expect(c.out.comfort).toBeGreaterThan(0); // fades slowly, not instantly
  });

  it('only rolls over once comfortable enough', () => {
    const b = make(0); // the dice always say yes
    const early = sim(b, 0, 800, touch('head', 0.9));
    expect(early.out.comfort).toBeLessThan(TUNING.comfort.rollComfort);
    expect(early.out.phase).toBe('relaxed');
    const later = sim(b, early.t, 4000, touch('head', 0.9));
    expect(['rolling', 'belly']).toContain(later.out.phase);
  });

  it('does not roll when the dice say no, or for a cat that never rolls', () => {
    expect(sim(make(0.999), 0, 15000, touch('head', 1)).out.phase).toBe('relaxed');
    const yukiLike: CatTraits = { ...MOCHI, rollChancePerSec: 0 };
    expect(sim(make(0, yukiLike), 0, 15000, touch('head', 1)).out.phase).toBe('relaxed');
  });

  it('reports the moment a roll starts, once, then reaches the belly pose', () => {
    const b = make(0);
    let t = 0;
    let started = 0;
    let phase = b.update(t, touch('head', 1)).phase;
    while (phase !== 'belly' && t < 20000) {
      t += STEP;
      const out = b.update(t, touch('head', 1));
      if (out.justStartedRolling) started++;
      phase = out.phase;
    }
    expect(started).toBe(1);
    expect(phase).toBe('belly');
  });

  /** Drive a behaviour until he is on his back; returns the time. */
  function toBelly(b: PetBehaviour): number {
    let t = 0;
    while (b.update(t, touch('head', 1)).phase !== 'belly' && t < 20000) t += STEP;
    return t;
  }

  it('stays on his back while his belly is being rubbed', () => {
    const b = make(0);
    const t = toBelly(b);
    const out = sim(b, t, 8000, touch('belly', 0.8)).out;
    expect(out.phase).toBe('belly');
    expect(out.anim).toBe('belly');
  });

  it('rolls back a while after the rub stops, then plays the roll in reverse', () => {
    const b = make(0);
    const t = toBelly(b);
    const waiting = sim(b, t, TUNING.comfort.bellyLingerMs - 500, away);
    expect(waiting.out.phase).toBe('belly'); // lingers, giving time to find the belly again
    const after = sim(b, waiting.t, 1000, away);
    expect(after.out.phase).toBe('unrolling');
    expect(after.out.anim).toBe('roll');
    expect(after.out.reverse).toBe(true);
    const done = sim(b, after.t, TUNING.comfort.rollMs + 100, away);
    expect(done.out.phase).toBe('relaxed');
  });

  it('eventually rolls back even if the belly is rubbed forever', () => {
    const b = make(0);
    const t = toBelly(b);
    expect(sim(b, t, TUNING.comfort.bellyMaxMs + 500, touch('belly', 1)).out.phase).toBe('unrolling');
  });

  it('does not roll straight over again after rolling back (cooldown)', () => {
    const b = make(0);
    let t = toBelly(b);
    t = sim(b, t, TUNING.comfort.bellyMaxMs + 500, touch('belly', 1)).t;
    t = sim(b, t, TUNING.comfort.rollMs + 100, touch('head', 1)).t; // back to relaxed
    const soon = sim(b, t, 2000, touch('head', 1)).out;
    expect(soon.phase).toBe('relaxed'); // comfortable, but still cooling down
    const later = sim(b, t, TUNING.comfort.rollCooldownMs + 2000, touch('head', 1)).out;
    expect(['rolling', 'belly']).toContain(later.phase);
  });

  it('returns to idle after being calm for a while', () => {
    const b = make(0.99);
    sim(b, 0, 300, touch('head', 0.6));
    expect(sim(b, 300, 3000, away).out.phase).toBe('idle');
  });

  it('kneads and wiggles faster the more he enjoys it', () => {
    const calm = sim(make(0.99), 0, 300, touch('head', 0.3)).out;
    const keen = sim(make(0.99), 0, 300, touch('head', 1)).out;
    expect(keen.timeScale).toBeGreaterThan(calm.timeScale);
  });
});
