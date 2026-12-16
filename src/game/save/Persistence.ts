import { OBSTACLES, WALK_BOUNDS } from '../data/cafeLayout';
import { allCatStates, setCatState } from '../state/catState';
import { economy, setEconomy } from '../state/economyState';
import { room, setRoom, syncObstacles } from '../state/roomState';
import { regulars, setRegulars } from '../state/regularsState';
import { setWardrobe, wardrobe } from '../state/wardrobeState';
import { getBowls, setBowls } from '../state/worldState';
import { pointInRect } from '../systems/geometry';
import { emptySave, parseSave, SAVE_VERSION, type SaveData } from './SaveSchema';
import type { KeyValueStore } from './stores';

const SAVE_KEY = 'save';

/** A saved position must still be somewhere a cat can stand (the café layout may change between versions). */
const walkable = (x: number, y: number): boolean =>
  pointInRect(WALK_BOUNDS, x, y) && !OBSTACLES.some((o) => pointInRect(o, x, y));

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** The current cat state, as a save. */
export function snapshotSave(now = Date.now()): SaveData {
  const save = emptySave(now);
  for (const [id, s] of allCatStates()) {
    // Rounded, so tiny continuous drifts (energy ticking down) are not mistaken for changes worth writing.
    save.cats[id] = {
      x: Math.round(s.x),
      y: Math.round(s.y),
      facing: s.facing,
      energy: round2(s.energy),
      friendship: round2(s.friendship),
      hunger: round2(s.hunger),
      happiness: round2(s.happiness),
    };
  }
  const bowls = getBowls();
  save.world = { bowls: { food: round2(bowls.food), water: round2(bowls.water) }, economy: economy.snapshot(), room: room.snapshot(), regulars: regulars.snapshot(), wardrobe: wardrobe.snapshot() };
  return save;
}

/** Put a save into the live cat state. Cats whose saved position is no longer valid start from their default. */
export function applySave(save: SaveData, defaultsFor: (catId: string) => { x: number; y: number }): void {
  setRegulars(save.world.regulars); // first of all: an adopted cat must exist before its saved state can be applied
  setWardrobe(save.world.wardrobe);
  setRoom(save.world.room); // then where the furniture stands, which decides where a cat may be
  for (const [id, c] of Object.entries(save.cats)) {
    const spot = walkable(c.x, c.y) ? { x: c.x, y: c.y } : defaultsFor(id);
    setCatState(id, { ...spot, facing: c.facing, energy: c.energy, friendship: c.friendship, hunger: c.hunger, happiness: c.happiness, comfort: 0 });
  }
  setBowls(save.world.bowls);
  setEconomy(save.world.economy);
  syncObstacles(); // the expansions bought (in the economy) decide which furniture spots exist, so the cats' obstacles are worked out again
}

/** What counts as "changed": everything but the timestamp. */
const fingerprint = (s: SaveData): string => JSON.stringify({ cats: s.cats, world: s.world });

export type SaveStatus = 'fresh' | 'loaded' | 'migrated' | 'unreadable' | 'storage-error';

/**
 * Loads the save at start-up and keeps it up to date.
 *
 * Saving is automatic and cheap: every few seconds, and whenever the page is hidden or closed, the cat
 * state is snapshotted and written, but only if it changed. Nothing here can stop the game from starting:
 * a missing, corrupt or unreadable save (or storage that hangs, as iOS private browsing sometimes does)
 * just means starting fresh, and the reason is kept for the debug overlay.
 */
export class Persistence {
  status: SaveStatus = 'fresh';
  lastError: string | null = null;
  lastSavedAt: number | null = null;

  private lastJson = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly store: KeyValueStore,
    private readonly defaultsFor: (catId: string) => { x: number; y: number },
    private readonly now: () => number = Date.now,
  ) {}

  /** Load the save into the cat state. Never throws, and gives up on a hung store after `timeoutMs`. */
  async init(timeoutMs = 3000): Promise<void> {
    try {
      const raw = await Promise.race([
        this.store.get(SAVE_KEY),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Storage did not respond')), timeoutMs)),
      ]);
      if (raw === undefined) {
        this.status = 'fresh';
      } else {
        const parsed = parseSave(raw);
        if (parsed.ok) {
          applySave(parsed.data, this.defaultsFor);
          this.status = parsed.migratedFrom ? 'migrated' : 'loaded';
          this.lastSavedAt = parsed.data.savedAt;
        } else {
          this.status = 'unreadable';
          this.lastError = parsed.errors.join(' ');
        }
      }
    } catch (e) {
      this.status = 'storage-error';
      this.lastError = e instanceof Error ? e.message : String(e);
    }
    // What is now in memory is what is on disk (or there is nothing to write yet).
    this.lastJson = fingerprint(snapshotSave(0));
  }

  /** Write the save if anything changed since the last write. Never throws. */
  async flush(): Promise<void> {
    const snapshot = snapshotSave(this.now());
    const json = fingerprint(snapshot);
    if (json === this.lastJson || Object.keys(snapshot.cats).length === 0) return;
    try {
      await this.store.set(SAVE_KEY, snapshot);
      this.lastJson = json;
      this.lastSavedAt = snapshot.savedAt;
      if (this.status === 'storage-error') this.status = 'loaded';
    } catch (e) {
      this.status = 'storage-error';
      this.lastError = e instanceof Error ? e.message : String(e);
    }
  }

  /** Start autosaving: on a timer, and when the page is hidden or closed. */
  start(win: Window = window, doc: Document = document, intervalMs = 10_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.flush(), intervalMs);
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) void this.flush();
    });
    // iOS Safari may not fire visibilitychange when a tab is closed, but does fire pagehide.
    win.addEventListener('pagehide', () => void this.flush());
  }

  /** Delete the save (for a future "reset game"). The next flush writes a fresh one. */
  async reset(): Promise<void> {
    await this.store.delete(SAVE_KEY);
    this.lastJson = '';
    this.status = 'fresh';
    this.lastError = null;
  }

  debugInfo(): string {
    const when = this.lastSavedAt ? `${Math.max(0, Math.round((this.now() - this.lastSavedAt) / 1000))}s ago` : 'never';
    return `save ${this.status} v${SAVE_VERSION} · written ${when}${this.lastError ? ' · ' + this.lastError : ''}`;
  }
}
