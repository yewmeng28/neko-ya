import { describe, expect, it } from 'vitest';
import { emptySave, parseSave, SAVE_VERSION, type SaveData } from './SaveSchema';
import { freshEconomy } from '../systems/Economy';
import { defaultRoom } from '../systems/Room';
import { freshRegulars } from '../systems/Regulars';
import { freshWardrobe } from '../systems/Wardrobe';

const valid = (): SaveData => ({
  version: SAVE_VERSION,
  savedAt: 1_700_000_000_000,
  cats: { mochi: { x: 180, y: 340, facing: -1, energy: 0.5, friendship: 2, hunger: 0.4, happiness: 0.6 } },
  world: { bowls: { food: 0.8, water: 0.5 }, economy: { fish: 7, xp: 20, stock: { tuna: 3, milk: 0 }, upgrades: ['shelves-1'] }, room: { owned: { 'tuna-bar': 2, cushion: 3, igloo: 1 }, placed: { L1: 'tuna-bar', S3: 'igloo' } }, regulars: { regulars: [{ id: 'reg-1-miso', name: 'Miso', kindId: 'kitten', coatId: 'grey', favourite: 'milk', visits: 3, trust: 4.5 }], adopted: [{ id: 'cat-reg-0-tofu', name: 'Tofu', kindId: 'stray', coatId: 'cream', favourite: 'tuna' }] }, wardrobe: { owned: ['apron', 'chef-hat'], worn: { yuki: { hat: 'chef-hat', neck: 'apron' } } } },
});

