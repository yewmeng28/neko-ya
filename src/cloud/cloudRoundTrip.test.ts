import { beforeEach, describe, expect, it } from 'vitest';
import { CloudSync } from './saveSync';
import { CLOUD_SCHEMA_VERSION, gameSaveAdapter } from './gameSave';
import type { CloudClient } from './cloudClient';
import { CATS, FOUNDING_CATS, catDef } from '../game/data/cats';
import { SAVE_VERSION } from '../game/save/SaveSchema';
import { catStateFor, resetCatStates } from '../game/state/catState';
import { economy } from '../game/state/economyState';
import { regulars } from '../game/state/regularsState';
import { room } from '../game/state/roomState';
import { wardrobe } from '../game/state/wardrobeState';
import { resetWorldState } from '../game/state/worldState';
import { visitorKind } from '../game/data/visitors';

/**
 * The whole path a cloud save takes, with the real game state and the real save adapter against a fake cloud: what one phone
 * writes, a second (empty) phone gets back, in the same shape as it goes over the wire (JSON).
 */
interface Row {
  rev: number;
  data: unknown;
  updated_at: string;
  schema_version: number;
}

function fakeCloud(initial: Row | null = null) {
  const state = { row: initial, puts: [] as Record<string, unknown>[] };
  const cloud = {
    user: { id: 'u1' },
    async loadSave() {
      return state.row ? JSON.parse(JSON.stringify(state.row)) : null;
    },
    async rpc(_fn: string, args: Record<string, unknown>) {
      state.puts.push(args);
      const cur = state.row;
      if (!cur || cur.rev === args.p_expected_rev) {
        state.row = { rev: (cur?.rev ?? 0) + 1, data: JSON.parse(JSON.stringify(args.p_data)), updated_at: 'now', schema_version: args.p_schema as number };
        return { ok: true, rev: state.row.rev, updated_at: 'now' };
      }
      return { ok: false, rev: cur.rev, updated_at: cur.updated_at, data: cur.data, schema_version: cur.schema_version };
    },
  };
  return { cloud: cloud as unknown as CloudClient, state };
}

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

const phone = (cloud: CloudClient, device: string) => {
  const pulled = { n: 0 };
  const sync = new CloudSync({ cloud, appId: 'neko-ya', adapter: gameSaveAdapter(), storage: mem(), deviceId: device, schemaVersion: CLOUD_SCHEMA_VERSION, onPulled: () => pulled.n++ });
  return { sync, pulled };
};

beforeEach(() => {
  resetCatStates();
  resetWorldState();
});

/** A café that has been played for a while: friends, fish, a level, furniture, a regular adopted, a hat. */
function playTheCafe(): void {
  catStateFor('mochi').friendship = 70;
  Object.assign(catStateFor('yuki'), { friendship: 130, hunger: 0.6, x: 190, y: 450 });
  economy.earn(120);
  economy.addXp(200);
  economy.state.upgrades.push('shelves-1');
  economy.state.stock.tuna = 1;
  room.state.owned.igloo = 1;
  room.place('S3', 'igloo');
  const r = regulars.remember(visitorKind('kitten'), 'calico', 1, () => 0.2, 3);
  r.trust = 99;
  regulars.remember(visitorKind('elder'), 'brown', 0.9, () => 0.7, 3);
  regulars.adopt(r.id, 3, FOUNDING_CATS);
  wardrobe.buy('chef-hat', economy);
  wardrobe.wear('yuki', 'chef-hat');
}

describe('the schema version sent with every cloud save', () => {
  it('is the game\'s current save version, and it is what a push carries', async () => {
    expect(CLOUD_SCHEMA_VERSION).toBe(SAVE_VERSION);
    playTheCafe();
    const fc = fakeCloud();
    await phone(fc.cloud, 'A').sync.reconcile();
    expect(fc.state.puts[0].p_schema).toBe(SAVE_VERSION);
    expect(fc.state.row?.schema_version).toBe(SAVE_VERSION);
  });
});

