import { afterEach, describe, expect, it } from 'vitest';
import { catDef, FOUNDING_CATS, registerCat, resetAdoptedCats } from '../data/cats';
import { TUNING } from '../tuning';
import { visitorKind } from '../data/visitors';
import { Regulars, defFromAdopted } from './Regulars';
import { regularProfile, residentProfile } from './Profile';
import type { CatState } from '../state/catState';

const state = (over: Partial<CatState> = {}): CatState => ({ x: 0, y: 0, facing: 1, energy: 0.5, comfort: 0, friendship: 0, hunger: 0.3, happiness: 0.7, ...over });
const HEART = TUNING.friendship.pointsPerHeart;

afterEach(() => resetAdoptedCats());

describe('a resident\'s profile', () => {
  it('shows name, personality, favourites and the three needs as 0..1 (full means good)', () => {
    const p = residentProfile(catDef('mochi'), state({ hunger: 0.25, happiness: 0.6, energy: 0.4 }));
    expect(p.name).toBe('Mochi');
    expect(p.personality).toBe(catDef('mochi').personality);
    expect(p.treat).toBe('Tuna');
    expect(p.toy).toBe('Feather wand');
    expect(p.fullness).toBeCloseTo(0.75);
    expect(p.happiness).toBe(0.6);
    expect(p.energy).toBe(0.4);
    expect(p.role).toMatch(/Host.*trust/);
  });
  it('hearts and progress follow friendship', () => {
    const p = residentProfile(catDef('mochi'), state({ friendship: HEART * 2.5 }));
    expect(p.hearts).toBe(2);
    expect(p.heartProgress).toBeCloseTo(0.5);
    expect(residentProfile(catDef('mochi'), state({ friendship: 1e6 })).hearts).toBe(5);
  });
  it('values are kept within range even if the state is odd', () => {
    const p = residentProfile(catDef('mochi'), state({ hunger: 4, happiness: -1, energy: 9 }));
    expect([p.fullness, p.happiness, p.energy]).toEqual([0, 0, 1]);
  });
  it('Yuki\'s role says what she can do for the player, and what she needs first', () => {
    expect(residentProfile(catDef('yuki'), state({ friendship: 0 })).role).toMatch(/Barista.*trust/);
    expect(residentProfile(catDef('yuki'), state({ friendship: HEART * 2 })).role).toBe('Barista (trial)');
    expect(residentProfile(catDef('yuki'), state({ friendship: HEART * 4 })).role).toBe('Barista (skilled)');
  });
  it('an adopted cat says so', () => {
    const b = new Regulars();
    const r = b.remember(visitorKind('kitten'), 'grey', 1, () => 0.3);
    r.trust = 99;
    const def = defFromAdopted(b.adopt(r.id, 3, FOUNDING_CATS)!);
    registerCat(def);
    expect(residentProfile(def, state()).role).toBe('Adopted resident');
  });
});

describe('a regular\'s profile', () => {
  const make = () => {
    const b = new Regulars();
    const r = b.remember(visitorKind('elder'), 'cream', 0.8, () => 0.3);
    return { b, r };
  };
  it('shows who they are and how fond they are', () => {
    const { b, r } = make();
    r.visits = 4;
    r.trust = 3.2;
    const p = regularProfile(r, b, 2, 3);
    expect(p).toMatchObject({ name: r.name, kindName: 'Elder cat', visits: 4, hearts: 2, coatId: 'cream' });
    expect(p.blurb).toBe(visitorKind('elder').persona.blurb);
    expect(p.favourite.length).toBeGreaterThan(2);
  });
  it('says what is missing: trust (with a hint about their favourite), then room (with the level that makes it), then offers the invitation', () => {
    const { b, r } = make();
    r.trust = 0;
    let p = regularProfile(r, b, 2, 3);
    expect(p.offer.state).toBe('trust');
    expect(p.offer.hint).toContain(p.favourite);
    expect(p.offer.hint).toMatch(/\d more hearts? of trust/);

    r.trust = 100;
    p = regularProfile(r, b, 1, FOUNDING_CATS);
    expect(p.offer.state).toBe('room');
    expect(p.offer.hint).toContain('level 2');

    p = regularProfile(r, b, 2, FOUNDING_CATS);
    expect(p.offer.state).toBe('ready');
  });
  it('the room hint points at expanding the café as well, and counts the room an expansion gave', () => {
    const { b, r } = make();
    r.trust = 100;
    const p = regularProfile(r, b, 1, FOUNDING_CATS);
    expect(p.offer.state).toBe('room');
    expect(p.offer.hint).toMatch(/expand the café/);
    expect(regularProfile(r, b, 1, FOUNDING_CATS, 1).offer.state).toBe('ready');
  });
  it('the room hint names a level that really does make room', () => {
    const { b, r } = make();
    r.trust = 100;
    const p = regularProfile(r, b, 2, FOUNDING_CATS + 1);
    expect(p.offer.state).toBe('room');
    const level = Number(/level (\d+)/.exec(p.offer.hint)![1]);
    expect(b.canAdopt(r.id, level, FOUNDING_CATS + 1)).toEqual({ ok: true });
  });
});
