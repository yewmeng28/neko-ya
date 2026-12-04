import type { Seat } from '../data/cafeLayout';
import { COATS, VISITOR_KINDS, type VisitorKind } from '../data/visitors';
import { visitorLimit } from './Economy';
import type { VisitorConfig } from '../tuning';
import { pickWeighted } from './Autonomy';

type Rng = () => number;

/** A visitor about to walk in: who they are, what they will order, and where they will sit. */
export interface Arrival {
  kind: VisitorKind;
  coatId: string;
  seat: Seat;
  order: string;
}

/**
 * Pick a free seat that suits a kind: their best-liked quality first, a little randomness to break ties, and any
 * free seat rather than none. Returns null when every seat is taken.
 */
export function chooseSeat(seats: Seat[], taken: ReadonlySet<string>, kind: VisitorKind, rng: Rng): Seat | null {
  const free = seats.filter((s) => !taken.has(s.id));
  if (free.length === 0) return null;
  const score = (s: Seat) => {
    const i = kind.likes.findIndex((t) => s.tags.includes(t));
    return (i < 0 ? 0 : kind.likes.length - i) + rng() * 0.5;
  };
  return free.reduce((best, s) => (score(s) > score(best) ? s : best));
}

/** Pick what a kind orders, weighted by how much they want each item. */
export function chooseOrder(kind: VisitorKind, rng: Rng): string {
  const ids = Object.keys(kind.orders);
  return ids[pickWeighted(ids.map((id) => kind.orders[id]), rng())];
}

/**
 * Decides when the next visiting cat turns up, and who. Pure: it counts time, and hands back an Arrival when one is
 * due. It never spawns when the café is full, so visitors always have a seat, and never two at the same moment. How many
 * may be in at once, and which kinds turn up, grow with the café's level.
 */
export class VisitorSpawner {
  private timeMs: number;

  constructor(
    private readonly cfg: VisitorConfig,
    /** The seats there are right now (they change as furniture is placed), or a fixed list. */
    private readonly seats: Seat[] | (() => Seat[]),
    private readonly rng: Rng = Math.random,
  ) {
    this.timeMs = cfg.firstMs;
  }

  update(dtMs: number, active: number, taken: ReadonlySet<string>, level = 99): Arrival | null {
    this.timeMs -= dtMs;
    if (this.timeMs > 0) return null;
    if (active >= Math.min(this.cfg.maxVisitors, visitorLimit(level))) {
      this.timeMs = 1000; // the café is busy: look again shortly
      return null;
    }
    const kinds = VISITOR_KINDS.filter((k) => k.minLevel <= level);
    const kind = kinds[pickWeighted(kinds.map((k) => k.weight), this.rng())];
    const seat = chooseSeat(typeof this.seats === 'function' ? this.seats() : this.seats, taken, kind, this.rng);
    if (!seat) {
      this.timeMs = 1000;
      return null;
    }
    this.timeMs = this.cfg.gapMs[0] + (this.cfg.gapMs[1] - this.cfg.gapMs[0]) * this.rng();
    const coat = COATS[Math.min(COATS.length - 1, Math.floor(this.rng() * COATS.length))];
    return { kind, coatId: coat.id, seat, order: chooseOrder(kind, this.rng) };
  }
}
