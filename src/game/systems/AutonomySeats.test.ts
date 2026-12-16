import { describe, expect, it } from 'vitest';
import { Autonomy, type AutonomyContext, type AutoOutput } from './Autonomy';
import { BARISTA_POST, MOCHI_START, OBSTACLES, SLOTS, WALK_BOUNDS, type Seat } from '../data/cafeLayout';
import { CATS, NEUTRAL_TRAITS, type CatTraits } from '../data/cats';
import { Room } from './Room';
import { TUNING } from '../tuning';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const layout = { bounds: WALK_BOUNDS, obstacles: OBSTACLES };
const STEP = 50;

/** A room with a window perch and an igloo as well as the usual tables and cushions. */
const roomWith = (placed: Record<string, string>): Seat[] =>
  new Room({ owned: { 'tuna-bar': 2, cushion: 2, igloo: 1, 'window-perch': 2, 'raised-shelf': 1, aquarium: 1 }, placed }).seats();

const cushionSeats = roomWith({ S1: 'cushion' });
const ctxWith = (seats: Seat[], extra: Partial<AutonomyContext> = {}): AutonomyContext => ({ hunger: 0.3, food: null, water: null, seats, ...extra });

function run(a: Autonomy, ms: number, ctx: AutonomyContext | (() => AutonomyContext), from = 0): AutoOutput[] {
  const outs: AutoOutput[] = [];
  for (let t = from; t <= from + ms; t += STEP) outs.push(a.update(t, false, typeof ctx === 'function' ? ctx() : ctx));
  return outs;
}

const sociable: CatTraits = { ...NEUTRAL_TRAITS, activity: 0.2, sleepiness: 1, seatLikes: ['soft'] };
const make = (seed: number, traits: CatTraits = sociable) => new Autonomy(TUNING.autonomy, traits, layout, MOCHI_START, mulberry32(seed), undefined, 0);

