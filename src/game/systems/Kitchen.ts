import { RECIPES, recipeFor, STATIONS, stationOf, type StationId } from '../data/recipes';
import { Prep, type TapResult } from './Prep';

/** An order waiting in the kitchen, from one visiting cat. */
export interface Ticket {
  /** Which visitor ordered it (and will get the dish). */
  id: number;
  item: string;
  coatId: string;
  /**
   * `waiting`: the next stage is not started (a new order, or a dish half made, waiting for its next station);
   * `cooking`: under way at a station; `ready`: finished, on the serving shelf.
   */
  status: 'waiting' | 'cooking' | 'ready';
  /** Which stage of the recipe it is at (0 for a new order). A dish made at several stations moves on one stage at a time. */
  stage: number;
  /** How long it has waited for its next stage, in ms (staff only pick up an order that has waited a little). */
  waitedMs: number;
}

/** What a station is doing right now. */
export interface Job {
  ticketId: number;
  prep: Prep;
  /** Set when a staff cat is making it: it then finishes by itself after `totalMs`, and the player cannot tap it. */
  staff?: { catId: string; totalMs: number; remainingMs: number };
}

/** How far along a job is, 0..1, whoever is making it. */
export const jobProgress = (job: Job): number => (job.staff ? 1 - job.staff.remainingMs / job.staff.totalMs : job.prep.progress);

export type KitchenEvent =
  /** A dish is finished and on the shelf. */
  | { type: 'ready'; station: StationId; ticketId: number; item: string }
  /** One stage of a dish is done; it now waits for its next station. */
  | { type: 'stage'; station: StationId; ticketId: number; item: string; next: StationId }
  /** A timed tap step expired: repeated the previous step (e.g. milk) or restarted the stage (e.g. taiyaki). */
  | { type: 'expired'; station: StationId; ticketId: number; item: string; kind: 'repeat' | 'restart'; message: string };

/** What the kitchen cooks from: it asks what a dish is missing, and uses ingredients up. (The Economy is one.) */
export interface Pantry {
  missingFor(item: string): string | null;
  consume(item: string): boolean;
}

export type Jobs = Record<StationId, Job | null>;
export const emptyJobs = (): Jobs => ({ board: null, grill: null, pot: null, kettle: null, mixer: null, iron: null });

/**
 * The kitchen: orders come in as tickets, each is made at its station (one dish at a time per station), and the
 * finished dish waits on the serving shelf until it is taken to the cat who ordered it. A dish made of a combination of
 * preparations passes through several stations, one stage at a time. No timers and no failures: orders wait for as long as
 * it takes. A dish uses up its ingredients when its first stage is started (and cannot be started without them: it simply
 * waits for a restock). Pure; the kitchen screen draws it and the café serves from it.
 */
export class Kitchen {
  tickets: Ticket[] = [];
  jobs: Jobs = emptyJobs();

  /** `pantry` is optional: without one, ingredients are unlimited. */
  constructor(private readonly pantry?: Pantry) {}

  addTicket(id: number, item: string, coatId: string): void {
    recipeFor(item); // fail loudly on an item nobody can make
    if (this.tickets.some((t) => t.id === id)) return;
    this.tickets.push({ id, item, coatId, status: 'waiting', stage: 0, waitedMs: 0 });
  }

  /** The ingredient an order is held up for, if the pantry lacks it (only a new order needs ingredients: a half-made one has them). */
  missingFor(item: string, stage = 0): string | null {
    return stage === 0 ? (this.pantry?.missingFor(item) ?? null) : null;
  }

  ticket(id: number): Ticket | undefined {
    return this.tickets.find((t) => t.id === id);
  }

  /** The station a ticket needs next. */
  stationFor(t: Ticket): StationId {
    return stationOf(t.item, t.stage);
  }

  /** Begin the next stage of a ticket's dish. Fails (without changing anything) if it is under way or its station is busy. */
  start(ticketId: number): { ok: true; station: StationId } | { ok: false; reason: 'unknown' | 'started' | 'busy' } | { ok: false; reason: 'out-of-stock'; missing: string } {
    const t = this.ticket(ticketId);
    if (!t) return { ok: false, reason: 'unknown' };
    if (t.status !== 'waiting') return { ok: false, reason: 'started' };
    const station = this.stationFor(t);
    if (this.jobs[station]) return { ok: false, reason: 'busy' };
    const missing = this.missingFor(t.item, t.stage);
    if (missing) return { ok: false, reason: 'out-of-stock', missing };
    if (t.stage === 0) this.pantry?.consume(t.item);
    this.jobs[station] = { ticketId, prep: new Prep(recipeFor(t.item).stages[t.stage]) };
    t.status = 'cooking';
    return { ok: true, station };
  }

  /** The oldest waiting ticket whose next stage is at this station, if any. */
  nextFor(station: StationId): Ticket | undefined {
    return this.tickets.find((t) => t.status === 'waiting' && this.stationFor(t) === station);
  }

  /** What a player's tap, stir, swipe or press does at a station (nothing at all if a staff cat is on it, or it is idle). */
  private act(station: StationId, fn: (p: Prep) => TapResult): { result: TapResult; events: KitchenEvent[] } {
    const job = this.jobs[station];
    if (!job || job.staff) return { result: { counted: false, stepDone: false, sound: null }, events: [] };
    const result = fn(job.prep);
    return { result, events: this.finish(station) };
  }

