import { describe, expect, it } from 'vitest';
import { engagement, pounceReward, ToyPlay, WAND_NAME, type ToyCat, type ToyInput, type ToyOutput } from './ToyPlay';
import { TUNING } from '../tuning';

const cfg = TUNING.play;
const STEP = 16;

const cat = (over: Partial<ToyCat> = {}): ToyCat => ({ x: 180, energy: 0.8, activity: 1.3, shyness: 0, trust: 1, ...over });
const toy = (x: number, speed: number, height = 150): ToyInput => ({ x, speed, height });

/** Run `ms` with the toy and cat held fixed; returns every output. */
function run(p: ToyPlay, ms: number, t: ToyInput | null, c: ToyCat = cat()): ToyOutput[] {
  const outs: ToyOutput[] = [];
  for (let e = 0; e <= ms; e += STEP) outs.push(p.update(STEP, t, c));
  return outs;
}
const last = <T>(a: T[]) => a[a.length - 1];

/** Run with the cat actually moving along its own velocity, chasing a toy, for `ms`. */
function chase(p: ToyPlay, ms: number, t: ToyInput, start: ToyCat) {
  const c = { ...start };
  const outs: ToyOutput[] = [];
  for (let e = 0; e <= ms; e += STEP) {
    const o = p.update(STEP, t, c);
    c.x += (o.vx * STEP) / 1000;
    c.energy -= o.energyCost;
    outs.push(o);
  }
  return { outs, cat: c };
}

describe('engagement', () => {
  it('playful cats are keener than calm ones', () => {
    expect(engagement({ activity: 1.6, shyness: 0, trust: 1 })).toBeGreaterThan(engagement({ activity: 1.3, shyness: 0, trust: 1 }));
    expect(engagement({ activity: 1.3, shyness: 0, trust: 1 })).toBeGreaterThan(engagement({ activity: 0.55, shyness: 0, trust: 1 }));
  });

  it('a shy cat is held back until she trusts you, then is no different from any other', () => {
    const shy = { activity: 1, shyness: 0.7, trust: 0 };
    expect(engagement(shy)).toBeLessThan(engagement({ ...shy, trust: 1 }) * 0.6);
    expect(engagement({ ...shy, trust: 1 })).toBe(engagement({ ...shy, shyness: 0 }));
  });

  it('stays in a sensible range', () => {
    for (const a of [0, 0.5, 1, 2, 9]) {
      const e = engagement({ activity: a, shyness: 0.5, trust: 0.3 });
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(1.5);
    }
  });
});

