import { describe, expect, it } from 'vitest';
import { emptySave, parseSave, SAVE_VERSION, type SaveData } from './SaveSchema';

const valid = (): SaveData => ({
  version: SAVE_VERSION,
  savedAt: 1_700_000_000_000,
  cats: { mochi: { x: 180, y: 340, facing: -1, energy: 0.5, friendship: 2 } },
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
    const r = parseSave({ ...valid(), cats: { mochi: { x: 1, y: 2, facing: 7, energy: 9, friendship: -3 } } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.cats.mochi).toEqual({ x: 1, y: 2, facing: 1, energy: 1, friendship: 0 });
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
    const v1 = { version: 1, savedAt: 1, cats: { mochi: { x: 1, y: 2, facing: 1, energy: 0.5, hearts: 4 } } };
    const r = parseSave(v1, migrations, 2);
    expect(r.ok && r.data.cats.mochi.friendship).toBe(4);
  });

  it('refuses when a step is missing rather than guessing', () => {
    const r = parseSave({ ...valid(), version: 1 }, {}, 2);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/upgrade a version 1/);
  });
});