describe('parseSave', () => {
  it('accepts a valid save unchanged', () => {
    const r = parseSave(valid());
    expect(r).toEqual({ ok: true, data: valid(), migratedFrom: undefined });
  });

  it('accepts an empty save', () => {
    expect(parseSave(emptySave(5)).ok).toBe(true);
  });

  it('survives a trip through JSON, as an exported file would', () => {
    const r = parseSave(JSON.parse(JSON.stringify(valid())));
    expect(r.ok && r.data).toEqual(valid());
  });

  it.each([
    ['null', null],
    ['a string', 'save'],
    ['an array', []],
    ['a number', 7],
  ])('rejects %s with a clear message', (_name, raw) => {
    const r = parseSave(raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/JSON object/);
  });

  it('rejects a missing or invalid version', () => {
    for (const version of [undefined, 0, -1, 1.5, '1', NaN]) {
      const r = parseSave({ ...valid(), version });
      expect(r.ok).toBe(false);
    }
  });

  it('rejects a save from a newer game with a helpful message', () => {
    const r = parseSave({ ...valid(), version: SAVE_VERSION + 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/newer version/i);
  });

  it('reports a missing cats section and savedAt', () => {
    const noCats = parseSave({ version: SAVE_VERSION, savedAt: 1 });
    expect(!noCats.ok && noCats.errors.join(' ')).toMatch(/cats/);
    const noTime = parseSave({ version: SAVE_VERSION, cats: {} });
    expect(!noTime.ok && noTime.errors.join(' ')).toMatch(/savedAt/);
  });

  it('names the cat and the fields when a cat is damaged', () => {
    const r = parseSave({ ...valid(), cats: { mochi: { x: 1, y: 'two', energy: null, friendship: 0 }, yuki: 5 } });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const text = r.errors.join(' ');
      expect(text).toMatch(/mochi/);
      expect(text).toMatch(/y, energy/);
      expect(text).toMatch(/yuki/);
    }
  });

  it('clamps out-of-range numbers and defaults a bad facing instead of failing', () => {
    const r = parseSave({ ...valid(), cats: { mochi: { x: 1, y: 2, facing: 7, energy: 9, friendship: -3, hunger: 5, happiness: -1 } } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.cats.mochi).toEqual({ x: 1, y: 2, facing: 1, energy: 1, friendship: 0, hunger: 1, happiness: 0 });
  });
});

describe('the real v1 -> v2 migration', () => {
  // A save exactly as version 1 of the game wrote it: no hunger, happiness or world section.
  const v1 = () => ({
    version: 1,
    savedAt: 1_650_000_000_000,
    cats: {
      mochi: { x: 180, y: 340, facing: -1, energy: 0.5, friendship: 12.5 },
      yuki: { x: 90, y: 312, facing: 1, energy: 0.9, friendship: 0 },
    },
  });

  it('upgrades an old save: everything is kept, and new fields get sensible defaults', () => {
    const r = parseSave(v1());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(1);
    expect(r.data.version).toBe(SAVE_VERSION);
    expect(r.data.savedAt).toBe(1_650_000_000_000);
    expect(r.data.cats.mochi).toEqual({ x: 180, y: 340, facing: -1, energy: 0.5, friendship: 12.5, hunger: 0.3, happiness: 0.7 });
    expect(r.data.cats.yuki.friendship).toBe(0);
    expect(r.data.world).toEqual({ bowls: { food: 1, water: 1 }, economy: freshEconomy(), room: defaultRoom(), regulars: freshRegulars(), wardrobe: freshWardrobe() }); // a freshly filled café, a new purse, the starting furniture, nobody met yet and nothing to wear
  });

  it('does not overwrite values an old save already had', () => {
    const old = v1();
    (old.cats.mochi as Record<string, number>).hunger = 0.9;
    const r = parseSave(old);
    expect(r.ok && r.data.cats.mochi.hunger).toBe(0.9);
  });

  it('copes with an old save that has no cats yet', () => {
    const r = parseSave({ version: 1, savedAt: 5, cats: {} });
    expect(r.ok && r.data.cats).toEqual({});
  });

  it('still rejects a damaged old save, with the same plain messages', () => {
    const r = parseSave({ version: 1, savedAt: 5, cats: { mochi: { x: 'far', y: 1, energy: 1, friendship: 0 } } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/mochi.*x/);
  });
});

describe('the real v2 -> v3 migration', () => {
  const v2 = () => ({
    version: 2,
    savedAt: 1_680_000_000_000,
    cats: { mochi: { x: 180, y: 340, facing: -1, energy: 0.5, friendship: 12.5, hunger: 0.4, happiness: 0.6 } },
    world: { bowls: { food: 0.3, water: 0.9 } },
  });

  it('keeps the cats and bowls, and gives the café an empty purse and a stocked pantry', () => {
    const r = parseSave(v2());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(2);
    expect(r.data.version).toBe(SAVE_VERSION);
    expect(r.data.cats.mochi.friendship).toBe(12.5);
    expect(r.data.world.bowls).toEqual({ food: 0.3, water: 0.9 });
    expect(r.data.world.economy).toEqual(freshEconomy());
    expect(r.data.world.economy.fish).toBe(0);
    expect(Object.values(r.data.world.economy.stock).every((n) => n > 0)).toBe(true);
  });

  it('walks a version 1 save all the way to the current one', () => {
    const r = parseSave({ version: 1, savedAt: 1, cats: {} });
    expect(r.ok && r.data.version).toBe(SAVE_VERSION);
    expect(r.ok && r.data.world.economy).toEqual(freshEconomy());
  });
});

describe('the real v3 -> v4 migration', () => {
  const v3 = () => ({
    version: 3,
    savedAt: 1_690_000_000_000,
    cats: { mochi: { x: 180, y: 340, facing: -1, energy: 0.5, friendship: 12.5, hunger: 0.4, happiness: 0.6 } },
    world: { bowls: { food: 0.3, water: 0.9 }, economy: { fish: 31, xp: 80, stock: { tuna: 2 }, upgrades: ['shelves-1'] } },
  });

  it('keeps everything, and gives the café the two tables and two cushions it always had', () => {
    const r = parseSave(v3());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(3);
    expect(r.data.version).toBe(SAVE_VERSION);
    expect(r.data.world.economy).toMatchObject({ fish: 31, xp: 80, upgrades: ['shelves-1'] });
    expect(r.data.world.bowls).toEqual({ food: 0.3, water: 0.9 });
    expect(r.data.world.room).toEqual(defaultRoom());
  });
  it('walks every old version to the current one', () => {
    for (const version of [1, 2, 3]) {
      const old = version === 1 ? { version, savedAt: 1, cats: {} } : version === 2 ? { ...v3(), version: 2, world: { bowls: { food: 1, water: 1 } } } : v3();
      const r = parseSave(old);
      expect(r.ok && r.data.version, `from v${version}`).toBe(SAVE_VERSION);
      expect(r.ok && r.data.world.room, `from v${version}`).toEqual(defaultRoom());
    }
  });
});

describe('the real v5 -> v6 migration', () => {
  const v5 = () => ({
    version: 5,
    savedAt: 1_710_000_000_000,
    cats: { mochi: { x: 180, y: 340, facing: -1, energy: 0.5, friendship: 12.5, hunger: 0.4, happiness: 0.6 } },
    world: { bowls: { food: 0.3, water: 0.9 }, economy: { fish: 31, xp: 80, stock: { tuna: 2 }, upgrades: [] }, room: { owned: { cushion: 3 }, placed: { S1: 'cushion' } }, regulars: { regulars: [], adopted: [] } },
  });
  it('keeps everything and starts with nothing to wear', () => {
    const r = parseSave(v5());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(5);
    expect(r.data.version).toBe(SAVE_VERSION);
    expect(r.data.world.economy.fish).toBe(31);
    expect(r.data.world.wardrobe).toEqual(freshWardrobe());
  });
  it('walks every old version to the current one', () => {
    const r1 = parseSave({ version: 1, savedAt: 1, cats: {} });
    expect(r1.ok && r1.data.version).toBe(SAVE_VERSION);
    expect(r1.ok && r1.data.world.wardrobe).toEqual(freshWardrobe());
  });
});

describe('the wardrobe section', () => {
  it('keeps what is owned and worn', () => {
    const r = parseSave(valid());
    expect(r.ok && r.data.world.wardrobe).toEqual(valid().world.wardrobe);
  });
  it('drops junk entries (the rest is sorted out when the wardrobe is loaded)', () => {
    const s = valid() as unknown as { world: { wardrobe: unknown } };
    s.world.wardrobe = { owned: ['apron', 7, null], worn: { yuki: { hat: 'chef-hat', neck: 4 }, mochi: 'x' } };
    const r = parseSave(s);
    expect(r.ok && r.data.world.wardrobe).toEqual({ owned: ['apron'], worn: { yuki: { hat: 'chef-hat' } } });
  });
  it.each([
    ['missing', undefined],
    ['not an object', 'hats'],
    ['owned is not a list', { owned: {}, worn: {} }],
    ['no worn', { owned: [] }],
  ])('rejects a section that is %s, in plain words', (_, wardrobe) => {
    const s = valid() as unknown as { world: Record<string, unknown> };
    s.world.wardrobe = wardrobe;
    const r = parseSave(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/wardrobe/);
  });
});

describe('the real v4 -> v5 migration', () => {
  const v4 = () => ({
    version: 4,
    savedAt: 1_700_000_000_000,
    cats: { mochi: { x: 180, y: 340, facing: -1, energy: 0.5, friendship: 12.5, hunger: 0.4, happiness: 0.6 } },
    world: { bowls: { food: 0.3, water: 0.9 }, economy: { fish: 31, xp: 80, stock: { tuna: 2 }, upgrades: [] }, room: { owned: { cushion: 3 }, placed: { S1: 'cushion' } } },
  });
  it('keeps everything and starts with nobody known and nobody adopted', () => {
    const r = parseSave(v4());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(4);
    expect(r.data.version).toBe(SAVE_VERSION);
    expect(r.data.world.economy.fish).toBe(31);
    expect(r.data.world.room.owned).toEqual({ cushion: 3 });
    expect(r.data.world.regulars).toEqual(freshRegulars());
  });
  it('walks every old version to the current one', () => {
    for (const version of [1, 2, 3, 4]) {
      const old = version === 1 ? { version, savedAt: 1, cats: {} } : version === 2 ? { ...v4(), version: 2, world: { bowls: { food: 1, water: 1 } } } : version === 3 ? { ...v4(), version: 3 } : v4();
      const r = parseSave(old);
      expect(r.ok && r.data.version, `from v${version}`).toBe(SAVE_VERSION);
      expect(r.ok && r.data.world.regulars, `from v${version}`).toEqual(freshRegulars());
    }
  });
});

describe('the regulars section', () => {
  it('keeps regulars and adopted cats', () => {
    const r = parseSave(valid());
    expect(r.ok && r.data.world.regulars).toEqual(valid().world.regulars);
  });
  it('drops a damaged entry, or a repeated id, rather than refusing the whole save', () => {
    const s = valid() as unknown as { world: { regulars: { regulars: unknown[]; adopted: unknown[] } } };
    s.world.regulars.regulars.push({ id: 'reg-2', name: 'Bad' }, 'junk', { ...(s.world.regulars.regulars[0] as object) });
    s.world.regulars.adopted.push({ id: 'cat-reg-0-tofu', name: 'Copy', kindId: 'a', coatId: 'b', favourite: 'c' });
    const r = parseSave(s);
    expect(r.ok && r.data.world.regulars.regulars).toHaveLength(1);
    expect(r.ok && r.data.world.regulars.adopted).toHaveLength(1);
  });
  it('tidies numbers: no negative trust or visits', () => {
    const s = valid() as unknown as { world: { regulars: { regulars: Record<string, unknown>[] } } };
    Object.assign(s.world.regulars.regulars[0], { trust: -3, visits: -2.5 });
    const r = parseSave(s);
    expect(r.ok && r.data.world.regulars.regulars[0]).toMatchObject({ trust: 0, visits: 0 });
  });
  it.each([
    ['missing', undefined],
    ['not an object', 'friends'],
    ['regulars not a list', { regulars: {}, adopted: [] }],
    ['no adopted list', { regulars: [] }],
  ])('rejects a section that is %s, in plain words', (_, regulars) => {
    const s = valid() as unknown as { world: Record<string, unknown> };
    s.world.regulars = regulars;
    const r = parseSave(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/regulars/);
  });
});

describe('the room section', () => {
  it('keeps what is owned and placed', () => {
    const r = parseSave(valid());
    expect(r.ok && r.data.world.room).toEqual(valid().world.room);
  });
  it('tidies silly numbers and drops junk entries (the rest is sorted out when the room is loaded)', () => {
    const s = valid() as unknown as { world: { room: unknown } };
    s.world.room = { owned: { cushion: -3, igloo: 2.9, odd: 'x' }, placed: { S1: 'cushion', S2: 7 } };
    const r = parseSave(s);
    expect(r.ok && r.data.world.room).toEqual({ owned: { cushion: 0, igloo: 2 }, placed: { S1: 'cushion' } });
  });
  it.each([
    ['missing', undefined],
    ['not an object', 'cosy'],
    ['no placed', { owned: {} }],
    ['owned is a list', { owned: [], placed: {} }],
  ])('rejects a room that is %s, in plain words', (_, room) => {
    const s = valid() as unknown as { world: Record<string, unknown> };
    s.world.room = room;
    const r = parseSave(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/room/);
  });
});

describe('the economy section', () => {
  it('tidies silly numbers: no negative fish or stock, whole fish, unknown junk dropped', () => {
    const s = valid();
    (s.world.economy as unknown as Record<string, unknown>) = { fish: -5.7, xp: -1, stock: { tuna: -2, milk: 3.9, odd: 'x' }, upgrades: ['shelves-1', 7, null] };
    const r = parseSave(s);
    expect(r.ok && r.data.world.economy).toEqual({ fish: 0, xp: 0, stock: { tuna: 0, milk: 3 }, upgrades: ['shelves-1'] });
  });
  it.each([
    ['missing', undefined],
    ['not an object', 'rich'],
    ['no fish', { xp: 0, stock: {}, upgrades: [] }],
    ['stock is a list', { fish: 0, xp: 0, stock: [], upgrades: [] }],
    ['upgrades is not a list', { fish: 0, xp: 0, stock: {}, upgrades: 'all' }],
  ])('rejects an economy that is %s, in plain words', (_, economy) => {
    const s = valid() as unknown as { world: Record<string, unknown> };
    s.world.economy = economy;
    const r = parseSave(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/economy/);
  });
});

describe('migrations', () => {
  // Simulate the game having moved on to version 3: v1 -> v2 renames "friendship" to "bond" in the old
  // format, v2 -> v3 adds nothing structural. Parsing must walk the chain one step at a time.
  it('upgrades an old save one version at a time', () => {
    const seen: number[] = [];
    const migrations = {
      1: (d: Record<string, unknown>) => {
        seen.push(1);
        return d;
      },
      2: (d: Record<string, unknown>) => {
        seen.push(2);
        return d;
      },
    };
    const r = parseSave({ ...valid(), version: 1 }, migrations, 3);
    expect(seen).toEqual([1, 2]);
    expect(r.ok && r.migratedFrom).toBe(1);
    expect(r.ok && r.data.version).toBe(3);
  });

  it('can reshape the data in a migration', () => {
    const migrations = {
      1: (d: Record<string, unknown>) => {
        const cats = d.cats as Record<string, Record<string, unknown>>;
        for (const c of Object.values(cats)) c.friendship = (c.hearts as number) ?? 0; // v1 called it "hearts"
        return d;
      },
    };
    const v1 = {
      version: 1,
      savedAt: 1,
      cats: { mochi: { x: 1, y: 2, facing: 1, energy: 0.5, hearts: 4, hunger: 0.3, happiness: 0.7 } },
      world: { bowls: { food: 1, water: 1 }, economy: { fish: 7, xp: 20, stock: { tuna: 3, milk: 0 }, upgrades: ['shelves-1'] }, room: { owned: { 'tuna-bar': 2, cushion: 3, igloo: 1 }, placed: { L1: 'tuna-bar', S3: 'igloo' } }, regulars: { regulars: [{ id: 'reg-1-miso', name: 'Miso', kindId: 'kitten', coatId: 'grey', favourite: 'milk', visits: 3, trust: 4.5 }], adopted: [{ id: 'cat-reg-0-tofu', name: 'Tofu', kindId: 'stray', coatId: 'cream', favourite: 'tuna' }] }, wardrobe: { owned: ['apron', 'chef-hat'], worn: { yuki: { hat: 'chef-hat', neck: 'apron' } } } },
    };
    const r = parseSave(v1, migrations, 2);
    expect(r.ok && r.data.cats.mochi.friendship).toBe(4);
  });

  it('refuses when a step is missing rather than guessing', () => {
    const r = parseSave({ ...valid(), version: 1 }, {}, 2);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/upgrade a version 1/);
  });
});
