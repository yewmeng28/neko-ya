import { RECIPES, recipeFor, STATIONS, type StationId } from '../data/recipes';
import { Prep, type TapResult } from './Prep';

/** An order waiting in the kitchen, from one visiting cat. */
export interface Ticket {
  /** Which visitor ordered it (and will get the dish). */
  id: number;
  item: string;
  coatId: string;
  status: 'waiting' | 'cooking' | 'ready';
}

/** What a station is doing right now. */
export interface Job {
  ticketId: number;
  prep: Prep;
}

export type KitchenEvent = { type: 'ready'; station: StationId; ticketId: number; item: string };

/**
 * The kitchen: orders come in as tickets, each is made at its station (one dish at a time per station), and the
 * finished dish waits on the serving shelf until it is taken to the cat who ordered it. No timers and no failures:
 * orders wait for as long as it takes. Pure; the kitchen screen draws it and the café serves from it.
 */
export class Kitchen {
  tickets: Ticket[] = [];
  jobs: Record<StationId, Job | null> = { board: null, pot: null, kettle: null, iron: null };

  addTicket(id: number, item: string, coatId: string): void {
    recipeFor(item); // fail loudly on an item nobody can make
    if (this.tickets.some((t) => t.id === id)) return;
    this.tickets.push({ id, item, coatId, status: 'waiting' });
  }

  ticket(id: number): Ticket | undefined {
    return this.tickets.find((t) => t.id === id);
  }

  /** Begin making a ticket's dish. Fails (without changing anything) if it is already under way or its station is busy. */
  start(ticketId: number): { ok: true; station: StationId } | { ok: false; reason: 'unknown' | 'started' | 'busy' } {
    const t = this.ticket(ticketId);
    if (!t) return { ok: false, reason: 'unknown' };
    if (t.status !== 'waiting') return { ok: false, reason: 'started' };
    const recipe = recipeFor(t.item);
    if (this.jobs[recipe.station]) return { ok: false, reason: 'busy' };
    this.jobs[recipe.station] = { ticketId, prep: new Prep(recipe) };
    t.status = 'cooking';
    return { ok: true, station: recipe.station };
  }

  /** The oldest waiting ticket that belongs at this station, if any. */
  nextFor(station: StationId): Ticket | undefined {
    return this.tickets.find((t) => t.status === 'waiting' && recipeFor(t.item).station === station);
  }

  tap(station: StationId): { result: TapResult; events: KitchenEvent[] } {
    const job = this.jobs[station];
    if (!job) return { result: { counted: false, stepDone: false, sound: null }, events: [] };
    const result = job.prep.tap();
    return { result, events: this.finish(station) };
  }

  update(dtMs: number): KitchenEvent[] {
    const events: KitchenEvent[] = [];
    for (const s of STATIONS) {
      this.jobs[s.id]?.prep.update(dtMs);
      events.push(...this.finish(s.id));
    }
    return events;
  }

  /** If a station's dish is complete, move it to the shelf. */
  private finish(station: StationId): KitchenEvent[] {
    const job = this.jobs[station];
    if (!job || !job.prep.done) return [];
    this.jobs[station] = null;
    const t = this.ticket(job.ticketId);
    if (!t) return [];
    t.status = 'ready';
    return [{ type: 'ready', station, ticketId: t.id, item: t.item }];
  }

  /** Dishes on the serving shelf (made, not yet taken to their cat). */
  get shelf(): Ticket[] {
    return this.tickets.filter((t) => t.status === 'ready');
  }

  /** Orders that have not been started. */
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

/** Sanity: every recipe belongs to a real station. */
export const RECIPE_STATIONS_OK = RECIPES.every((r) => STATIONS.some((s) => s.id === r.station));
