import { describe, expect, it } from 'vitest';
import { BASE_STOCK_CAP, INGREDIENTS } from '../data/ingredients';
import { MENU } from '../data/menu';
import { RECIPES } from '../data/recipes';
import { UPGRADES } from '../data/upgrades';
import { VISITOR_KINDS } from '../data/visitors';
import { TUNING } from '../tuning';
import { Economy, freshEconomy, levelOf, unlocksAt, visitorLimit } from './Economy';

const cfg = TUNING.economy;

describe('data', () => {
  it('every recipe uses only ingredients that exist and are sold', () => {
    const ids = new Set(INGREDIENTS.map((i) => i.id));
    for (const r of RECIPES) {
      expect(r.uses.length).toBeGreaterThan(0);
      for (const id of r.uses) expect(ids.has(id), `${r.item} uses ${id}`).toBe(true);
    }
    expect(RECIPES.length).toBe(MENU.length);
  });
  it('the starting pantry can make something of every menu item, and a restock is worth the price', () => {
    const e = new Economy();
    for (const m of MENU) expect(e.missingFor(m.id), m.id).toBeNull();
    for (const i of INGREDIENTS) {
      expect(i.start).toBeLessThanOrEqual(BASE_STOCK_CAP);
      expect(i.portions).toBeLessThanOrEqual(BASE_STOCK_CAP);
      // A portion costs no more than a dish earns at the very least (one fish).
      expect(i.price / i.portions).toBeLessThanOrEqual(1);
    }
  });
  it('upgrade requirements point at real upgrades, earlier in the list', () => {
    UPGRADES.forEach((u, i) => {
      if (u.requires) expect(UPGRADES.findIndex((x) => x.id === u.requires)).toBeLessThan(i);
    });
  });
  it('levels: thresholds rise, every level has a visitor limit, and the first level is playable', () => {
    for (let i = 1; i < cfg.levelXp.length; i++) expect(cfg.levelXp[i]).toBeGreaterThan(cfg.levelXp[i - 1]);
    expect(cfg.visitorsByLevel.length).toBe(cfg.levelXp.length);
    expect(cfg.visitorsByLevel[0]).toBeGreaterThanOrEqual(1);
    expect(VISITOR_KINDS.some((k) => k.minLevel === 1)).toBe(true);
    expect(Math.max(...cfg.visitorsByLevel)).toBeLessThanOrEqual(TUNING.visitors.maxVisitors);
  });
});

describe('levels', () => {
  it('experience becomes a level, and stops at the top', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(cfg.levelXp[1] - 1)).toBe(1);
    expect(levelOf(cfg.levelXp[1])).toBe(2);
    expect(levelOf(1e9)).toBe(cfg.levelXp.length);
    expect(visitorLimit(99)).toBe(cfg.visitorsByLevel[cfg.visitorsByLevel.length - 1]);
    expect(visitorLimit(0)).toBe(cfg.visitorsByLevel[0]);
  });
  it('addXp reports a level-up once', () => {
    const e = new Economy();
    expect(e.addXp(cfg.levelXp[1] - 1)).toBeNull();
    expect(e.addXp(1)).toBe(2);
    expect(e.addXp(1)).toBeNull();
  });
  it('a happier visitor is worth more experience', () => {
    const e = new Economy();
    expect(e.xpForServing(1)).toBeGreaterThan(e.xpForServing(0.5));
    expect(e.xpForServing(0)).toBe(cfg.xpServe);
  });
  it('progress runs 0..1 within a level', () => {
    const e = new Economy();
    expect(e.levelProgress).toBe(0);
    e.addXp(cfg.levelXp[1] / 2);
    expect(e.levelProgress).toBeCloseTo(0.5);
    e.addXp(1e9);
    expect(e.levelProgress).toBe(1);
  });
  it('each new level brings something, and every visitor kind is unlocked by some level', () => {
    for (let l = 2; l <= cfg.levelXp.length; l++) expect(unlocksAt(l).length, `level ${l}`).toBeGreaterThan(0);
    const top = cfg.levelXp.length;
    for (const k of VISITOR_KINDS) expect(k.minLevel).toBeLessThanOrEqual(top);
  });
});

describe('fish', () => {
  it('earns whole fish and never goes negative', () => {
    const e = new Economy();
    e.earn(3);
    e.earn(-5);
    e.earn(1.9);
    expect(e.fish).toBe(4);
  });
});