describe('ToyPlay', () => {
  it('does nothing without a feather', () => {
    const o = last(run(new ToyPlay(cfg, () => 0.99), 1000, null));
    expect(o).toMatchObject({ phase: 'idle', vx: 0, pounce: false });
  });

  it('a still feather gets a stare, not a chase', () => {
    const outs = run(new ToyPlay(cfg, () => 0.99), 3000, toy(260, 0));
    expect(last(outs).phase).toBe('watch');
    expect(outs.every((o) => o.vx === 0)).toBe(true);
    expect(last(outs).facing).toBe(1); // but he looks at it
    expect(last(run(new ToyPlay(cfg, () => 0.99), 500, toy(100, 0))).facing).toBe(-1);
  });

  it('a moving feather builds excitement, and then he chases it, towards it', () => {
    const p = new ToyPlay(cfg, () => 0.99);
    const outs = run(p, 2000, toy(260, 120));
    expect(last(outs).excitement).toBeGreaterThan(cfg.chaseAt);
    const chasing = outs.filter((o) => o.phase === 'chase');
    expect(chasing.length).toBeGreaterThan(0);
    expect(chasing.every((o) => o.vx > 0)).toBe(true); // the feather is to his right
    expect(run(new ToyPlay(cfg, () => 0.99), 2000, toy(100, 120)).some((o) => o.vx < 0)).toBe(true); // and to his left
  });

  it('reaches the feather and then just watches it, rather than running past', () => {
    const { outs, cat: c } = chase(new ToyPlay(cfg, () => 0.99), 12_000, toy(250, 120), cat({ x: 120 }));
    expect(Math.abs(c.x - 250)).toBeLessThanOrEqual(cfg.stopDist + 4);
    expect(last(outs).phase).toBe('watch');
    expect(Math.abs(last(outs).vx)).toBe(0);
  });

  it('runs faster the more excited he is, within the chase speed range', () => {
    const outs = chase(new ToyPlay(cfg, () => 0.99), 4000, toy(1000, 150), cat({ x: 0 })).outs.filter((o) => o.phase === 'chase');
    expect(outs[0].vx).toBeGreaterThanOrEqual(cfg.chaseMin * 0.6 - 1e-9);
    expect(last(outs).vx).toBeGreaterThan(outs[0].vx);
    expect(Math.max(...outs.map((o) => o.vx))).toBeLessThanOrEqual(cfg.chaseMax);
  });

  it('loses interest when the feather stops moving, and when it goes away', () => {
    const p = new ToyPlay(cfg, () => 0.99);
    run(p, 2000, toy(260, 120));
    expect(p.excitement).toBeGreaterThan(cfg.chaseAt);
    run(p, 6000, toy(260, 0));
    expect(p.excitement).toBeLessThan(cfg.chaseAt);
    const q = new ToyPlay(cfg, () => 0.99);
    run(q, 2000, toy(260, 120));
    run(q, 1500, null);
    expect(q.excitement).toBe(0);
  });

  it('a playful cat gets worked up sooner than a calm one', () => {
    const msToChase = (activity: number) => run(new ToyPlay(cfg, () => 0.99), 8000, toy(260, 120), cat({ activity })).findIndex((o) => o.phase === 'chase') * STEP;
    expect(msToChase(1.6)).toBeGreaterThan(0);
    expect(msToChase(1.6)).toBeLessThan(msToChase(0.55));
  });

  it('a shy cat who does not trust you barely plays; the same cat who does, plays', () => {
    const chases = (trust: number) => run(new ToyPlay(cfg, () => 0.99), 4000, toy(260, 120), cat({ activity: 0.55, shyness: 0.7, trust })).some((o) => o.phase === 'chase');
    expect(chases(1)).toBe(true);
    const slowest = (trust: number) => run(new ToyPlay(cfg, () => 0.99), 30_000, toy(260, 120), cat({ activity: 0.55, shyness: 0.7, trust })).findIndex((o) => o.phase === 'chase');
    expect(slowest(0)).toBeGreaterThan(slowest(1));
  });

  describe('pouncing', () => {
    const near = toy(215, 140); // flicking, close by

    it('pounces on a feather flicked nearby, with a hop proportional to how high it is', () => {
      const p = new ToyPlay(cfg, () => 0);
      const outs = run(p, 3000, near);
      const pounces = outs.filter((o) => o.pounce);
      expect(pounces.length).toBeGreaterThan(0);
      expect(pounces[0].hop).toBeGreaterThanOrEqual(24);
      expect(pounces[0].energyCost).toBeGreaterThan(0);
      const high = run(new ToyPlay(cfg, () => 0), 3000, toy(215, 140, 240)).find((o) => o.pounce)!.hop;
      const low = run(new ToyPlay(cfg, () => 0), 3000, toy(215, 140, 90)).find((o) => o.pounce)!.hop;
      expect(high).toBeGreaterThan(low);
      expect(high).toBeLessThanOrEqual(72);
    });

    it('reports one pounce at a time, and not again until the cooldown is up', () => {
      const outs = run(new ToyPlay(cfg, () => 0), cfg.pounceCooldownMs * 3 + 1000, near);
      const gaps: number[] = [];
      let last = -1;
      outs.forEach((o, i) => {
        if (o.pounce) {
          if (last >= 0) gaps.push((i - last) * STEP);
          last = i;
        }
      });
      expect(gaps.length).toBeGreaterThan(0);
      for (const g of gaps) expect(g).toBeGreaterThanOrEqual(cfg.pounceCooldownMs);
    });

    it('is in the pounce phase for about as long as a pounce lasts', () => {
      const outs = run(new ToyPlay(cfg, () => 0), 2000, near);
      const start = outs.findIndex((o) => o.pounce);
      let n = 0;
      while (outs[start + n]?.phase === 'pounce') n++;
      expect(Math.abs(n * STEP - cfg.pounceMs)).toBeLessThan(STEP * 2);
    });

    it('does not pounce on a feather that is far away, or hardly moving', () => {
      expect(run(new ToyPlay(cfg, () => 0), 4000, toy(180 + cfg.pounceRange + 60, 140)).some((o) => o.pounce)).toBe(false);
      expect(run(new ToyPlay(cfg, () => 0), 4000, toy(215, cfg.pounceSpeed - 10)).some((o) => o.pounce)).toBe(false);
    });

    it('and the dice can say no', () => {
      expect(run(new ToyPlay(cfg, () => 0.999999), 5000, near).some((o) => o.pounce)).toBe(false);
    });
  });

  describe('getting tired', () => {
    it('chasing spends energy, a little at a time', () => {
      const { outs } = chase(new ToyPlay(cfg, () => 0.99), 5000, toy(1000, 150), cat({ x: 0 }));
      const spent = outs.reduce((s, o) => s + o.energyCost, 0);
      expect(spent).toBeGreaterThan(0);
      expect(spent).toBeLessThan(0.2);
    });

    it('a worn-out cat stops, says so once, and ignores the feather', () => {
      const p = new ToyPlay(cfg, () => 0);
      const worn = cat({ energy: cfg.tiredBelow - 0.01 });
      const outs = run(p, 2000, toy(215, 140), worn);
      expect(outs.filter((o) => o.tiredNow).length).toBe(1);
      expect(outs.every((o) => o.phase === 'tired' && o.vx === 0 && !o.pounce)).toBe(true);
    });

    it('plays again only once he has recovered some energy (not the instant he is above the limit)', () => {
      const p = new ToyPlay(cfg, () => 0.99);
      run(p, 100, toy(260, 120), cat({ energy: cfg.tiredBelow - 0.01 }));
      expect(last(run(p, 200, toy(260, 120), cat({ energy: cfg.tiredBelow + 0.02 }))).phase).toBe('tired');
      run(p, 3000, toy(260, 120), cat({ energy: cfg.recoverAt + 0.05 }));
      expect(run(p, 3000, toy(260, 120), cat({ energy: cfg.recoverAt + 0.05 })).some((o) => o.phase === 'chase')).toBe(true);
    });

    it('a long game wears a cat out, eventually, without any one frame being dramatic', () => {
      let c = cat({ x: 0, energy: 0.8 });
      const p = new ToyPlay(cfg, () => 0);
      let worn = false;
      for (let t = 0; t < 600_000 && !worn; t += STEP) {
        // the feather keeps flicking about near him
        const o = p.update(STEP, toy(c.x + 40, 140), c);
        c = { ...c, energy: c.energy - o.energyCost };
        worn = o.tiredNow;
      }
      expect(worn).toBe(true);
    });
  });
});

