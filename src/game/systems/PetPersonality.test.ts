import { describe, expect, it } from 'vitest';
import { PetBehaviour, type PetOutput } from './PetBehaviour';
import type { PetState } from './PettingSystem';
import { CATS, NEUTRAL_TRAITS, type CatTraits } from '../data/cats';
import { TUNING } from '../tuning';

const STEP = 16;
const P = TUNING.personality;

const touch = (zone: PetState['zone'], intensity: number, gesture: PetState['gesture'] = 'stroke'): PetState => ({
  touching: true,
  zone,
  intensity,
  gesture,
  speed: 50,
});
const away: PetState = { touching: false, zone: null, intensity: 0, gesture: 'none', speed: 0 };

/** A cat's behaviour with constant dice (rng) and the given traits. */
const make = (traits: Partial<CatTraits>, rng = 0) =>
  new PetBehaviour(TUNING.comfort, TUNING.petting, { ...NEUTRAL_TRAITS, ...traits }, () => rng);

/** Step `ms` of one input; returns every output (so reactions in the middle are not missed). */
function run(b: PetBehaviour, t0: number, ms: number, pet: PetState, trust = 1): { t: number; outs: PetOutput[] } {
  const outs: PetOutput[] = [];
  let t = t0;
  for (let e = 0; e <= ms; e += STEP) {
    t = t0 + e;
    outs.push(b.update(t, pet, trust));
  }
  return { t, outs };
}
const last = (outs: PetOutput[]) => outs[outs.length - 1];
const reactions = (outs: PetOutput[]) => outs.map((o) => o.reaction).filter(Boolean);

describe('shyness: backing away from a touch', () => {
  it('a shy cat who does not trust you yet backs away from a new touch', () => {
    const b = make({ shyness: 0.8 });
    run(b, 0, 100, away, 0);
    const { outs } = run(b, 116, 100, touch('head', 0.8), 0);
    expect(reactions(outs)).toEqual(['flinch']);
    expect(last(outs).phase).toBe('wary');
  });

  it('a cat who trusts you does not (the same cat, trust 1)', () => {
    const b = make({ shyness: 0.8 });
    run(b, 0, 100, away, 1);
    const { outs } = run(b, 116, 100, touch('head', 0.8), 1);
    expect(reactions(outs)).toEqual([]);
    expect(last(outs).phase).toBe('relaxed');
  });

  it('a bold cat never does', () => {
    const b = make({ shyness: 0 });
    run(b, 0, 100, away, 0);
    expect(reactions(run(b, 116, 500, touch('head', 0.8), 0).outs)).toEqual([]);
  });

  it('trust makes it less likely, gradually: the chance is shyness x (1 - trust)', () => {
    // with the dice at 0.5, a cat with shyness 0.8 flinches at trust 0.2 (chance 0.64) but not at 0.5 (chance 0.4)
    for (const [trust, flinches] of [[0.2, true], [0.5, false]] as const) {
      const b = make({ shyness: 0.8 }, 0.5);
      run(b, 0, 100, away, trust);
      expect(reactions(run(b, 116, 50, touch('head', 0.8), trust).outs).length > 0).toBe(flinches);
    }
  });

  it('walks away, watches, walks back, and then is calm again', () => {
    const b = make({ shyness: 0.8 });
    run(b, 0, 100, away, 0);
    const t0 = 116;
    b.update(t0, touch('head', 0.8), 0); // the flinch
    const at = (ms: number) => b.update(t0 + ms, touch('head', 0.8), 0);
    expect(at(100).anim).toBe('walk'); // backing away
    expect(at(P.waryAwayMs + 200).anim).toBe('idle'); // watching
    expect(at(P.waryMs - 200).anim).toBe('walk'); // coming back
    expect(at(P.waryMs + 50).phase).toBe('idle'); // over
  });

  it('is not receptive while backing away: petting does not build comfort or settle him', () => {
    const b = make({ shyness: 0.8 });
    run(b, 0, 100, away, 0);
    const { outs } = run(b, 116, P.waryMs - 200, touch('head', 1), 0);
    expect(last(outs).phase).toBe('wary');
    expect(last(outs).comfort).toBe(0);
  });

  it('does not flinch again straight away, but will once the cooldown has passed', () => {
    const b = make({ shyness: 0.8 });
    run(b, 0, 100, away, 0);
    const first = run(b, 116, 50, touch('head', 0.8), 0);
    expect(reactions(first.outs)).toEqual(['flinch']);
    // lift, wait for the wary phase to end, touch again soon after: still inside the cooldown
    const gap = run(b, first.t + 16, P.waryMs + 300, away, 0);
    expect(reactions(run(b, gap.t + 16, 50, touch('head', 0.8), 0).outs)).toEqual([]);
    // much later: free to be shy again
    const later = run(b, gap.t + 100, P.flinchCooldownMs, away, 0);
    expect(reactions(run(b, later.t + 16, 50, touch('head', 0.8), 0).outs)).toEqual(['flinch']);
  });

  it('warms up more slowly when he does not trust you, but just as fast once he does', () => {
    const comfortAfter = (trust: number) => {
      const b = make({ shyness: 0.7 }, 0.999); // dice never say "flinch"
      run(b, 0, 50, away, trust);
      return last(run(b, 66, 4000, touch('head', 0.8), trust).outs).comfort;
    };
    expect(comfortAfter(0)).toBeLessThan(comfortAfter(1) * 0.5);
    expect(comfortAfter(1)).toBeGreaterThan(0.3);
  });
});