describe('pantry', () => {
  it('a dish uses up its ingredients, and cannot be made without them', () => {
    const e = new Economy();
    const before = e.stockOf('tuna');
    expect(e.consume('taiyaki')).toBe(true); // batter + tuna
    expect(e.stockOf('tuna')).toBe(before - 1);
    e.state.stock.tuna = 0;
    expect(e.missingFor('tuna')).toBe('tuna');
    expect(e.consume('tuna')).toBe(false);
    expect(e.stockOf('tuna')).toBe(0);
    expect(e.missingFor('taiyaki')).toBe('tuna');
  });
  it('a failed consume changes nothing, even when only the second ingredient is missing', () => {
    const e = new Economy();
    e.state.stock.tuna = 0;
    const batter = e.stockOf('batter');
    expect(e.consume('taiyaki')).toBe(false);
    expect(e.stockOf('batter')).toBe(batter);
  });
  it('buying costs the price and brings the portions', () => {
    const e = new Economy();
    e.earn(10);
    e.state.stock.milk = 1;
    expect(e.buy('milk')).toEqual({ ok: true, bought: 4, paid: 2, free: false });
    expect(e.stockOf('milk')).toBe(5);
    expect(e.fish).toBe(8);
  });
  it('the shelves hold only so much', () => {
    const e = new Economy();
    e.earn(100);
    e.state.stock.milk = BASE_STOCK_CAP - 1;
    expect(e.buy('milk')).toMatchObject({ ok: true, bought: 1 });
    expect(e.stockOf('milk')).toBe(BASE_STOCK_CAP);
    expect(e.buy('milk')).toEqual({ ok: false, reason: 'full' });
  });
  it('cannot buy what it cannot afford, unless the pantry is bare: then a portion is on the house', () => {
    const e = new Economy();
    e.state.stock.milk = 2;
    expect(e.buy('milk')).toEqual({ ok: false, reason: 'poor' });
    e.state.stock.milk = 0;
    expect(e.buy('milk')).toEqual({ ok: true, bought: 1, paid: 0, free: true });
    expect(e.fish).toBe(0);
    expect(e.stockOf('milk')).toBe(1);
  });
  it('the café can never be left unable to make anything', () => {
    const e = new Economy();
    for (const i of INGREDIENTS) e.state.stock[i.id] = 0;
    for (const m of MENU) {
      // however broke, a dish can always be made after buying what it needs
      let missing = e.missingFor(m.id);
      for (let guard = 0; missing && guard < 5; guard++) {
        expect(e.buy(missing).ok).toBe(true);
        missing = e.missingFor(m.id);
      }
      expect(e.consume(m.id), m.id).toBe(true);
    }
  });
  it('an unknown ingredient is refused politely', () => {
    expect(new Economy().buy('gold')).toEqual({ ok: false, reason: 'unknown' });
  });
});

describe('upgrades', () => {
  it('cost fish, can be bought once, and need their prerequisite and level', () => {
    const e = new Economy();
    expect(e.canBuyUpgrade('shelves-1')).toEqual({ ok: false, reason: 'poor' });
    e.earn(1000);
    expect(e.canBuyUpgrade('shelves-2')).toEqual({ ok: false, reason: 'requires' });
    expect(e.buyUpgrade('shelves-1')).toEqual({ ok: true });
    expect(e.buyUpgrade('shelves-1')).toEqual({ ok: false, reason: 'owned' });
    expect(e.canBuyUpgrade('shelves-2')).toEqual({ ok: false, reason: 'level' });
    e.addXp(cfg.levelXp[1]);
    expect(e.buyUpgrade('shelves-2')).toEqual({ ok: true });
    expect(e.canBuyUpgrade('nothing')).toEqual({ ok: false, reason: 'unknown' });
  });
  it('shelf upgrades raise the cap', () => {
    const e = new Economy();
    e.earn(1000);
    e.buyUpgrade('shelves-1');
    expect(e.stockCap).toBe(BASE_STOCK_CAP + 4);
  });
  it('training makes a cat quicker, and stacks', () => {
    const e = new Economy();
    e.earn(1000);
    expect(e.trainingFactor('yuki')).toBe(1);
    e.buyUpgrade('train-yuki-1');
    expect(e.trainingFactor('yuki')).toBe(0.75);
    e.addXp(cfg.levelXp[1]);
    e.buyUpgrade('train-yuki-2');
    expect(e.trainingFactor('yuki')).toBeCloseTo(0.6);
    expect(e.trainingFactor('mochi')).toBe(1);
  });
  it('a purchase spends exactly its cost', () => {
    const e = new Economy();
    e.earn(40);
    e.buyUpgrade('shelves-1');
    expect(e.fish).toBe(40 - 25);
  });
});

describe('snapshot', () => {
  it('is a copy: changing it does not change the café', () => {
    const e = new Economy();
    const s = e.snapshot();
    s.stock.tuna = 99;
    s.upgrades.push('x');
    expect(e.stockOf('tuna')).not.toBe(99);
    expect(e.state.upgrades).toEqual([]);
    expect(freshEconomy().fish).toBe(0);
  });
});

describe('expansions', () => {
  it('cost fish, need the café level and the one before, and make room for more cats', () => {
    const e = new Economy();
    e.earn(1000);
    expect(e.canBuyUpgrade('expand-nook')).toEqual({ ok: false, reason: 'level' });
    e.addXp(cfg.levelXp[1]);
    expect(e.extraVisitors).toBe(0);
    expect(e.extraResidents).toBe(0);
    expect(e.expansions.size).toBe(0);
    expect(e.canBuyUpgrade('expand-terrace')).toEqual({ ok: false, reason: 'requires' });
    expect(e.buyUpgrade('expand-nook')).toEqual({ ok: true });
    expect(e.fish).toBe(1000 - 80);
    expect([...e.expansions]).toEqual(['expand-nook']);
    expect(e.extraVisitors).toBe(1);
    expect(e.extraResidents).toBe(1);
    e.addXp(cfg.levelXp[2]);
    expect(e.buyUpgrade('expand-terrace')).toEqual({ ok: true });
    expect(e.extraVisitors).toBe(2);
    expect(e.extraResidents).toBe(2);
  });
  it('they raise the number of guests at once on top of what the level allows', () => {
    expect(visitorLimit(3, cfg, 2)).toBe(visitorLimit(3) + 2);
    expect(visitorLimit(5, cfg, 2)).toBeLessThanOrEqual(TUNING.visitors.maxVisitors);
  });
  it('are not mistaken for pantry upgrades or training', () => {
    const e = new Economy();
    expect(e.stockCap).toBe(8);
    expect(e.trainingFactor('yuki')).toBe(1);
  });
});
