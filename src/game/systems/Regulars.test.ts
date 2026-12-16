import { afterEach, describe, expect, it } from 'vitest';
import { CATS, FOUNDING_CATS, catDef, isAdopted, registerCat, resetAdoptedCats, traitsFor } from '../data/cats';
import { CAT_NAMES } from '../data/names';
import { VISITOR_KINDS, visitorKind } from '../data/visitors';
import { MENU } from '../data/menu';
import { TUNING } from '../tuning';
import { ADOPTED_START, Regulars, defFromAdopted, residentCap, trustHearts } from './Regulars';
import { buildCatColours } from './regularsTestUtil';

const cfg = TUNING.adoption;
const seq = (...v: number[]) => {
  let i = 0;
  return () => v[i++ % v.length];
};
const kitten = visitorKind('kitten');

afterEach(() => resetAdoptedCats());

describe('data', () => {
  it('every kind says what an adopted one is like, with a sensible personality', () => {
    for (const k of VISITOR_KINDS) {
      expect(k.persona.blurb.length, k.id).toBeGreaterThan(10);
      expect(k.persona.toy).not.toBe('');
      expect(k.persona.traits.seatLikes?.length, `${k.id} likes some seats`).toBeGreaterThan(0);
    }
  });
  it('there are enough names for every regular the café can remember, plus the residents', () => {
    expect(new Set(CAT_NAMES).size).toBe(CAT_NAMES.length);
    expect(CAT_NAMES.length).toBeGreaterThanOrEqual(cfg.maxRegulars + 6);
    for (const c of CATS) expect(CAT_NAMES).not.toContain(c.name);
  });
  it('adopting needs real fondness, and the café has room by level 2 for another cat', () => {
    expect(cfg.adoptHearts).toBeGreaterThan(cfg.startHearts - 1);
    expect(cfg.adoptHearts).toBeLessThanOrEqual(5);
    expect(residentCap(1)).toBe(FOUNDING_CATS); // level 1: the three founding cats fill the café
    expect(residentCap(2)).toBe(FOUNDING_CATS + 1);
    expect(residentCap(99)).toBeGreaterThan(residentCap(2));
  });
});

describe('remembering visitors', () => {
  it('only a delighted visitor is remembered, and only while there is room', () => {
    const b = new Regulars();
    expect(b.rememberable(cfg.rememberMood - 0.01)).toBe(false);
    expect(b.rememberable(cfg.rememberMood)).toBe(true);
    for (let i = 0; i < cfg.maxRegulars; i++) b.remember(kitten, 'grey', 0.9, seq(0.1 + i * 0.01));
    expect(b.rememberable(1)).toBe(false);
  });
  it('a remembered cat gets a unique name, their kind, their coat, a favourite dish that kind orders, and a first visit', () => {
    const b = new Regulars();
    const names = new Set<string>();
    for (let i = 0; i < cfg.maxRegulars; i++) {
      const r = b.remember(kitten, 'cream', 0.9, Math.random);
      names.add(r.name);
      expect(r.kindId).toBe('kitten');
      expect(r.coatId).toBe('cream');
      expect(Object.keys(kitten.orders)).toContain(r.favourite);
      expect(MENU.some((m) => m.id === r.favourite)).toBe(true);
      expect(r.visits).toBe(1);
      expect(r.trust).toBeGreaterThan(0);
    }
    expect(names.size).toBe(cfg.maxRegulars);
    expect(new Set(b.state.regulars.map((r) => r.id)).size).toBe(cfg.maxRegulars); // ids are unique too
  });
  it('never reuses a name already given, even if the pool is used up', () => {
    const b = new Regulars(undefined, { ...cfg, maxRegulars: 100 });
    const names = new Set<string>();
    for (let i = 0; i < CAT_NAMES.length + 5; i++) names.add(b.remember(kitten, 'grey', 1, Math.random).name);
    expect(names.size).toBe(CAT_NAMES.length + 5);
  });
});

