import { beforeEach, describe, expect, it } from 'vitest';
import { APP_ID, exportSaveText, gameSaveAdapter, importSaveText } from './gameSave';
import { catStateFor, getCatState, resetCatStates } from '../game/state/catState';
import { getBowls, resetWorldState } from '../game/state/worldState';
import { SAVE_VERSION } from '../game/save/SaveSchema';
import { economy } from '../game/state/economyState';
import { room } from '../game/state/roomState';
import { wardrobe, resetWardrobe } from '../game/state/wardrobeState';

beforeEach(() => {
  resetCatStates();
  resetWorldState();
});

const adapter = gameSaveAdapter();

describe('Neko-ya as a cloud-saved app', () => {
  it('uses the id it is registered under in the shared Supabase project', () => {
    expect(APP_ID).toBe('neko-ya');
  });

  it('reads the live game state and writes it back', () => {
    Object.assign(catStateFor('mochi'), { friendship: 42, hunger: 0.8, x: 100, y: 500 });
    getBowls().food = 0.4;
    const saved = adapter.read();
    expect(saved.cats.mochi).toMatchObject({ friendship: 42, hunger: 0.8, x: 100, y: 500 });
    expect(saved.world.bowls.food).toBe(0.4);

    resetCatStates();
    resetWorldState();
    adapter.write(saved);
    expect(catStateFor('mochi')).toMatchObject({ friendship: 42, hunger: 0.8, x: 100, y: 500 });
    expect(getBowls().food).toBe(0.4);
  });

  it('counts a fresh install as empty, so a cloud save can simply win on first sign-in', () => {
    expect(adapter.isEmpty(adapter.read())).toBe(true);
    catStateFor('mochi'); // cats exist (the café created them) but no friendship yet
    expect(adapter.isEmpty(adapter.read())).toBe(true);
    catStateFor('mochi').friendship = 3;
    expect(adapter.isEmpty(adapter.read())).toBe(false);
  });

  describe('fingerprint: only real progress counts as a change', () => {
    it('ignores everything that drifts every second', () => {
      catStateFor('mochi').friendship = 10;
      const before = adapter.fingerprint(adapter.read());
      Object.assign(catStateFor('mochi'), { x: 250, y: 400, energy: 0.1, hunger: 0.9, happiness: 0.2, facing: -1 });
      getBowls().food = 0;
      expect(adapter.fingerprint(adapter.read())).toBe(before);
    });

    it('notices new friendship', () => {
      catStateFor('mochi').friendship = 10;
      const before = adapter.fingerprint(adapter.read());
      catStateFor('mochi').friendship = 12;
      expect(adapter.fingerprint(adapter.read())).not.toBe(before);
    });

    it('does not change just because another cat appeared with no friendship', () => {
      catStateFor('mochi').friendship = 10;
      const before = adapter.fingerprint(adapter.read());
      catStateFor('yuki'); // the café creates the other cats a moment later
      catStateFor('kuro');
      expect(adapter.fingerprint(adapter.read())).toBe(before);
    });

    it('does not depend on the order cats were created in', () => {
      catStateFor('kuro').friendship = 1;
      catStateFor('mochi').friendship = 2;
      const a = adapter.fingerprint(adapter.read());
      resetCatStates();
      catStateFor('mochi').friendship = 2;
      catStateFor('kuro').friendship = 1;
      expect(adapter.fingerprint(adapter.read())).toBe(a);
    });
  });

  it('the café\'s own progress counts too: experience and upgrades make a save worth keeping, fish alone does not change the fingerprint', () => {
    expect(adapter.isEmpty(adapter.read())).toBe(true);
    economy.earn(5);
    expect(adapter.isEmpty(adapter.read())).toBe(true); // fish alone are not progress
    const before = adapter.fingerprint(adapter.read());
    economy.earn(5);
    economy.state.stock.tuna = 0;
    expect(adapter.fingerprint(adapter.read())).toBe(before);
    economy.addXp(20);
    expect(adapter.isEmpty(adapter.read())).toBe(false);
    expect(adapter.fingerprint(adapter.read())).not.toBe(before);
    const mid = adapter.fingerprint(adapter.read());
    economy.state.upgrades.push('shelves-1');
    expect(adapter.fingerprint(adapter.read())).not.toBe(mid);
    expect(adapter.summary(adapter.read())).toContain('café level 1');
  });

  it('furniture counts as progress too: the starting room is empty of it, a bought or moved piece is not', () => {
    expect(adapter.isEmpty(adapter.read())).toBe(true); // the starting tables and cushions alone are no progress
    const before = adapter.fingerprint(adapter.read());
    room.state.owned.igloo = 1;
    expect(adapter.isEmpty(adapter.read())).toBe(false);
    const bought = adapter.fingerprint(adapter.read());
    expect(bought).not.toBe(before);
    room.place('S3', 'igloo');
    expect(adapter.fingerprint(adapter.read())).not.toBe(bought); // moving things around changes it too
  });

  it('a hat bought for the staff counts as progress, and changes the fingerprint', () => {
    expect(adapter.isEmpty(adapter.read())).toBe(true);
    const before = adapter.fingerprint(adapter.read());
    economy.earn(50);
    wardrobe.buy('apron', economy);
    expect(adapter.isEmpty(adapter.read())).toBe(false);
    expect(adapter.fingerprint(adapter.read())).not.toBe(before);
    resetWardrobe();
  });

  it('describes each side of a conflict in hearts, in plain words', () => {
    expect(adapter.summary(adapter.read())).toBe('no friendships yet');
    catStateFor('mochi').friendship = 65; // 2 hearts
    catStateFor('yuki').friendship = 30; // 1 heart
    const text = adapter.summary(adapter.read());
    expect(text).toContain('Mochi 2/5');
    expect(text).toContain('Yuki 1/5');
  });

  describe('parse: the same checks and migrations as the device save', () => {
    it('accepts a current save', () => {
      catStateFor('mochi').friendship = 5;
      const raw = JSON.parse(JSON.stringify(adapter.read()));
      expect(adapter.parse(raw)?.cats.mochi.friendship).toBe(5);
    });

    it('upgrades an older cloud save instead of refusing it', () => {
      const v1 = { version: 1, savedAt: 1, cats: { mochi: { x: 180, y: 340, facing: 1, energy: 0.5, friendship: 9 } } };
      const parsed = adapter.parse(v1);
      expect(parsed?.version).toBe(SAVE_VERSION);
      expect(parsed?.cats.mochi).toMatchObject({ friendship: 9, hunger: 0.3, happiness: 0.7 });
    });

    it.each([null, 'x', 42, [], {}, { version: 99, savedAt: 1, cats: {} }, { version: 2, savedAt: 1, cats: { mochi: 5 } }])('refuses %j, so nothing is clobbered', (raw) => {
      expect(adapter.parse(raw)).toBeNull();
    });
  });
});

