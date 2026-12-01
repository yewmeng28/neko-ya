/**
 * The save file format, its validation and its migrations. Pure: no storage, no Phaser.
 *
 * Every save carries a `version`. When the format changes, bump SAVE_VERSION and add a migration from the
 * old version to the next, so older saves (including ones a player exports and imports later) keep working.
 */
export const SAVE_VERSION = 1;

/** What is remembered about one cat between visits. Short-term state (comfort) is deliberately not saved. */
export interface SavedCat {
  /** Where his feet are in the café, and which way he faces. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** 0..1 */
  energy: number;
  /** Long-term bond. The friendship system itself arrives in Phase 2e; the field is saved from the start. */
  friendship: number;
}

export interface SaveData {
  version: number;
  /** Milliseconds since the epoch when it was written. */
  savedAt: number;
  cats: Record<string, SavedCat>;
}

export type ParseResult =
  | { ok: true; data: SaveData; migratedFrom?: number }
  | { ok: false; errors: string[] };

type Raw = Record<string, unknown>;

/**
 * Migrations, keyed by the version they upgrade FROM: `MIGRATIONS[1]` turns a v1 save into a v2 save.
 * Empty while the current version is the first.
 */
export type Migrations = Record<number, (data: Raw) => Raw>;
export const MIGRATIONS: Migrations = {};

export const emptySave = (now = Date.now()): SaveData => ({ version: SAVE_VERSION, savedAt: now, cats: {} });

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Check, migrate and tidy an unknown value into SaveData, or explain what is wrong in plain words
 * (the messages are shown to the player when importing a save file).
 * Out-of-range numbers are clamped; structural problems are errors.
 */
export function parseSave(
  raw: unknown,
  migrations: Migrations = MIGRATIONS,
  currentVersion: number = SAVE_VERSION,
): ParseResult {
  if (!isObject(raw)) return { ok: false, errors: ['The save is not a JSON object.'] };
  if (!isNum(raw.version) || !Number.isInteger(raw.version) || raw.version < 1) {
    return { ok: false, errors: ['The save has no valid version number.'] };
  }
  if (raw.version > currentVersion) {
    return {
      ok: false,
      errors: [`This save is from a newer version of Neko-ya (save version ${raw.version}, this game understands up to ${currentVersion}). Update the game and try again.`],
    };
  }

  // Bring an older save up to date one version at a time.
  let data: Raw = raw;
  const migratedFrom = raw.version < currentVersion ? raw.version : undefined;
  while ((data.version as number) < currentVersion) {
    const from = data.version as number;
    const step = migrations[from];
    if (!step) return { ok: false, errors: [`No way to upgrade a version ${from} save.`] };
    data = { ...step(data), version: from + 1 };
  }

  const errors: string[] = [];
  if (!isNum(data.savedAt)) errors.push('The save has no valid "savedAt" time.');
  if (!isObject(data.cats)) errors.push('The save has no "cats" section.');
  if (errors.length) return { ok: false, errors };

  const cats: Record<string, SavedCat> = {};
  for (const [id, c] of Object.entries(data.cats as Raw)) {
    if (!isObject(c)) {
      errors.push(`Cat "${id}" is not an object.`);
      continue;
    }
    const problems = (['x', 'y', 'energy', 'friendship'] as const).filter((k) => !isNum(c[k]));
    if (problems.length) {
      errors.push(`Cat "${id}" has missing or invalid: ${problems.join(', ')}.`);
      continue;
    }
    cats[id] = {
      x: c.x as number,
      y: c.y as number,
      facing: c.facing === -1 ? -1 : 1,
      energy: clamp01(c.energy as number),
      friendship: Math.max(0, c.friendship as number),
    };
  }
  if (errors.length) return { ok: false, errors };

  return { ok: true, data: { version: currentVersion, savedAt: data.savedAt as number, cats }, migratedFrom };
}
