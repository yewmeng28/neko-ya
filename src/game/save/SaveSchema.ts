/**
 * The save file format, its validation and its migrations. Pure: no storage, no Phaser.
 *
 * Every save carries a `version`. When the format changes, bump SAVE_VERSION and add a migration from the
 * old version to the next, so older saves (including ones a player exports and imports later) keep working.
 *
 *   v1  cats: position, facing, energy, friendship
 *   v2  cats gain hunger and happiness; the save gains the café's bowls
 *   v3  the save gains the café's economy: fish, experience, pantry stock and bought upgrades
 *   v4  the save gains the café's furniture: what is owned and where it stands
 *   v5  the save gains the visitors the café knows (regulars) and the cats it has adopted
 *   v6  the save gains the staff wardrobe: hats and neckwear bought, and who wears what
 */
export const SAVE_VERSION = 6;

/** What is remembered about one cat between visits. Short-term state (comfort) is deliberately not saved. */
export interface SavedCat {
  /** Where his feet are in the café, and which way he faces. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** 0..1 */
  energy: number;
  /** Long-term bond, in friendship points (see systems/Friendship). */
  friendship: number;
  /** 0..1, 0 = full, 1 = very hungry. */
  hunger: number;
  /** 0..1 */
  happiness: number;
}

export interface SavedWorld {
  /** 0..1 each: how full the food and water bowls are. */
  bowls: { food: number; water: number };
  /** Fish, experience, what is on the pantry shelves and what has been bought. */
  economy: EconomyState;
  /** The furniture the café owns and where it stands. */
  room: RoomState;
  /** Regulars, and the cats adopted from among them. */
  regulars: RegularsState;
  /** Hats and neckwear for the staff. */
  wardrobe: WardrobeState;
}

export interface SaveData {
  version: number;
  /** Milliseconds since the epoch when it was written. */
  savedAt: number;
  cats: Record<string, SavedCat>;
  world: SavedWorld;
}

export type ParseResult =
  | { ok: true; data: SaveData; migratedFrom?: number }
  | { ok: false; errors: string[] };

type Raw = Record<string, unknown>;

/**
 * Migrations, keyed by the version they upgrade FROM: `MIGRATIONS[1]` turns a v1 save into a v2 save.
 */
export type Migrations = Record<number, (data: Raw) => Raw>;
export const MIGRATIONS: Migrations = {
  // v1 -> v2: cats gain hunger and happiness (a comfortably fed, fairly happy cat), and the bowls start full.
  1: (data) => {
    const cats: Raw = {};
    if (typeof data.cats === 'object' && data.cats !== null && !Array.isArray(data.cats)) {
      for (const [id, c] of Object.entries(data.cats as Raw)) {
        cats[id] = typeof c === 'object' && c !== null ? { hunger: 0.3, happiness: 0.7, ...(c as Raw) } : c;
      }
    }
    return { ...data, cats, world: data.world ?? { bowls: { food: 1, water: 1 } } };
  },
  // v2 -> v3: the café starts with no fish or experience and a stocked pantry.
  2: (data) => ({ ...data, world: { ...(isObject(data.world) ? data.world : {}), economy: freshEconomy() } }),
  // v3 -> v4: the café has its two tables and two cushions, in place, as it always had.
  3: (data) => ({ ...data, world: { ...(isObject(data.world) ? data.world : {}), room: defaultRoom() } }),
  // v4 -> v5: the café has not met anyone yet.
  4: (data) => ({ ...data, world: { ...(isObject(data.world) ? data.world : {}), regulars: freshRegulars() } }),
  // v5 -> v6: nothing to wear yet.
  5: (data) => ({ ...data, world: { ...(isObject(data.world) ? data.world : {}), wardrobe: freshWardrobe() } }),
};

import { freshEconomy, type EconomyState } from '../systems/Economy';
import { defaultRoom, type RoomState } from '../systems/Room';
import { freshRegulars, type RegularsState } from '../systems/Regulars';
import { freshWardrobe, type WardrobeState } from '../systems/Wardrobe';

export const emptySave = (now = Date.now()): SaveData => ({
  version: SAVE_VERSION,
  savedAt: now,
  cats: {},
  world: { bowls: { food: 1, water: 1 }, economy: freshEconomy(), room: defaultRoom(), regulars: freshRegulars(), wardrobe: freshWardrobe() },
});

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Check the economy section; numbers are clamped to be sensible, structural problems are errors. */
function parseEconomy(raw: unknown, errors: string[]): EconomyState | null {
  if (!isObject(raw) || !isNum(raw.fish) || !isNum(raw.xp) || !isObject(raw.stock) || !Array.isArray(raw.upgrades)) {
    errors.push('The save has no valid "economy" section (fish, experience, pantry and upgrades).');
    return null;
  }
  const stock: Record<string, number> = {};
  for (const [id, n] of Object.entries(raw.stock)) if (isNum(n)) stock[id] = Math.max(0, Math.floor(n));
  return {
    fish: Math.max(0, Math.floor(raw.fish)),
    xp: Math.max(0, raw.xp),
    stock,
    upgrades: raw.upgrades.filter((u): u is string => typeof u === 'string'),
  };
}

