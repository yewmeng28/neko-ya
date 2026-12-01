import { beforeEach, describe, expect, it } from 'vitest';
import { applySave, Persistence, snapshotSave } from './Persistence';
import { SAVE_VERSION } from './SaveSchema';
import { MemoryStore, type KeyValueStore } from './stores';
import { getCatState, resetCatStates } from '../state/catState';
import { MOCHI_START, OBSTACLES } from '../data/cafeLayout';

const DEFAULTS = () => ({ x: MOCHI_START.x, y: MOCHI_START.y });
const make = (store: KeyValueStore = new MemoryStore(), now = () => 1_000_000) => new Persistence(store, DEFAULTS, now);
const mochi = () => getCatState('mochi', { x: MOCHI_START.x, y: MOCHI_START.y, energy: 0.8 });

beforeEach(resetCatStates);

describe('snapshot and apply', () => {
  it('round-trips the saved fields and leaves comfort out', () => {
    const s = mochi();
    Object.assign(s, { x: 120.4, y: 400.6, facing: -1, energy: 0.4567, friendship: 2.5, comfort: 0.9 });
    const save = snapshotSave(42);
    expect(save).toEqual({
      version: SAVE_VERSION,
      savedAt: 42,
      cats: { mochi: { x: 120, y: 401, facing: -1, energy: 0.46, friendship: 2.5 } },
    });
    expect(JSON.stringify(save)).not.toContain('comfort');

    resetCatStates();
    applySave(save, DEFAULTS);
    expect(mochi()).toEqual({ x: 120, y: 401, facing: -1, energy: 0.46, friendship: 2.5, comfort: 0 });
  });

  it('puts a cat back on his default spot if the saved one is no longer somewhere he can stand', () => {
    const table = OBSTACLES[0];
    const save = { version: SAVE_VERSION, savedAt: 1, cats: { mochi: { x: table.x + 5, y: table.y + 5, facing: 1 as const, energy: 0.3, friendship: 1 } } };
    applySave(save, DEFAULTS);
    expect(mochi()).toMatchObject({ x: MOCHI_START.x, y: MOCHI_START.y, energy: 0.3, friendship: 1 });
    resetCatStates();
    applySave({ ...save, cats: { mochi: { ...save.cats.mochi, x: -50, y: 9999 } } }, DEFAULTS);
    expect(mochi()).toMatchObject({ x: MOCHI_START.x, y: MOCHI_START.y });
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