describe('a played café travels to a second phone', () => {
  it('everything comes back: friendships, fish, level, upgrades, furniture, adopted cats, hats', async () => {
    playTheCafe();
    const adoptedId = regulars.state.adopted[0].id;
    const fc = fakeCloud();
    await phone(fc.cloud, 'A').sync.reconcile();
    expect(fc.state.row?.rev).toBe(1);

    // a second, empty phone
    resetCatStates();
    resetWorldState();
    expect(economy.fish).toBe(0);
    expect(CATS).toHaveLength(FOUNDING_CATS);
    const b = phone(fc.cloud, 'B');
    await b.sync.reconcile();

    expect(b.pulled.n).toBe(1); // it asked the game to reload
    expect(catStateFor('mochi').friendship).toBe(70);
    expect(catStateFor('yuki')).toMatchObject({ friendship: 130, hunger: 0.6, x: 190, y: 450 });
    expect(economy.state).toMatchObject({ fish: 120 - 25, xp: 200, upgrades: ['shelves-1'] });
    expect(economy.stockOf('tuna')).toBe(1);
    expect(room.furnitureAt('S3')?.id).toBe('igloo');
    expect(regulars.state.regulars).toHaveLength(1);
    expect(regulars.state.adopted.map((a) => a.id)).toEqual([adoptedId]);
    expect(catDef(adoptedId).name).toBe(regulars.state.adopted[0].name); // the adopted cat is a resident again
    expect(wardrobe.wornBy('yuki').hat?.id).toBe('chef-hat');
    expect(b.sync.dirty).toBe(false); // what was just loaded counts as synced
  });

  it('what the second phone then plays goes back up, and the first phone picks it up', async () => {
    playTheCafe();
    const fc = fakeCloud();
    const a = phone(fc.cloud, 'A');
    await a.sync.reconcile();
    const aDevice = JSON.parse(JSON.stringify(gameSaveAdapter().read())); // phone A as it was left (both phones share this test's one game state)

    // phone B plays on: another heart for Mochi (the game's own progress), then it syncs
    resetCatStates();
    resetWorldState();
    const b = phone(fc.cloud, 'B');
    await b.sync.reconcile();
    catStateFor('mochi').friendship = 100;
    await b.sync.reconcile();
    expect(fc.state.row?.rev).toBe(2);

    // phone A comes back to the café unchanged since its last sync: it takes B's progress
    gameSaveAdapter().write(aDevice);
    await a.sync.reconcile();
    expect(a.pulled.n).toBe(1);
    expect(catStateFor('mochi').friendship).toBe(100);
  });

  it('two phones that both played are asked, and the question names each side in plain words', async () => {
    playTheCafe();
    const fc = fakeCloud();
    await phone(fc.cloud, 'A').sync.reconcile();
    // another phone with its own different progress signs in for the first time
    resetCatStates();
    resetWorldState();
    catStateFor('kuro').friendship = 35;
    const b = phone(fc.cloud, 'B');
    await b.sync.reconcile();
    expect(b.sync.state.status).toBe('conflict');
    expect(b.sync.state.conflict?.local).toContain('Kuro 1/5');
    expect(b.sync.state.conflict?.cloud).toMatch(/café level \d/);
    expect(b.sync.state.conflict?.cloud).toContain('Yuki');
  });
});

describe('saves from other versions of the game', () => {
  it('an older cloud save (from before furniture, regulars and wardrobes) is upgraded on the way in', async () => {
    const v2 = {
      version: 2,
      savedAt: 1_650_000_000_000,
      cats: { mochi: { x: 180, y: 340, facing: 1, energy: 0.6, friendship: 61, hunger: 0.4, happiness: 0.7 } },
      world: { bowls: { food: 0.5, water: 0.9 } },
    };
    const fc = fakeCloud({ rev: 3, data: v2, updated_at: 't', schema_version: 2 });
    const b = phone(fc.cloud, 'B');
    await b.sync.reconcile();
    expect(b.sync.state.status).toBe('idle');
    expect(catStateFor('mochi').friendship).toBe(61);
    expect(economy.fish).toBe(0);
    expect(room.furnitureAt('L1')?.id).toBe('tuna-bar'); // the original two tables and cushions
    expect(regulars.state.regulars).toEqual([]);
    expect(wardrobe.state.owned).toEqual([]);
  });

  it('a cloud save from a newer game is refused with a clear message and changes nothing here', async () => {
    catStateFor('mochi').friendship = 5;
    const fc = fakeCloud({ rev: 9, data: { version: SAVE_VERSION + 3, savedAt: 1, cats: {}, world: {} }, updated_at: 't', schema_version: SAVE_VERSION + 3 });
    resetCatStates(); // an empty device would otherwise simply take the cloud copy
    const b = phone(fc.cloud, 'B');
    await b.sync.reconcile();
    expect(b.sync.state.status).toBe('error');
    expect(b.sync.state.message).toMatch(/newer or unknown version/);
    expect(b.pulled.n).toBe(0);
    expect(catStateFor('mochi').friendship).toBe(0);
  });

  it('a damaged cloud save does not take the café down', async () => {
    const fc = fakeCloud({ rev: 2, data: { version: SAVE_VERSION, hello: 'world' }, updated_at: 't', schema_version: SAVE_VERSION });
    const b = phone(fc.cloud, 'B');
    await b.sync.reconcile();
    expect(b.sync.state.status).toBe('error');
    expect(b.pulled.n).toBe(0);
  });
});
