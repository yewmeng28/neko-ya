/**
 * Neko-ya's save, as a SaveAdapter for the generic cloud sync (src/cloud/saveSync.ts), and for exporting and importing a
 * save file. The save itself, its versions and its migrations live in src/game/save; this is only the glue, so a cloud save
 * gets the same validation, plain-language errors and version upgrades as one loaded from the device.
 */
import { heartsOf } from '../game/systems/Friendship';
import { catDef } from '../game/data/cats';
import { TUNING } from '../game/tuning';
import { levelOf } from '../game/systems/Economy';
import { defaultRoom } from '../game/systems/Room';
import { applySave, snapshotSave } from '../game/save/Persistence';
import { defaultPosition } from '../game/save';
import { parseSave, SAVE_VERSION, type ParseResult, type SaveData } from '../game/save/SaveSchema';
import type { SaveAdapter } from './saveSync';

/**
 * The save version recorded with every cloud save (the `schema_version` column), so which version of the game wrote a row can be
 * told at a glance. Always the game's current save version.
 */
export const CLOUD_SCHEMA_VERSION = SAVE_VERSION;

/** The id this game is registered under in the shared Supabase project (see supabase/migrations). */
export const APP_ID = 'neko-ya' as const;

/** Cats with any friendship at all: the progress a player would be sad to lose. */
const befriended = (d: SaveData) => Object.entries(d.cats).filter(([, c]) => c.friendship > 0);

/** What furniture the café owns and where it stands, as one comparable line. */
const roomLine = (d: SaveData): string =>
  JSON.stringify([Object.entries(d.world.room.owned).sort(), Object.entries(d.world.room.placed).sort()]);

/** The café has been run a little: it has experience, something bought, or furniture beyond what it began with. */
const hasRunCafe = (d: SaveData) =>
  d.world.economy.xp > 0 ||
  d.world.regulars.regulars.length > 0 ||
  d.world.regulars.adopted.length > 0 ||
  d.world.wardrobe.owned.length > 0 ||
  d.world.economy.upgrades.length > 0 ||
  roomLine(d) !== roomLine({ ...d, world: { ...d.world, room: defaultRoom() } });

const heartsLine = (id: string, friendship: number): string => {
  let name = id;
  try {
    name = catDef(id).name;
  } catch {
    /* a cat from a newer version of the game: show its id */
  }
  return `${name} ${heartsOf(friendship, TUNING.friendship).hearts}/5`;
};

export function gameSaveAdapter(): SaveAdapter<SaveData> {
  return {
    read: () => snapshotSave(),
    write: (d) => applySave(d, defaultPosition),
    // A fresh install has made no friends yet, so the cloud copy can simply win.
    isEmpty: (d) => befriended(d).length === 0 && !hasRunCafe(d),
    // Only real progress counts as "changed". Position, hunger and the rest drift every second and mean
    // nothing on another phone; syncing on them would rewrite the cloud save constantly.
    // Fish and stock change with every dish and are not progress by themselves; experience and upgrades are.
    fingerprint: (d) =>
      [
        ...befriended(d).map(([id, c]) => `${id}=${c.friendship.toFixed(1)}`).sort(),
        `xp=${Math.floor(d.world.economy.xp)}`,
        `up=${[...d.world.economy.upgrades].sort().join(',')}`,
        `room=${roomLine(d)}`,
        `wardrobe=${[...d.world.wardrobe.owned].sort().join(',')}`,
        `adopted=${d.world.regulars.adopted.map((a) => a.id).sort().join(',')}`,
      ].join(';'),
    summary: (d) => {
      const list = befriended(d);
      const cats = list.length ? list.map(([id, c]) => heartsLine(id, c.friendship)).join(' · ') : 'no friendships yet';
      return hasRunCafe(d) ? `café level ${levelOf(d.world.economy.xp)} · ${cats}` : cats;
    },
    // The same checks and migrations as loading from the device; null for anything this version cannot read.
    parse: (raw) => {
      const r = parseSave(raw);
      return r.ok ? r.data : null;
    },
  };
}

/** The save as a downloadable JSON file's text. */
export const exportSaveText = (d: SaveData): string => JSON.stringify(d, null, 1);

/** Read a save file's text back, with plain-language errors if it is not a valid Neko-ya save. */
export function importSaveText(text: string): ParseResult {
  try {
    return parseSave(JSON.parse(text));
  } catch {
    return { ok: false, errors: ['That file is not valid JSON.'] };
  }
}
