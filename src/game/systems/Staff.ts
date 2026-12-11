import { STAFF, type StaffRole } from '../data/staff';
import { catDef } from '../data/cats';
import { TUNING, type StaffConfig } from '../tuning';
import { heartsOf } from './Friendship';
import type { Kitchen, Ticket } from './Kitchen';

/** How good a worker a cat is, from how much she trusts the player. */
export type StaffLevel = 'none' | 'trial' | 'skilled';

export function levelFor(hearts: number, role: Pick<StaffRole, 'trialHearts' | 'skilledHearts'>): StaffLevel {
  return hearts >= role.skilledHearts ? 'skilled' : hearts >= role.trialHearts ? 'trial' : 'none';
}

/** How long one dish takes her. */
export const dishMs = (level: StaffLevel, cfg: StaffConfig): number => (level === 'skilled' ? cfg.skilledDishMs : cfg.trialDishMs);

/** How long a ready dish waits before a runner delivers it. */
export const runnerMs = (level: StaffLevel, cfg: StaffConfig): number => (level === 'skilled' ? cfg.runnerSkilledMs : cfg.runnerTrialMs);

/** Mood bonus a host gives arriving visitors (shy visitors get extra comfort; training improves it). */
export function hostBonus(level: StaffLevel, cfg: StaffConfig, isShy = false, speedFactor = 1): number {
  const base = level === 'skilled' ? cfg.hostSkilledBonus : level === 'trial' ? cfg.hostTrialBonus : 0;
  if (base <= 0) return 0;
  const boost = speedFactor > 0 ? 1 / speedFactor : 1;
  return (base + (isShy ? cfg.hostShyBonus : 0)) * boost;
}

export type DutyReason = 'working' | 'not-yet' | 'tired' | 'hungry';

export interface Duty {
  level: StaffLevel;
  /** She will take up new orders. (She always finishes a dish she has started.) */
  onDuty: boolean;
  reason: DutyReason;
}

/**
 * Whether a cat is up to working right now. A cat who trusts the player enough works until she is tired or hungry,
 * rests or eats, then returns once she has recovered further than she needed to stop (so she does not flicker on and
 * off at the boundary). Looking after her is part of the game, never a punishment.
 */
export class StaffDuty {
  private resting: 'tired' | 'hungry' | null = null;

  constructor(
    private readonly role: StaffRole,
    private readonly cfg: StaffConfig = TUNING.staff,
  ) {}

  update(hearts: number, energy: number, hunger: number): Duty {
    const level = levelFor(hearts, this.role);
    if (level === 'none') {
      this.resting = null;
      return { level, onDuty: false, reason: 'not-yet' };
    }
    const c = this.cfg;
    if (this.resting === null) {
      if (energy < c.tiredBelow) this.resting = 'tired';
      else if (hunger > c.hungryAbove) this.resting = 'hungry';
    } else if (energy >= c.restedAt && hunger <= c.fedAt) {
      this.resting = null;
    } else if (this.resting === 'tired' && hunger > c.hungryAbove && energy >= c.restedAt) {
      this.resting = 'hungry';
    } else if (this.resting === 'hungry' && energy < c.tiredBelow) {
      this.resting = 'tired';
    }
    return this.resting ? { level, onDuty: false, reason: this.resting } : { level, onDuty: true, reason: 'working' };
  }
}

/** What a cat in the café is told to do this frame. */
export interface StaffDirective {
  /** Stand at the post (she is working, or has a dish in hand). */
  atPost: boolean;
  /** She needs a rest: nap rather than wander. */
  rest: boolean;
}

/** What the system needs to know about one cat each frame. */
export interface StaffCat {
  friendship: number;
  energy: number;
  hunger: number;
}

/**
 * All the café's staff. Each frame it decides who is on duty, and puts a waiting order into the hands of anyone on duty
 * who is standing at her post with nothing in hand. The scene walks the cat to her post and draws her; the dish itself is
 * made by the Kitchen (a timed job). Pure.
 */
export class StaffSystem {
  private readonly duties = new Map<string, StaffDuty>();
  private readonly lastDuty = new Map<string, Duty>();
  /** Cats who are standing at their post right now (reported by the scene). */
  private readonly present = new Set<string>();
  /** Per-runner timer accumulating while a ready dish waits on the serving shelf. */
  private readonly runnerTimer = new Map<string, number>();

