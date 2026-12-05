import { beforeEach, describe, expect, it } from 'vitest';
import { applySave, Persistence, snapshotSave } from './Persistence';
import { SAVE_VERSION } from './SaveSchema';
import { MemoryStore, type KeyValueStore } from './stores';
import { getCatState, resetCatStates } from '../state/catState';
import { getBowls, resetWorldState } from '../state/worldState';
import { economy } from '../state/economyState';
import { freshEconomy } from '../systems/Economy';
import { defaultRoom } from '../systems/Room';
import { freshRegulars } from '../systems/Regulars';
import { freshWardrobe } from '../systems/Wardrobe';
import { wardrobe, resetWardrobe } from '../state/wardrobeState';
import { regulars, resetRegulars } from '../state/regularsState';
import { CATS, FOUNDING_CATS, catDef } from '../data/cats';
import { visitorKind as visitorKindFor } from '../data/visitors';
import { room, resetRoom } from '../state/roomState';
import { MOCHI_START, OBSTACLES } from '../data/cafeLayout';

const DEFAULTS = () => ({ x: MOCHI_START.x, y: MOCHI_START.y });
const make = (store: KeyValueStore = new MemoryStore(), now = () => 1_000_000) => new Persistence(store, DEFAULTS, now);
const mochi = () => getCatState('mochi', { x: MOCHI_START.x, y: MOCHI_START.y, energy: 0.8 });

beforeEach(() => {
  resetCatStates();
  resetWorldState();
});

describe('snapshot and apply', () => {
  it('round-trips the saved fields and leaves comfort out', () => {
    const s = mochi();
    Object.assign(s, { x: 120.4, y: 400.6, facing: -1, energy: 0.4567, friendship: 2.5, comfort: 0.9, hunger: 0.6789, happiness: 0.3 });
    getBowls().food = 0.456;
    const save = snapshotSave(42);
    expect(save).toEqual({
      version: SAVE_VERSION,
      savedAt: 42,
      cats: { mochi: { x: 120, y: 401, facing: -1, energy: 0.46, friendship: 2.5, hunger: 0.68, happiness: 0.3 } },
      world: { bowls: { food: 0.46, water: 1 }, economy: freshEconomy(), room: defaultRoom(), regulars: freshRegulars(), wardrobe: freshWardrobe() },
    });
    expect(JSON.stringify(save)).not.toContain('comfort');

    resetCatStates();
    resetWorldState();
    applySave(save, DEFAULTS);
    expect(mochi()).toEqual({ x: 120, y: 401, facing: -1, energy: 0.46, friendship: 2.5, comfort: 0, hunger: 0.68, happiness: 0.3 });
    expect(getBowls()).toEqual({ food: 0.46, water: 1 });
  });

  it('puts a cat back on his default spot if the saved one is no longer somewhere he can stand', () => {
    const table = OBSTACLES[0];
    const save = {
      version: SAVE_VERSION,
      savedAt: 1,
      cats: { mochi: { x: table.x + 5, y: table.y + 5, facing: 1 as const, energy: 0.3, friendship: 1, hunger: 0.5, happiness: 0.5 } },
      world: { bowls: { food: 1, water: 1 }, economy: freshEconomy(), room: defaultRoom(), regulars: freshRegulars(), wardrobe: freshWardrobe() },
    };
    applySave(save, DEFAULTS);
    expect(mochi()).toMatchObject({ x: MOCHI_START.x, y: MOCHI_START.y, energy: 0.3, friendship: 1 });
    resetCatStates();
    applySave({ ...save, cats: { mochi: { ...save.cats.mochi, x: -50, y: 9999 } } }, DEFAULTS);
    expect(mochi()).toMatchObject({ x: MOCHI_START.x, y: MOCHI_START.y });
  });
});