describe('growing fond', () => {
  const make = () => {
    const b = new Regulars();
    const r = b.remember(kitten, 'grey', 0.8, seq(0.2));
    return { b, r };
  };
  it('each visit adds a little trust and counts the visit', () => {
    const { b, r } = make();
    const before = r.trust;
    b.record(r.id, 0.8, false);
    expect(r.visits).toBe(2);
    expect(r.trust).toBeCloseTo(before + cfg.trustPerVisit + 0.8);
  });
  it('their favourite dish is worth much more, and a happier visit a bit more', () => {
    const { b, r } = make();
    const t0 = r.trust;
    b.record(r.id, 0.8, true);
    const withFav = r.trust - t0;
    const { b: b2, r: r2 } = make();
    const t1 = r2.trust;
    b2.record(r2.id, 0.8, false);
    expect(withFav).toBeGreaterThan(r2.trust - t1);
    const { b: b3, r: r3 } = make();
    const t3 = r3.trust;
    b3.record(r3.id, 1, false);
    expect(r3.trust - t3).toBeGreaterThan(r2.trust - t1);
  });
  it('recording an unknown regular does nothing', () => {
    const b = new Regulars();
    b.record('nobody', 1, true);
    expect(b.state.regulars).toEqual([]);
  });
  it('hearts of trust run 0 to 5', () => {
    expect(trustHearts(0)).toBe(0);
    expect(trustHearts(cfg.trustPerHeart)).toBe(1);
    expect(trustHearts(1e6)).toBe(5);
  });
  it('a few visits and their favourite are enough to be fond enough to adopt (not dozens)', () => {
    const { b, r } = make();
    let visits = 1;
    while (b.hearts(r) < cfg.adoptHearts && visits < 50) {
      b.record(r.id, 0.85, true);
      visits++;
    }
    expect(visits).toBeLessThanOrEqual(6);
    expect(visits).toBeGreaterThan(2);
  });
});

describe('who returns', () => {
  const book = () => {
    const b = new Regulars();
    b.remember(kitten, 'grey', 1, seq(0.1));
    b.remember(visitorKind('elder'), 'cream', 1, seq(0.5));
    return b;
  };
  it('sometimes a regular returns, sometimes a stranger comes', () => {
    const b = book();
    expect(b.pickReturning(seq(0.99), new Set(), 5)).toBeNull();
    expect(b.pickReturning(seq(0.0, 0.0), new Set(), 5)).not.toBeNull();
  });
  it('never one who is already in the café, nor a kind the level does not allow yet', () => {
    const b = book();
    const [first, second] = b.state.regulars;
    expect(b.pickReturning(seq(0, 0), new Set([first.id]), 5)?.id).toBe(second.id);
    expect(b.pickReturning(seq(0, 0), new Set([first.id, second.id]), 5)).toBeNull();
    // the elder only visits from level 2
    expect(b.pickReturning(seq(0, 0.99), new Set([first.id]), 1)).toBeNull();
  });
  it('a returning regular usually orders their favourite', () => {
    const b = book();
    const r = b.state.regulars[0];
    expect(b.orderFor(r, () => 'other', seq(0))).toBe(r.favourite);
    expect(b.orderFor(r, () => 'other', seq(0.99))).toBe('other');
  });
  it('nobody returns if there are no regulars', () => {
    expect(new Regulars().pickReturning(seq(0), new Set(), 5)).toBeNull();
  });
});