describe('export and import of a save file', () => {
  it('round-trips through the text of a file', () => {
    Object.assign(catStateFor('kuro'), { friendship: 7, hunger: 0.55 });
    const text = exportSaveText(adapter.read());
    const result = importSaveText(text);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.cats.kuro).toMatchObject({ friendship: 7, hunger: 0.55 });
  });

  it('tells the player what is wrong with a file that is not a save', () => {
    const notJson = importSaveText('this is not json');
    expect(notJson.ok).toBe(false);
    if (!notJson.ok) expect(notJson.errors[0]).toMatch(/not valid JSON/);

    const newer = importSaveText(JSON.stringify({ version: 99, savedAt: 1, cats: {}, world: { bowls: { food: 1, water: 1 } } }));
    expect(newer.ok).toBe(false);
    if (!newer.ok) expect(newer.errors[0]).toMatch(/newer version/);

    const damaged = importSaveText(JSON.stringify({ version: 2, savedAt: 1, cats: { mochi: { x: 'far' } }, world: { bowls: { food: 1, water: 1 } } }));
    expect(damaged.ok).toBe(false);
    if (!damaged.ok) expect(damaged.errors.join(' ')).toMatch(/mochi/);
  });

  it('does not touch the game when a file is rejected', () => {
    getCatState('mochi', { x: 1, y: 2, energy: 0.5 }).friendship = 9;
    importSaveText('garbage');
    expect(catStateFor('mochi').friendship).toBe(9);
  });
});