describe('rewards', () => {
  it('a pounce makes him happier and fonder of you', () => {
    const r = pounceReward('Soft mouse', cfg);
    expect(r.happiness).toBe(cfg.pounceHappiness);
    expect(r.friendship).toBe(cfg.pounceFriendship);
  });

  it('is worth more with his favourite toy', () => {
    const fav = pounceReward(WAND_NAME, cfg);
    const other = pounceReward('Bottle cap', cfg);
    expect(fav.happiness).toBeCloseTo(other.happiness * cfg.favouriteMultiplier);
    expect(fav.friendship).toBeGreaterThan(other.friendship);
  });
});

// ---- steadiness: the cat must not twitch about when the feather is waved around ----
describe('steady movement (not erratic)', () => {
  /** Drive a cat with a feather whose x follows `featherX(tMs)`; returns every output and the cat's x. */
  function wave(featherX: (t: number) => number, ms: number, c0: ToyCat = cat({ x: 180 }), speed = 160, seed = 0.99) {
    const p = new ToyPlay(cfg, () => seed);
    const c = { ...c0, minX: 100, maxX: 260 };
    const outs: ToyOutput[] = [];
    const xs: number[] = [];
    let t = 0;
    for (; t <= ms; t += STEP) {
      const o = p.update(STEP, toy(featherX(t), speed), c);
      c.x = Math.min(c.maxX, Math.max(c.minX, c.x + (o.vx * STEP) / 1000));
      c.energy = 0.8; // not tired
      outs.push(o);
      xs.push(c.x);
    }
    return { outs, xs };
  }
  const signChanges = (v: number[]) => v.filter((x, i) => i > 0 && Math.abs(x) > 1 && Math.abs(v[i - 1]) > 1 && Math.sign(x) !== Math.sign(v[i - 1])).length;
  const phaseChanges = (o: ToyOutput[]) => o.filter((x, i) => i > 0 && x.phase !== o[i - 1].phase && ['chase', 'watch'].includes(x.phase) && ['chase', 'watch'].includes(o[i - 1].phase)).length;

  it('does not dart back and forth when the feather is waved quickly from side to side', () => {
    // +-40 px around his spot, three times a second: far too quick to follow, so he should settle, not twitch
    const { outs } = wave((t) => 180 + 40 * Math.sin((t / 1000) * 2 * Math.PI * 3), 8000);
    expect(signChanges(outs.map((o) => o.vx))).toBeLessThanOrEqual(4);
  });

  it('speeds up and slows down gradually: velocity changes by a bounded amount each frame', () => {
    const { outs } = wave((t) => (t < 3000 ? 250 : 110), 8000, cat({ x: 120 }));
    for (let i = 1; i < outs.length; i++) {
      expect(Math.abs(outs[i].vx - outs[i - 1].vx)).toBeLessThanOrEqual(Math.max(cfg.accel, cfg.decel) * (STEP / 1000) + 1e-6);
    }
    expect(outs.some((o) => Math.abs(o.vx) > 30)).toBe(true); // and he does move
  });

  it('starts off from rest gently, not at full speed on the first frame', () => {
    const { outs } = wave(() => 255, 3000, cat({ x: 110 }));
    const first = outs.find((o) => o.vx !== 0)!;
    expect(Math.abs(first.vx)).toBeLessThan(cfg.chaseMin * 0.6);
  });

  it('does not flicker between chasing and watching when the feather hovers near his stopping distance', () => {
    // the feather drifts to and fro across the stop/start distances
    const { outs } = wave((t) => 180 + cfg.stopDist + 12 * Math.sin((t / 1000) * 2 * Math.PI * 2) + 10, 8000, cat({ x: 170 }));
    expect(phaseChanges(outs)).toBeLessThanOrEqual(6);
  });

  it('does not keep flipping which way he faces when the feather is nearly overhead', () => {
    const { outs } = wave((t) => 180 + 14 * Math.sin((t / 1000) * 2 * Math.PI * 2), 8000);
    const flips = outs.filter((o, i) => i > 0 && o.facing !== null && outs[i - 1].facing !== null && o.facing !== outs[i - 1].facing).length;
    expect(flips).toBeLessThanOrEqual(2);
  });

  it('stops at the edge of where he can walk, rather than "chasing" a feather he cannot reach', () => {
    const { outs, xs } = wave(() => 400, 10_000, cat({ x: 150 })); // the feather is off the right-hand side
    expect(Math.max(...xs)).toBeLessThanOrEqual(260);
    expect(last(outs).phase).toBe('watch');
    expect(last(outs).vx).toBe(0);
  });

  it('eases in as he nears the feather, rather than running at it flat out and stopping dead', () => {
    const { outs } = wave(() => 255, 12_000, cat({ x: 110 }));
    const speeds = outs.filter((o) => o.phase === 'chase').map((o) => Math.abs(o.vx));
    const top = Math.max(...speeds);
    const nearEnd = speeds.slice(-5);
    expect(Math.min(...nearEnd)).toBeLessThan(top * 0.6);
  });

  it('a pounce is a hop and a small lunge, not a dash across the room', () => {
    const p = new ToyPlay(cfg, () => 0);
    const c = { ...cat({ x: 180 }), minX: 100, maxX: 260 };
    let maxV = 0;
    for (let t = 0; t < 4000; t += STEP) {
      const o = p.update(STEP, toy(215, 140), c);
      if (o.phase === 'pounce') maxV = Math.max(maxV, Math.abs(o.vx));
      c.x += (o.vx * STEP) / 1000;
      c.energy = 0.8;
    }
    expect(maxV).toBeLessThanOrEqual(cfg.chaseMax * 0.7);
  });

  it('still chases a feather moved steadily across the room, keeping up with it', () => {
    const { xs } = wave((t) => 110 + (t / 1000) * 25, 5000, cat({ x: 110 }), 80);
    expect(xs[xs.length - 1]).toBeGreaterThan(160);
  });
});