describe('mood: a happy cat warms up faster', () => {
  it('builds comfort faster when happy than when glum, and exactly as before at the default', () => {
    const comfort = (happiness?: number) => {
      const b = make({}, 0.999);
      let last = 0;
      for (let e = 0; e <= 3000; e += STEP) last = b.update(e, touch('head', 0.7), 1, happiness).comfort;
      return last;
    };
    expect(comfort(1)).toBeGreaterThan(comfort(0) * 1.3);
    expect(comfort(0.5)).toBe(comfort(undefined));
  });
});

describe('trust gates rolling over', () => {
  const traits = { rollChancePerSec: 1, rollComfort: 0.1, rollMinTrust: 0.4 };
  const rolledWithin = (trust: number, ms = 20_000) => {
    const b = make(traits);
    return run(b, 0, ms, touch('head', 1), trust).outs.some((o) => o.justStartedRolling);
  };

  it('will not roll over for someone she does not trust enough, however comfortable', () => {
    expect(rolledWithin(0.2)).toBe(false);
  });

  it('rolls over once she trusts you enough', () => {
    expect(rolledWithin(0.6)).toBe(true);
  });
});

describe('rolling over readily or reluctantly', () => {
  it('a cat with a low comfort threshold flops over unexpectedly, much sooner', () => {
    const timeToRoll = (rollComfort: number) => {
      const b = make({ rollChancePerSec: 1, rollComfort });
      const { outs } = run(b, 0, 20_000, touch('head', 1));
      return outs.findIndex((o) => o.justStartedRolling) * STEP;
    };
    const eager = timeToRoll(0.25);
    const normal = timeToRoll(0.6);
    expect(eager).toBeGreaterThan(0);
    expect(eager).toBeLessThan(normal);
  });
});

describe('affection: loving long strokes', () => {
  it('builds comfort faster from strokes than from scratching, in proportion to affection', () => {
    const comfort = (gesture: PetState['gesture'], affection: number) => {
      const b = make({ affection }, 0.999);
      return last(run(b, 0, 3000, touch('back', 0.6, gesture)).outs).comfort;
    };
    expect(comfort('stroke', 0.5)).toBeGreaterThan(comfort('scratch', 0.5) * 1.3);
    expect(comfort('stroke', 0)).toBeCloseTo(comfort('scratch', 0), 5); // a cat with none: no difference
  });
});

describe('mischief: interrupting to play', () => {
  const settle = (b: PetBehaviour) => run(b, 0, 300, touch('head', 0.8));

  it('a mischievous cat runs off to play while being petted, then comes back', () => {
    const b = make({ mischief: 5, rollChancePerSec: 0 });
    const { t, outs } = settle(b);
    // keep petting: he dashes off
    const petting = run(b, t + 16, 1000, touch('head', 0.8));
    const all = [...outs, ...petting.outs];
    expect(reactions(all)).toEqual(['dash']);
    const playing = all.find((o) => o.phase === 'playing')!;
    expect(playing.anim).toBe('walk');
    // after playing he is back to the relaxed pose
    const after = run(b, petting.t + 16, P.playMs + 200, touch('head', 0.8));
    expect(last(after.outs).phase).toBe('relaxed');
  });

  it('is not receptive while off playing', () => {
    const b = make({ mischief: 5, rollChancePerSec: 0 });
    settle(b);
    const { outs } = run(b, 316, 600, touch('head', 1));
    const playing = outs.filter((o) => o.phase === 'playing');
    expect(playing.length).toBeGreaterThan(0);
    const comforts = playing.map((o) => o.comfort);
    expect(Math.max(...comforts)).toBeLessThanOrEqual(comforts[0] + 1e-9); // no gain while off playing
  });

  it('does not run off again straight away', () => {
    const b = make({ mischief: 5, rollChancePerSec: 0 });
    const all = run(b, 0, P.mischiefCooldownMs - 500, touch('head', 0.8)).outs;
    expect(reactions(all)).toEqual(['dash']); // once, not on every chance
  });

  it('a well-behaved cat never does', () => {
    const b = make({ mischief: 0, rollChancePerSec: 0 });
    expect(reactions(run(b, 0, 30_000, touch('head', 0.8)).outs)).toEqual([]);
  });
});