/** Check the wardrobe section. Which pieces and cats are real is sorted out when it is loaded (see Wardrobe.load). */
function parseWardrobe(raw: unknown, errors: string[]): WardrobeState | null {
  if (!isObject(raw) || !Array.isArray(raw.owned) || !isObject(raw.worn)) {
    errors.push('The save has no valid "wardrobe" section (the staff\'s hats and clothes).');
    return null;
  }
  const worn: WardrobeState['worn'] = {};
  for (const [cat, w] of Object.entries(raw.worn)) {
    if (!isObject(w)) continue;
    const slots: WardrobeState['worn'][string] = {};
    if (typeof w.hat === 'string') slots.hat = w.hat;
    if (typeof w.neck === 'string') slots.neck = w.neck;
    worn[cat] = slots;
  }
  return { owned: raw.owned.filter((id): id is string => typeof id === 'string'), worn };
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v !== '';

/**
 * Check the section about regulars and adopted cats. An entry that is damaged is dropped rather than refusing the whole save
 * (losing one regular is better than losing everything); only a section that is the wrong shape altogether is an error.
 */
function parseRegulars(raw: unknown, errors: string[]): RegularsState | null {
  if (!isObject(raw) || !Array.isArray(raw.regulars) || !Array.isArray(raw.adopted)) {
    errors.push('The save has no valid "regulars" section (the visitors the café knows, and its adopted cats).');
    return null;
  }
  const seen = new Set<string>();
  const regulars: RegularsState['regulars'] = [];
  for (const r of raw.regulars) {
    if (!isObject(r) || !isStr(r.id) || !isStr(r.name) || !isStr(r.kindId) || !isStr(r.coatId) || !isStr(r.favourite) || !isNum(r.visits) || !isNum(r.trust)) continue;
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    regulars.push({ id: r.id, name: r.name, kindId: r.kindId, coatId: r.coatId, favourite: r.favourite, visits: Math.max(0, Math.floor(r.visits)), trust: Math.max(0, r.trust) });
  }
  const adopted: RegularsState['adopted'] = [];
  for (const a of raw.adopted) {
    if (!isObject(a) || !isStr(a.id) || !isStr(a.name) || !isStr(a.kindId) || !isStr(a.coatId) || !isStr(a.favourite)) continue;
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    adopted.push({ id: a.id, name: a.name, kindId: a.kindId, coatId: a.coatId, favourite: a.favourite });
  }
  return { regulars, adopted };
}

/** Check the furniture section. Which pieces and slots are real is sorted out when the room is loaded (see Room.load). */
function parseRoom(raw: unknown, errors: string[]): RoomState | null {
  if (!isObject(raw) || !isObject(raw.owned) || !isObject(raw.placed)) {
    errors.push('The save has no valid "room" section (the café\'s furniture).');
    return null;
  }
  const owned: Record<string, number> = {};
  for (const [id, n] of Object.entries(raw.owned)) if (isNum(n)) owned[id] = Math.max(0, Math.floor(n));
  const placed: Record<string, string> = {};
  for (const [slot, id] of Object.entries(raw.placed)) if (typeof id === 'string') placed[slot] = id;
  return { owned, placed };
}

const CAT_NUMBERS = ['x', 'y', 'energy', 'friendship', 'hunger', 'happiness'] as const;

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
  const bowls = isObject(data.world) && isObject(data.world.bowls) ? data.world.bowls : null;
  if (!bowls || !isNum(bowls.food) || !isNum(bowls.water)) errors.push('The save has no valid "world" section (the food and water bowls).');
  if (errors.length || !bowls) return { ok: false, errors };

  const cats: Record<string, SavedCat> = {};
  for (const [id, c] of Object.entries(data.cats as Raw)) {
    if (!isObject(c)) {
      errors.push(`Cat "${id}" is not an object.`);
      continue;
    }
    const problems = CAT_NUMBERS.filter((k) => !isNum(c[k]));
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
      hunger: clamp01(c.hunger as number),
      happiness: clamp01(c.happiness as number),
    };
  }
  if (errors.length) return { ok: false, errors };

  const economy = parseEconomy((data.world as Raw).economy, errors);
  const room = parseRoom((data.world as Raw).room, errors);
  const regulars = parseRegulars((data.world as Raw).regulars, errors);
  const wardrobe = parseWardrobe((data.world as Raw).wardrobe, errors);
  if (errors.length || !economy || !room || !regulars || !wardrobe) return { ok: false, errors };

  return {
    ok: true,
    data: {
      version: currentVersion,
      savedAt: data.savedAt as number,
      cats,
      world: { bowls: { food: clamp01(bowls.food as number), water: clamp01(bowls.water as number) }, economy, room, regulars, wardrobe },
    },
    migratedFrom,
  };
}