  constructor(
    private readonly cfg: StaffConfig = TUNING.staff,
    /** How much a cat's training speeds her work (1 = none, below 1 = quicker). */
    private readonly speedFactor: (catId: string) => number = () => 1,
  ) {}

  setAtPost(catId: string, at: boolean): void {
    if (at) this.present.add(catId);
    else {
      this.present.delete(catId);
      this.runnerTimer.delete(catId);
    }
  }

  /** The last duty worked out for a cat (what the kitchen screen shows). */
  duty(catId: string): Duty | undefined {
    return this.lastDuty.get(catId);
  }

  /** Mood bonus from any host currently on duty and standing at their post. */
  hostMoodBonus(isShy = false): number {
    let total = 0;
    for (const role of STAFF) {
      if (role.kind !== 'host' || !this.present.has(role.catId)) continue;
      const d = this.lastDuty.get(role.catId);
      if (d?.onDuty) total += hostBonus(d.level, this.cfg, isShy, this.speedFactor(role.catId));
    }
    return total;
  }

  update(
    kitchen: Kitchen,
    cats: Record<string, StaffCat | undefined>,
    dt = 0,
    waitingVisitorIds: number[] = [],
  ): { directives: Record<string, StaffDirective>; started: { catId: string; ticket: Ticket }[]; deliveries: { catId: string; visitorId: number }[] } {
    const directives: Record<string, StaffDirective> = {};
    const started: { catId: string; ticket: Ticket }[] = [];
    const deliveries: { catId: string; visitorId: number }[] = [];
    for (const role of STAFF) {
      const cat = cats[role.catId];
      if (!cat) continue;
      let duty = this.duties.get(role.catId);
      if (!duty) this.duties.set(role.catId, (duty = new StaffDuty(role, this.cfg)));
      const d = duty.update(heartsOf(cat.friendship, TUNING.friendship).hearts, cat.energy, cat.hunger);
      this.lastDuty.set(role.catId, d);
      if (role.kind === 'kitchen') {
        const busy = kitchen.staffBusy(role.catId);
        if (d.onDuty && !busy && this.present.has(role.catId)) {
          const ticket = kitchen.staffTake(role.catId, role.stations, dishMs(d.level, this.cfg) * this.speedFactor(role.catId), this.cfg.noticeMs);
          if (ticket) started.push({ catId: role.catId, ticket });
        }
        directives[role.catId] = { atPost: d.onDuty || kitchen.staffBusy(role.catId), rest: d.reason === 'tired' };
      } else if (role.kind === 'runner') {
        const readyId = d.onDuty && this.present.has(role.catId) ? waitingVisitorIds.find((id) => kitchen.hasDishFor(id)) : undefined;
        if (readyId !== undefined && dt > 0) {
          const next = (this.runnerTimer.get(role.catId) ?? 0) + dt;
          const need = runnerMs(d.level, this.cfg) * this.speedFactor(role.catId);
          if (next >= need) {
            deliveries.push({ catId: role.catId, visitorId: readyId });
            this.runnerTimer.set(role.catId, 0);
          } else {
            this.runnerTimer.set(role.catId, next);
          }
        } else {
          this.runnerTimer.set(role.catId, 0);
        }
        directives[role.catId] = { atPost: d.onDuty, rest: d.reason === 'tired' };
      } else {
        directives[role.catId] = { atPost: d.onDuty, rest: d.reason === 'tired' };
      }
    }
    return { directives, started, deliveries };
  }
}

/** One line for the kitchen screen: what a staff cat is doing, or what she needs. */
export function dutyLabel(role: StaffRole, duty: Duty | undefined): string {
  const name = catDef(role.catId).name;
  if (!duty) return `${name}: ${role.role.toLowerCase()}`;
  switch (duty.reason) {
    case 'not-yet':
      return `${name} could be your ${role.role.toLowerCase()} at ${role.trialHearts} hearts`;
    case 'tired':
      return `${name} is resting`;
    case 'hungry':
      return `${name} would like a bite to eat`;
    default:
      return `${name}: ${role.role.toLowerCase()} (${duty.level})`;
  }
}