describe('his paws, when he is on his back', () => {
  /** Get a cat onto his back (with full trust, so nothing shy interferes). */
  function onBack(traits: Partial<CatTraits>): { b: PetBehaviour; t: number } {
    const b = make({ rollChancePerSec: 1, rollComfort: 0.1, ...traits });
    let t = 0;
    while (b.update(t, touch('head', 1), 1).phase !== 'belly' && t < 30_000) t += STEP;
    return { b, t };
  }

  it('a playful cat grabs the finger, and his paws wiggle faster while he holds it', () => {
    const { b, t } = onBack({ grab: 5 });
    const { outs } = run(b, t + 16, 400, touch('paws', 0.5), 1);
    expect(reactions(outs)).toEqual(['grab']);
    const grabbing = outs.filter((o) => o.grabbing);
    expect(grabbing.length).toBeGreaterThan(0);
    expect(grabbing[0].timeScale).toBe(P.grabTimeScale);
    expect(grabbing[0].phase).toBe('belly'); // still on his back
  });

  it('lets go after a moment', () => {
    const { b, t } = onBack({ grab: 5 });
    const held = run(b, t + 16, 200, touch('paws', 0.5), 1);
    const after = run(b, held.t + 16, P.grabMs + 100, touch('belly', 0.8), 1);
    expect(last(after.outs).grabbing).toBe(false);
  });

  it('a cat who does not grab does not', () => {
    const { b, t } = onBack({ grab: 0 });
    expect(reactions(run(b, t + 16, 2000, touch('paws', 0.5), 1).outs)).toEqual([]);
  });

  it('a shy cat who does not trust you pulls his paws away and rolls back', () => {
    const { b, t } = onBack({ shyness: 0.7 });
    const { outs } = run(b, t + 16, 200, touch('paws', 0.5), 0.1);
    expect(reactions(outs)).toEqual(['pull-away']);
    expect(outs.some((o) => o.phase === 'unrolling')).toBe(true);
  });

  it('...but once he trusts you he does not mind', () => {
    const { b, t } = onBack({ shyness: 0.7 });
    expect(reactions(run(b, t + 16, 200, touch('paws', 0.5), 0.95).outs)).toEqual([]);
  });
});

describe('the actual cats', () => {
  const [mochi, yuki, kuro] = CATS.map((c) => c.traits);

  it('Yuki is the shy one: she backs away, needs trust to roll over, and pulls away from belly rubs', () => {
    expect(yuki.shyness).toBeGreaterThan(0.5);
    expect(yuki.rollMinTrust).toBeGreaterThan(0.2);
    expect(yuki.slowBlink).toBe(true);
    expect(mochi.shyness).toBe(0);
    expect(kuro.shyness).toBeLessThan(0.3);
  });

  it('Kuro is the mischievous one: he interrupts to play, grabs fingers and rolls over on a whim', () => {
    expect(kuro.mischief).toBeGreaterThan(mochi.mischief);
    expect(kuro.mischief).toBeGreaterThan(yuki.mischief);
    expect(kuro.grab).toBeGreaterThan(mochi.grab);
    expect(kuro.rollComfort).toBeLessThan(mochi.rollComfort);
  });

  it('Mochi is the affectionate one: he loves long strokes', () => {
    expect(mochi.affection).toBeGreaterThan(yuki.affection);
    expect(mochi.affection).toBeGreaterThan(kuro.affection);
  });

  it('every cat can be befriended: a cat who does not trust you is still reachable with patience', () => {
    // even shy Yuki, at no trust at all, can be calmed: after she backs away once, petting works again
    const b = new PetBehaviour(TUNING.comfort, TUNING.petting, yuki, () => 0);
    run(b, 0, 50, away, 0);
    run(b, 66, TUNING.personality.waryMs + 100, touch('head', 0.8), 0); // she backs away
    const calm = run(b, 66 + TUNING.personality.waryMs + 116, 1500, touch('head', 0.8), 0);
    expect(last(calm.outs).phase).toBe('relaxed'); // and then lets you pet her
  });
});