describe('the wardrobe is saved', () => {
  it('round-trips what is owned and who wears it', () => {
    mochi();
    economy.earn(100);
    wardrobe.buy('apron', economy);
    wardrobe.buy('chef-hat', economy);
    wardrobe.wear('yuki', 'apron');
    wardrobe.wear('yuki', 'chef-hat');
    const save = snapshotSave(1);
    expect(save.world.wardrobe).toEqual({ owned: ['apron', 'chef-hat'], worn: { yuki: { neck: 'apron', hat: 'chef-hat' } } });

    resetWorldState();
    expect(wardrobe.owns('apron')).toBe(false);
    applySave(JSON.parse(JSON.stringify(save)), DEFAULTS);
    expect(wardrobe.owns('apron')).toBe(true);
    expect(wardrobe.wornBy('yuki').hat?.id).toBe('chef-hat');
    resetWardrobe();
  });
  it('dressing a cat makes the save worth writing again', async () => {
    mochi();
    economy.earn(100);
    wardrobe.buy('apron', economy);
    const store = new MemoryStore();
    const p = make(store);
    await p.init();
    await p.flush();
    const before = JSON.stringify(store.data.get('save'));
    wardrobe.wear('yuki', 'apron');
    await p.flush();
    expect(JSON.stringify(store.data.get('save'))).not.toBe(before);
    resetWardrobe();
  });
});

describe('regulars and adopted cats are saved', () => {
  it('round-trips the visitors the café knows, and an adopted cat becomes a resident again', () => {
    mochi();
    const miso = regulars.remember(visitorKindFor('kitten'), 'grey', 0.9, () => 0.1);
    miso.trust = 7;
    const tofu = regulars.remember(visitorKindFor('elder'), 'cream', 0.9, () => 0.6);
    tofu.trust = 10;
    const adopted = regulars.adopt(tofu.id, 3, FOUNDING_CATS)!;
    const save = snapshotSave(1);
    expect(save.world.regulars.regulars.map((r) => r.name)).toEqual([miso.name]);
    expect(save.world.regulars.adopted.map((a) => a.id)).toEqual([adopted.id]);

    resetWorldState();
    expect(CATS).toHaveLength(FOUNDING_CATS);
    applySave(JSON.parse(JSON.stringify(save)), DEFAULTS);
    expect(regulars.get(miso.id)?.trust).toBe(7);
    expect(CATS).toHaveLength(FOUNDING_CATS + 1);
    expect(catDef(adopted.id).name).toBe(tofu.name);
    resetRegulars();
    expect(CATS).toHaveLength(FOUNDING_CATS);
  });
  it('an adopted cat\'s own state (friendship, position) is restored with the others', async () => {
    mochi();
    const store = new MemoryStore();
    const p = make(store);
    await p.init(); // a fresh start; everything below is a change worth writing
    const r = regulars.remember(visitorKindFor('kitten'), 'grey', 0.9, () => 0.1);
    r.trust = 10;
    const a = regulars.adopt(r.id, 3, FOUNDING_CATS)!;
    getCatState(a.id, { x: 190, y: 450, energy: 0.6 }).friendship = 61;
    await p.flush();

    resetCatStates();
    resetWorldState();
    const p2 = make(store);
    await p2.init();
    expect(catDef(a.id).name).toBe(r.name);
    expect(getCatState(a.id, { x: 0, y: 0, energy: 0 })).toMatchObject({ x: 190, y: 450, friendship: 61 });
    resetRegulars();
  });
});