describe('adoption', () => {
  const fond = () => {
    const b = new Regulars();
    const r = b.remember(kitten, 'grey', 1, seq(0.3));
    r.trust = cfg.adoptHearts * cfg.trustPerHeart;
    return { b, r };
  };
  it('needs enough fondness and room in the café', () => {
    const b = new Regulars();
    const r = b.remember(kitten, 'grey', 0.8, seq(0.3));
    expect(b.canAdopt(r.id, 5, 3)).toEqual({ ok: false, reason: 'trust' });
    r.trust = 100;
    expect(b.canAdopt(r.id, 1, FOUNDING_CATS)).toEqual({ ok: false, reason: 'room' });
    expect(b.canAdopt(r.id, 2, FOUNDING_CATS)).toEqual({ ok: true });
    expect(b.canAdopt('nobody', 5, 0)).toEqual({ ok: false, reason: 'unknown' });
  });
  it('an expansion makes room: one more resident than the level alone allows', () => {
    const { b, r } = fond();
    expect(b.canAdopt(r.id, 1, FOUNDING_CATS)).toEqual({ ok: false, reason: 'room' });
    expect(b.canAdopt(r.id, 1, FOUNDING_CATS, 1)).toEqual({ ok: true });
    expect(b.adopt(r.id, 1, FOUNDING_CATS)).toBeNull();
    expect(b.adopt(r.id, 1, FOUNDING_CATS, 1)).not.toBeNull();
  });
  it('turns a regular into an adopted cat, once', () => {
    const { b, r } = fond();
    const a = b.adopt(r.id, 2, FOUNDING_CATS);
    expect(a).toMatchObject({ name: r.name, kindId: 'kitten', coatId: 'grey', favourite: r.favourite });
    expect(a!.id).toBe(`cat-${r.id}`);
    expect(b.get(r.id)).toBeUndefined();
    expect(b.state.adopted).toHaveLength(1);
    expect(b.adopt(r.id, 2, FOUNDING_CATS)).toBeNull();
  });
  it('a refused adoption changes nothing', () => {
    const b = new Regulars();
    const r = b.remember(kitten, 'grey', 0.8, seq(0.3));
    expect(b.adopt(r.id, 5, 3)).toBeNull();
    expect(b.state.regulars).toHaveLength(1);
    expect(b.state.adopted).toEqual([]);
  });
  it('the adopted cat is a full resident: its kind\'s personality, its coat, its favourite dish as its treat', () => {
    const { b, r } = fond();
    const adopted = b.adopt(r.id, 2, FOUNDING_CATS)!;
    const def = defFromAdopted(adopted);
    expect(def.id).toBe(adopted.id);
    expect(def.name).toBe(r.name);
    expect(def.personality).toBe(kitten.persona.blurb);
    expect(def.traits.activity).toBe(kitten.persona.traits.activity);
    expect(def.traits.seatLikes).toEqual(kitten.persona.traits.seatLikes);
    expect(def.traits.rollChancePerSec).toBeGreaterThan(0); // the rest are the usual traits
    expect(def.favourite.toy).toBe(kitten.persona.toy);
    expect(def.start).toEqual(ADOPTED_START);
    expect(buildCatColours(def.fur).b).toBe(def.fur.base);
  });
  it('registering an adopted cat makes it a cat the whole game knows, and it can be told apart from the founders', () => {
    const { b, r } = fond();
    const def = defFromAdopted(b.adopt(r.id, 2, FOUNDING_CATS)!);
    expect(isAdopted(def.id)).toBe(false);
    registerCat(def);
    registerCat(def); // a second time changes nothing
    expect(CATS).toHaveLength(FOUNDING_CATS + 1);
    expect(catDef(def.id)).toBe(def);
    expect(traitsFor(def.id).seatLikes.length).toBeGreaterThan(0);
    expect(isAdopted(def.id)).toBe(true);
    expect(isAdopted('mochi')).toBe(false);
    resetAdoptedCats();
    expect(CATS).toHaveLength(FOUNDING_CATS);
    expect(() => catDef(def.id)).toThrow();
  });
  it('an adopted cat from an unknown kind or coat falls back to something sensible', () => {
    const def = defFromAdopted({ id: 'cat-x', name: 'X', kindId: 'dragon', coatId: 'plaid', favourite: 'gold' });
    expect(def.personality.length).toBeGreaterThan(0);
    expect(def.favourite.treat).toBe('Tuna Tartare');
  });
  it('the snapshot is a copy', () => {
    const { b } = fond();
    const s = b.snapshot();
    s.regulars[0].trust = 0;
    expect(b.state.regulars[0].trust).toBeGreaterThan(0);
  });
});
