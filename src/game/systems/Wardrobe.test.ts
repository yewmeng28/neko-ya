import { describe, expect, it } from 'vitest';
import { COSMETICS } from '../data/cosmetics';
import { Economy } from './Economy';
import { Wardrobe, cosmeticsFor, freshWardrobe } from './Wardrobe';

const rich = () => {
  const e = new Economy();
  e.earn(1000);
  return e;
};

describe('cosmetics data', () => {
  it('has unique ids and textures, fair prices, and something to wear at level 1 in each slot', () => {
    expect(new Set(COSMETICS.map((c) => c.id)).size).toBe(COSMETICS.length);
    expect(new Set(COSMETICS.map((c) => c.texture)).size).toBe(COSMETICS.length);
    for (const c of COSMETICS) expect(c.price).toBeGreaterThan(0);
    for (const slot of ['hat', 'neck'] as const) expect(COSMETICS.some((c) => c.slot === slot && c.minLevel === 1), slot).toBe(true);
    expect(cosmeticsFor('hat').length).toBeGreaterThanOrEqual(2);
    expect(cosmeticsFor('neck').length).toBeGreaterThanOrEqual(2);
  });
});

describe('buying', () => {
  it('costs the price in fish and is bought once', () => {
    const w = new Wardrobe();
    const e = new Economy();
    e.earn(30);
    expect(w.buy('apron', e)).toEqual({ ok: true });
    expect(e.fish).toBe(30 - 20);
    expect(w.owns('apron')).toBe(true);
    expect(w.buy('apron', e)).toEqual({ ok: false, reason: 'owned' });
    expect(e.fish).toBe(10);
  });
  it('needs the fish and the café level, and a real piece', () => {
    const w = new Wardrobe();
    expect(w.buy('apron', new Economy())).toEqual({ ok: false, reason: 'poor' });
    expect(w.buy('party-hat', rich())).toEqual({ ok: false, reason: 'level' });
    expect(w.buy('crown', rich())).toEqual({ ok: false, reason: 'unknown' });
    expect(w.state.owned).toEqual([]);
  });
});

describe('wearing', () => {
  const dressed = () => {
    const w = new Wardrobe();
    const e = rich();
    for (const id of ['barista-cap', 'chef-hat', 'apron', 'bandana']) w.buy(id, e);
    return w;
  };
  it('puts a piece on a staff cat, and shows it by slot', () => {
    const w = dressed();
    expect(w.wear('yuki', 'barista-cap')).toEqual({ ok: true });
    expect(w.wear('yuki', 'apron')).toEqual({ ok: true });
    const on = w.wornBy('yuki');
    expect(on.hat?.id).toBe('barista-cap');
    expect(on.neck?.id).toBe('apron');
  });
  it('one hat at a time: a new one replaces the old', () => {
    const w = dressed();
    w.wear('yuki', 'barista-cap');
    w.wear('yuki', 'chef-hat');
    expect(w.wornBy('yuki').hat?.id).toBe('chef-hat');
    expect(w.wearerOf('barista-cap')).toBeNull();
  });
  it('only what is owned, and only staff, can be dressed', () => {
    const w = dressed();
    expect(w.wear('yuki', 'bow-tie')).toEqual({ ok: false, reason: 'not-owned' });
    expect(w.wear('adopted-stray', 'apron')).toEqual({ ok: false, reason: 'not-staff' }); // a resident, but not staff
    expect(w.wear('yuki', 'crown')).toEqual({ ok: false, reason: 'unknown' });
    expect(w.wornBy('adopted-stray')).toEqual({});
  });
  it('a piece is worn by one cat at a time: it moves', async () => {
    const { STAFF } = await import('../data/staff');
    const w = dressed();
    const second = { ...STAFF[0], catId: 'second-barista' };
    STAFF.push(second);
    try {
      w.wear('yuki', 'apron');
      expect(w.wear('second-barista', 'apron')).toEqual({ ok: true });
      expect(w.wornBy('yuki').neck).toBeUndefined();
      expect(w.wornBy('second-barista').neck?.id).toBe('apron');
      expect(w.wearerOf('apron')).toBe('second-barista');
    } finally {
      STAFF.pop();
    }
  });
  it('taking off returns it to the wardrobe', () => {
    const w = dressed();
    w.wear('yuki', 'barista-cap');
    expect(w.takeOff('yuki', 'hat')).toBe(true);
    expect(w.takeOff('yuki', 'hat')).toBe(false);
    expect(w.wornBy('yuki').hat).toBeUndefined();
    expect(w.owns('barista-cap')).toBe(true);
    expect(w.wear('yuki', 'barista-cap')).toEqual({ ok: true });
  });
  it('the version goes up with every change, and not for a refused one', () => {
    const w = dressed();
    const v = w.version;
    w.wear('yuki', 'apron');
    expect(w.version).toBeGreaterThan(v);
    const v2 = w.version;
    w.wear('yuki', 'bow-tie');
    w.takeOff('yuki', 'hat');
    expect(w.version).toBe(v2);
  });
});

describe('loading a saved wardrobe', () => {
  it('keeps what makes sense and drops what does not', () => {
    const w = new Wardrobe();
    w.load({
      owned: ['apron', 'apron', 'chef-hat', 'crown'],
      worn: {
        yuki: { hat: 'chef-hat', neck: 'apron' },
        mochi: { hat: 'chef-hat' }, // not staff
        kuro: { neck: 'apron' }, // not staff
      },
    });
    expect(w.state.owned).toEqual(['apron', 'chef-hat']);
    expect(w.state.worn).toEqual({ yuki: { hat: 'chef-hat', neck: 'apron' } });
  });
  it('drops a piece worn in the wrong slot, not owned, or worn twice', () => {
    const w = new Wardrobe();
    w.load({ owned: ['apron'], worn: { yuki: { hat: 'apron', neck: 'bandana' } } });
    expect(w.state.worn).toEqual({});
  });
  it('a snapshot is a copy', () => {
    const w = new Wardrobe();
    const e = rich();
    w.buy('apron', e);
    w.wear('yuki', 'apron');
    const s = w.snapshot();
    s.owned.push('x');
    s.worn.yuki.neck = 'y';
    expect(w.state.owned).toEqual(['apron']);
    expect(w.state.worn.yuki.neck).toBe('apron');
    expect(freshWardrobe()).toEqual({ owned: [], worn: {} });
  });
});