describe('a resident sitting on furniture', () => {
  it('walks to a free seat, sits on it, then steps down again, over a long afternoon', () => {
    let perched = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const a = make(seed);
      const outs = run(a, 240000, ctxWith(cushionSeats));
      if (outs.some((o) => o.state === 'perch')) perched++;
    }
    expect(perched).toBeGreaterThan(10);
  });

  it('on the seat he is exactly there, facing as the seat does, drawn at the seat\'s depth, and the seat is his', () => {
    const seat = cushionSeats[0];
    let found: AutoOutput | undefined;
    for (let seed = 1; seed <= 30 && !found; seed++) {
      found = run(make(seed), 120000, ctxWith(cushionSeats)).find((o) => o.state === 'perch');
    }
    expect(found).toBeDefined();
    expect(found!.x).toBeCloseTo(seat.x, 0);
    expect(found!.y).toBeCloseTo(seat.y, 0);
    expect(found!.facing).toBe(seat.facing);
    expect(found!.depth).toBe(seat.depth);
    expect(found!.seatId).toBe(seat.id);
  });

  it('claims the seat as he sets off, so nobody else takes it, and lets it go when he is down', () => {
    const a = make(3);
    const outs = run(a, 400000, ctxWith(cushionSeats));
    const first = outs.findIndex((o) => o.seatId);
    expect(first).toBeGreaterThan(-1);
    // claimed all the way from setting off, through sitting, until stepping down
    let i = first;
    while (outs[i]?.seatId) i++;
    expect(outs.slice(first, i).some((o) => o.state === 'perch')).toBe(true);
    expect(outs[i]?.seatId ?? null).toBeNull();
    expect(outs[i]?.state).not.toBe('perch');
  });

  it('never takes a seat that is not offered (somebody else has it)', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const outs = run(make(seed), 120000, ctxWith([]));
      expect(outs.some((o) => o.state === 'perch' || o.seatId)).toBe(false);
    }
  });

  it('stays a limited time, then steps down onto clear floor and carries on', () => {
    const a = make(5);
    const outs = run(a, 600000, ctxWith(cushionSeats));
    const start = outs.findIndex((o) => o.state === 'perch');
    expect(start).toBeGreaterThan(-1);
    let end = start;
    while (outs[end]?.state === 'perch') end++;
    const ms = (end - start) * STEP;
    expect(ms).toBeGreaterThanOrEqual(TUNING.autonomy.perchMinMs - STEP);
    expect(ms).toBeLessThanOrEqual(TUNING.autonomy.perchMaxMs + STEP);
    // after stepping down he is walking to the approach, not stuck on the seat
    expect(outs[end].state).toBe('walk');
  });

  it('sleeps on the seat when tired, and recovers energy there', () => {
    let slept = false;
    for (let seed = 1; seed <= 40 && !slept; seed++) {
      const a = make(seed, { ...sociable, sleepiness: 2 });
      a.energy = 0.2;
      const outs = run(a, 120000, ctxWith(cushionSeats, { rest: true }));
      const i = outs.findIndex((o, k) => o.state === 'perch' && o.anim === 'sleep' && outs[k + 10]?.state === 'perch' && outs[k + 10].anim === 'sleep');
      if (i >= 0) {
        slept = true;
        expect(outs[i + 10].energy).toBeGreaterThan(outs[i].energy); // asleep on the seat, he is resting
      }
    }
    expect(slept).toBe(true);
  });

  it('is picked up cleanly: touched on a seat he hops down onto the clear floor, not stuck inside it', () => {
    const table = roomWith({ L1: 'tuna-bar' });
    let checked = false;
    for (let seed = 1; seed <= 40 && !checked; seed++) {
      const a = make(seed, { ...sociable, seatLikes: ['table'] });
      let t = 0;
      let out = a.update(t, false, ctxWith(table));
      while (out.state !== 'perch' && t < 300000) out = a.update((t += STEP), false, ctxWith(table));
      if (out.state !== 'perch') continue;
      const seat = table.find((s) => s.id === out.seatId)!;
      out = a.update((t += STEP), true, ctxWith(table)); // touched
      expect(out.state).toBe('sit');
      expect(out.seatId).toBeNull();
      expect(out.x).toBeCloseTo(seat.approach.x, 0);
      expect(out.y).toBeCloseTo(seat.approach.y, 0);
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it('is remembered beside his seat (on the floor), never inside the furniture, so a saved position is always valid', () => {
    const table = roomWith({ L1: 'tuna-bar' });
    for (let seed = 1; seed <= 40; seed++) {
      const a = make(seed, { ...sociable, seatLikes: ['table'] });
      let t = 0;
      for (let i = 0; i < 6000; i++) {
        const out = a.update((t += STEP), false, ctxWith(table));
        const p = a.restPosition();
        if (out.state === 'perch') {
          const seat = table.find((s) => s.id === out.seatId)!;
          expect(p).toEqual({ x: seat.approach.x, y: seat.approach.y });
        }
      }
    }
  });

  it('is called to work: he steps down first, then goes to his post', () => {
    let checked = false;
    for (let seed = 1; seed <= 40 && !checked; seed++) {
      const a = make(seed);
      let t = 0;
      let out = a.update(t, false, ctxWith(cushionSeats));
      while (out.state !== 'perch' && t < 300000) out = a.update((t += STEP), false, ctxWith(cushionSeats));
      if (out.state !== 'perch') continue;
      const withPost = ctxWith(cushionSeats, { post: BARISTA_POST });
      for (let i = 0; i < 4000; i++) out = a.update((t += STEP), false, withPost);
      expect(out.state).toBe('work');
      expect(out.x).toBeCloseTo(BARISTA_POST.x, 0);
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it('ignores a seat he cannot walk straight to', () => {
    const a = new Autonomy(TUNING.autonomy, sociable, layout, { x: 78, y: 500 }, mulberry32(1), undefined, 0);
    // a seat on the far side of the left table, with its approach behind it
    const behind: Seat = { id: 'X:0', room: 'main', x: 78, y: 395, facing: 1, depth: 395, approach: { x: 78, y: 400 }, tags: ['soft'] };
    const outs = run(a, 200000, ctxWith([behind]));
    expect(outs.some((o) => o.seatId)).toBe(false);
  });
});

describe('residents have tastes in seats', () => {
  const mochi = CATS.find((c) => c.id === 'mochi')!.traits;
  const yuki = CATS.find((c) => c.id === 'yuki')!.traits;
  const kuro = CATS.find((c) => c.id === 'kuro')!.traits;
  const all = roomWith({ L1: 'raised-shelf', L2: 'tuna-bar', S1: 'cushion', S2: 'igloo', W1: 'window-perch', W2: 'window-perch' });

  /** Which kinds of seat a cat ends up on, over many afternoons. */
  const choices = (traits: CatTraits) => {
    const tally: Record<string, number> = {};
    for (let seed = 1; seed <= 60; seed++) {
      const a = make(seed, { ...traits, activity: 0.3 });
      const claimed = new Set<string>();
      for (const o of run(a, 240000, ctxWith(all))) if (o.seatId) claimed.add(o.seatId);
      for (const id of claimed) tally[id.split(':')[0]] = (tally[id.split(':')[0]] ?? 0) + 1;
    }
    return tally;
  };

  it('Yuki likes the sunny window perches and the quiet places best', () => {
    const t = choices(yuki);
    const windows = (t.W1 ?? 0) + (t.W2 ?? 0);
    const tables = (t.L1 ?? 0) + (t.L2 ?? 0);
    expect(windows).toBeGreaterThan(tables);
  });
  it('Kuro likes the high places: the shelf and the perches', () => {
    const t = choices(kuro);
    const high = (t.L1 ?? 0) + (t.W1 ?? 0) + (t.W2 ?? 0);
    const low = (t.S1 ?? 0) + (t.L2 ?? 0);
    expect(high).toBeGreaterThan(low);
  });
  it('Mochi likes soft cushions and tables', () => {
    const t = choices(mochi);
    expect((t.S1 ?? 0) + (t.L2 ?? 0)).toBeGreaterThan((t.W1 ?? 0) + (t.W2 ?? 0));
  });
  it('every slot of the café has a seat some resident likes (so furniture is never wasted on them)', () => {
    const liked = new Set(CATS.flatMap((c) => c.traits.seatLikes));
    for (const tag of ['soft', 'sunny', 'high', 'quiet', 'enclosed', 'table', 'premium'] as const) expect(liked.has(tag), tag).toBe(true);
    expect(SLOTS.length).toBeGreaterThan(0);
  });
});