describe('the furniture is saved', () => {
  it('round-trips what is owned and where it stands, and the cats\' obstacles follow', () => {
    mochi();
    room.state.owned.igloo = 1;
    room.place('S3', 'igloo');
    room.pickUp('S1');
    const save = snapshotSave(1);
    expect(save.world.room).toEqual({ owned: { 'tuna-bar': 2, cushion: 2, igloo: 1 }, placed: { L1: 'tuna-bar', L2: 'tuna-bar', S2: 'cushion', S3: 'igloo' } });

    resetWorldState();
    expect(room.furnitureAt('S3')).toBeNull();
    applySave(JSON.parse(JSON.stringify(save)), DEFAULTS);
    expect(room.furnitureAt('S3')?.id).toBe('igloo');
    expect(room.furnitureAt('S1')).toBeNull();
    resetRoom();
  });
  it('furniture is applied before the cats, so a cat saved on a spot that is now furniture is moved off it', () => {
    resetRoom();
    const save = snapshotSave(1);
    save.world.room = { owned: { igloo: 1 }, placed: { S3: 'igloo' } };
    // the igloo's footprint covers where this cat was saved
    save.cats.mochi = { x: 60, y: 545, facing: 1, energy: 0.5, friendship: 0, hunger: 0.3, happiness: 0.7 };
    applySave(save, DEFAULTS);
    expect(mochi()).toMatchObject({ x: MOCHI_START.x, y: MOCHI_START.y });
    resetRoom();
  });
});

describe('the economy is saved', () => {
  it('round-trips fish, experience, the pantry and upgrades', () => {
    mochi();
    economy.earn(12);
    economy.addXp(75);
    economy.state.stock.tuna = 1;
    economy.state.upgrades.push('shelves-1');
    const save = snapshotSave(1);
    expect(save.world.economy).toMatchObject({ fish: 12, xp: 75, upgrades: ['shelves-1'] });
    expect(save.world.economy.stock.tuna).toBe(1);

    resetWorldState();
    expect(economy.fish).toBe(0);
    applySave(JSON.parse(JSON.stringify(save)), DEFAULTS);
    expect(economy.fish).toBe(12);
    expect(economy.state.xp).toBe(75);
    expect(economy.stockOf('tuna')).toBe(1);
    expect(economy.has('shelves-1')).toBe(true);
  });
  it('changing the purse makes the save worth writing again', async () => {
    mochi();
    const store = new MemoryStore();
    const p = make(store);
    await p.init();
    await p.flush();
    const before = JSON.stringify(store.data.get('save'));
    economy.earn(1);
    await p.flush();
    expect(JSON.stringify(store.data.get('save'))).not.toBe(before);
  });
});