  tap(station: StationId): { result: TapResult; events: KitchenEvent[] } {
    return this.act(station, (p) => p.tap());
  }

  /** A swipe across a station, up, down, left or right. */
  swipe(station: StationId, dir: 'up' | 'down' | 'left' | 'right'): { result: TapResult; events: KitchenEvent[] } {
    return this.act(station, (p) => p.swipe(dir));
  }

  /** The finger has gone round a station's middle by `angle` radians (stirring). */
  stir(station: StationId, angle: number): { result: TapResult; events: KitchenEvent[] } {
    return this.act(station, (p) => p.stir(angle));
  }

  /** The finger goes down on, or lifts from, a station (holding). Time is counted in `update` while it is down. */
  hold(station: StationId, down: boolean): void {
    const job = this.jobs[station];
    if (job && !job.staff) job.prep.press(down);
  }

  /** Lift every finger (the player left, or let go somewhere else). */
  releaseAll(): void {
    for (const s of STATIONS) this.hold(s.id, false);
  }

  update(dtMs: number): KitchenEvent[] {
    const events: KitchenEvent[] = [];
    for (const t of this.tickets) if (t.status === 'waiting') t.waitedMs += dtMs;
    for (const s of STATIONS) {
      const job = this.jobs[s.id];
      if (job?.staff) {
        job.staff.remainingMs -= dtMs;
      } else if (job) {
        const exp = job.prep.update(dtMs);
        if (exp) {
          const t = this.ticket(job.ticketId);
          events.push({ type: 'expired', station: s.id, ticketId: job.ticketId, item: t?.item ?? '', kind: exp.kind, message: exp.message });
        }
      }
      events.push(...this.finish(s.id));
    }
    return events;
  }

  /** If a station's stage is complete, the dish moves on: to the shelf if that was its last stage, otherwise to wait for its next station. */
  private finish(station: StationId): KitchenEvent[] {
    const job = this.jobs[station];
    if (!job || (job.staff ? job.staff.remainingMs > 0 : !job.prep.done)) return [];
    this.jobs[station] = null;
    const t = this.ticket(job.ticketId);
    if (!t) return [];
    if (t.stage + 1 < recipeFor(t.item).stages.length) {
      t.stage++;
      t.status = 'waiting';
      t.waitedMs = 0; // the player gets a moment to take it to the next station before staff do
      return [{ type: 'stage', station, ticketId: t.id, item: t.item, next: this.stationFor(t) }];
    }
    t.status = 'ready';
    return [{ type: 'ready', station, ticketId: t.id, item: t.item }];
  }

  /** Is this staff cat making a dish right now? */
  staffBusy(catId: string): boolean {
    return STATIONS.some((s) => this.jobs[s.id]?.staff?.catId === catId);
  }

  /**
   * A staff cat takes up the oldest order whose next stage is at a free station of hers, once it has waited `noticeMs`
   * (so the player can always get there first). A dish with several stages takes her `totalMs` in all, shared between them.
   * Returns the order, or null.
   */
  staffTake(catId: string, stations: StationId[], totalMs: number, noticeMs: number): Ticket | null {
    if (this.staffBusy(catId)) return null;
    const ticket = this.tickets.find((t) => {
      if (t.status !== 'waiting' || t.waitedMs < noticeMs) return false;
      const station = this.stationFor(t);
      return stations.includes(station) && !this.jobs[station] && !this.missingFor(t.item, t.stage);
    });
    if (!ticket) return null;
    const recipe = recipeFor(ticket.item);
    const station = this.stationFor(ticket);
    if (ticket.stage === 0) this.pantry?.consume(ticket.item);
    const stageMs = totalMs / recipe.stages.length;
    this.jobs[station] = { ticketId: ticket.id, prep: new Prep(recipe.stages[ticket.stage]), staff: { catId, totalMs: stageMs, remainingMs: stageMs } };
    ticket.status = 'cooking';
    return ticket;
  }

  /** Dishes on the serving shelf (made, not yet taken to their cat). */
  get shelf(): Ticket[] {
    return this.tickets.filter((t) => t.status === 'ready');
  }

  /** Orders that are not under way (new, or waiting for their next station). */
  get waiting(): Ticket[] {
    return this.tickets.filter((t) => t.status === 'waiting');
  }

  /** Is this visitor's dish ready on the shelf? */
  hasDishFor(ticketId: number): boolean {
    return this.ticket(ticketId)?.status === 'ready';
  }

  /** Take a visitor's dish off the shelf (the order is complete). False if it is not ready. */
  serve(ticketId: number): boolean {
    if (!this.hasDishFor(ticketId)) return false;
    this.tickets = this.tickets.filter((t) => t.id !== ticketId);
    return true;
  }

  /** Forget an order (its cat is gone). Also frees the station if it was being made. */
  cancel(ticketId: number): void {
    this.tickets = this.tickets.filter((t) => t.id !== ticketId);
    for (const s of STATIONS) if (this.jobs[s.id]?.ticketId === ticketId) this.jobs[s.id] = null;
  }
}

/** Sanity: every stage of every recipe belongs to a real station. */
export const RECIPE_STATIONS_OK = RECIPES.every((r) => r.stages.every((st) => STATIONS.some((s) => s.id === st.station)));