describe('Persistence', () => {
  it('starts fresh when there is no save', async () => {
    const p = make();
    await p.init();
    expect(p.status).toBe('fresh');
    expect(p.lastError).toBeNull();
  });

  it('restores what an earlier session saved', async () => {
    const store = new MemoryStore();
    const first = make(store);
    await first.init();
    Object.assign(mochi(), { x: 100, y: 500, facing: -1, energy: 0.2, friendship: 3 });
    await first.flush();

    resetCatStates(); // a reload: nothing in memory
    const second = make(store);
    await second.init();
    expect(second.status).toBe('loaded');
    expect(mochi()).toMatchObject({ x: 100, y: 500, facing: -1, energy: 0.2, friendship: 3 });
  });

  it('restores hunger, happiness and the bowls from an earlier session', async () => {
    const store = new MemoryStore();
    const first = make(store);
    await first.init();
    Object.assign(mochi(), { hunger: 0.77, happiness: 0.33 });
    getBowls().food = 0.2;
    getBowls().water = 0.6;
    await first.flush();

    resetCatStates();
    resetWorldState();
    await make(store).init();
    expect(mochi()).toMatchObject({ hunger: 0.77, happiness: 0.33 });
    expect(getBowls()).toEqual({ food: 0.2, water: 0.6 });
  });

  it('loads an old version-1 save from storage and upgrades it, noting that it did', async () => {
    const store = new MemoryStore();
    await store.set('save', { version: 1, savedAt: 1, cats: { mochi: { x: 100, y: 500, facing: -1, energy: 0.2, friendship: 3 } } });
    const p = make(store);
    await p.init();
    expect(p.status).toBe('migrated');
    expect(mochi()).toMatchObject({ x: 100, y: 500, friendship: 3, hunger: 0.3, happiness: 0.7 });
    expect(getBowls()).toEqual({ food: 1, water: 1 });
  });

  it('refilling a bowl counts as a change worth saving', async () => {
    const store = new MemoryStore();
    const p = make(store);
    await p.init();
    mochi();
    await p.flush();
    const writes = store.data.get('save') as { world: { bowls: { food: number } } };
    expect(writes.world.bowls.food).toBe(1);
    getBowls().food = 0.4;
    await p.flush();
    expect((store.data.get('save') as { world: { bowls: { food: number } } }).world.bowls.food).toBe(0.4);
  });

  it('survives garbage in storage: starts fresh, and says why', async () => {
    for (const junk of ['not a save', 42, { version: 99, savedAt: 1, cats: {} }, { version: 1 }]) {
      resetCatStates();
      const store = new MemoryStore();
      await store.set('save', junk);
      const p = make(store);
      await p.init();
      expect(p.status).toBe('unreadable');
      expect(p.lastError).toBeTruthy();
      expect(mochi().friendship).toBe(0);
    }
  });

  it('survives storage that throws', async () => {
    const broken: KeyValueStore = {
      get: () => Promise.reject(new Error('disk on fire')),
      set: () => Promise.reject(new Error('disk on fire')),
      delete: () => Promise.reject(new Error('disk on fire')),
    };
    const p = make(broken);
    await p.init();
    expect(p.status).toBe('storage-error');
    expect(p.lastError).toBe('disk on fire');
    mochi().friendship = 5;
    await expect(p.flush()).resolves.toBeUndefined(); // never throws
  });

  it('does not wait forever on storage that never answers (a known iOS quirk)', async () => {
    const hung: KeyValueStore = {
      get: () => new Promise(() => undefined),
      set: () => new Promise(() => undefined),
      delete: () => new Promise(() => undefined),
    };
    const p = make(hung);
    const t0 = Date.now();
    await p.init(60);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(p.status).toBe('storage-error');
    expect(p.lastError).toMatch(/did not respond/);
  });

  it('writes only when something changed', async () => {
    let writes = 0;
    const store = new MemoryStore();
    const counting: KeyValueStore = {
      get: (k) => store.get(k),
      set: (k, v) => ((writes += 1), store.set(k, v)),
      delete: (k) => store.delete(k),
    };
    const p = make(counting);
    await p.init();
    mochi();
    await p.flush();
    expect(writes).toBe(1);
    await p.flush();
    await p.flush();
    expect(writes).toBe(1); // nothing changed
    mochi().energy = 0.5;
    await p.flush();
    expect(writes).toBe(2);
    mochi().energy = 0.5001; // below the rounding: not worth a write
    await p.flush();
    expect(writes).toBe(2);
  });

  it('does not write an empty save before any cat exists', async () => {
    const store = new MemoryStore();
    const p = make(store);
    await p.init();
    await p.flush();
    expect(store.data.size).toBe(0);
  });

  it('reset deletes the save', async () => {
    const store = new MemoryStore();
    const p = make(store);
    await p.init();
    mochi();
    await p.flush();
    expect(store.data.has('save')).toBe(true);
    await p.reset();
    expect(store.data.has('save')).toBe(false);
    expect(p.status).toBe('fresh');
  });

  it('recovers: after a failed write, the next one that succeeds clears the error state', async () => {
    let failing = true;
    const store = new MemoryStore();
    const flaky: KeyValueStore = {
      get: (k) => store.get(k),
      set: (k, v) => (failing ? Promise.reject(new Error('full')) : store.set(k, v)),
      delete: (k) => store.delete(k),
    };
    const p = make(flaky);
    await p.init();
    mochi();
    await p.flush();
    expect(p.status).toBe('storage-error');
    failing = false;
    await p.flush();
    expect(p.status).toBe('loaded');
    expect(store.data.has('save')).toBe(true);
  });
});
