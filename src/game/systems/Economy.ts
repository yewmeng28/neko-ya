import { BASE_STOCK_CAP, ingredient, startingStock } from '../data/ingredients';
import { recipeFor } from '../data/recipes';
import { UPGRADES, upgrade, type Upgrade } from '../data/upgrades';
import { VISITOR_KINDS } from '../data/visitors';
import { MENU } from '../data/menu';
import { TUNING, type EconomyConfig } from '../tuning';

/** Everything the player has: fish, experience, what is on the pantry shelves, and what has been bought. Plain data (it is saved). */
export interface EconomyState {
  fish: number;
  xp: number;
  stock: Record<string, number>;
  upgrades: string[];
}

export const freshEconomy = (): EconomyState => ({ fish: 0, xp: 0, stock: startingStock(), upgrades: [] });

export type BuyResult =
  | { ok: true; bought: number; paid: number; free: boolean }
  | { ok: false; reason: 'full' | 'poor' | 'unknown' };

export type UpgradeResult = { ok: true } | { ok: false; reason: 'owned' | 'poor' | 'level' | 'requires' | 'unknown' };

/** The café's level for an amount of experience, from 1. */
export function levelOf(xp: number, cfg: EconomyConfig = TUNING.economy): number {
  let level = 1;
  for (let i = 1; i < cfg.levelXp.length; i++) if (xp >= cfg.levelXp[i]) level = i + 1;
  return level;
}

/** How many visitors may be in the café at once at a level. */
export function visitorLimit(level: number, cfg: EconomyConfig = TUNING.economy, expansionBonus = 0): number {
  return cfg.visitorsByLevel[Math.min(Math.max(level, 1), cfg.visitorsByLevel.length) - 1] + expansionBonus;
}

/** What becoming this level brings, in words (for the level-up message). Empty if nothing new. */
export function unlocksAt(level: number, cfg: EconomyConfig = TUNING.economy): string[] {
  const out: string[] = [];
  for (const k of VISITOR_KINDS) if (k.minLevel === level) out.push(`${k.name}s may visit`);
  for (const m of MENU) if (m.minLevel === level && level > 1) out.push(`${m.name} on the menu`);
  if (level > 1 && visitorLimit(level, cfg) > visitorLimit(level - 1, cfg)) out.push(`room for ${visitorLimit(level, cfg)} cats`);
  for (const u of UPGRADES) if (u.minLevel === level && level > 1) out.push(`${u.name} for sale`);
  return out;
}

/**
 * The player's purse and pantry. Earning, spending, using ingredients and levelling up all happen here, and only here.
 * Pure. Nothing it does can leave the café stuck: if the pantry is bare and the purse empty, one portion is free.
 */
export class Economy {
  constructor(
    public state: EconomyState = freshEconomy(),
    private readonly cfg: EconomyConfig = TUNING.economy,
  ) {}

  get fish(): number {
    return this.state.fish;
  }

  get level(): number {
    return levelOf(this.state.xp, this.cfg);
  }

  /** Progress through the current level, 0..1 (1 at the top level). */
  get levelProgress(): number {
    const lv = this.level;
    const xp = this.cfg.levelXp;
    if (lv >= xp.length) return 1;
    return (this.state.xp - xp[lv - 1]) / (xp[lv] - xp[lv - 1]);
  }

  earn(fish: number): void {
    this.state.fish += Math.max(0, Math.floor(fish));
  }

  /** Add experience. Returns the new level if it went up. */
  addXp(xp: number): number | null {
    const before = this.level;
    this.state.xp += Math.max(0, xp);
    return this.level > before ? this.level : null;
  }

  /** Experience for serving a visitor who ended up this content (0..1). */
  xpForServing(mood: number): number {
    return Math.round(this.cfg.xpServe + this.cfg.xpMood * Math.min(1, Math.max(0, mood)));
  }

  // --- the pantry ---

  stockOf(id: string): number {
    return this.state.stock[id] ?? 0;
  }

  /** The most of one ingredient the shelves hold: the base, plus every shelf upgrade bought. */
  get stockCap(): number {
    return BASE_STOCK_CAP + this.owned().reduce((n, u) => n + (u.effect.type === 'pantry-cap' ? u.effect.bonus : 0), 0);
  }

  /** The first ingredient a dish needs that is not on the shelves, or null if it can be made. */
  missingFor(item: string): string | null {
    const need = new Map<string, number>();
    for (const id of recipeFor(item).uses) need.set(id, (need.get(id) ?? 0) + 1);
    for (const [id, n] of need) if (this.stockOf(id) < n) return id;
    return null;
  }

  /** Use up a dish's ingredients. False (changing nothing) if something is missing. */
  consume(item: string): boolean {
    if (this.missingFor(item)) return false;
    for (const id of recipeFor(item).uses) this.state.stock[id] = this.stockOf(id) - 1;
    return true;
  }

  /**
   * Restock one ingredient: its price in fish buys its portions (never beyond what the shelves hold). If the pantry
   * is completely out of it and the purse cannot cover the price, one portion is given free, so the café never gets stuck.
   */
  buy(id: string): BuyResult {
    let ing;
    try {
      ing = ingredient(id);
    } catch {
      return { ok: false, reason: 'unknown' };
    }
    const have = this.stockOf(id);
    const room = this.stockCap - have;
    if (room <= 0) return { ok: false, reason: 'full' };
    if (this.state.fish >= ing.price) {
      const bought = Math.min(ing.portions, room);
      this.state.fish -= ing.price;
      this.state.stock[id] = have + bought;
      return { ok: true, bought, paid: ing.price, free: false };
    }
    if (have === 0) {
      this.state.stock[id] = 1;
      return { ok: true, bought: 1, paid: 0, free: true };
    }
    return { ok: false, reason: 'poor' };
  }

  // --- upgrades ---

  owned(): Upgrade[] {
    return this.state.upgrades.flatMap((id) => (UPGRADES.some((u) => u.id === id) ? [upgrade(id)] : []));
  }

  has(id: string): boolean {
    return this.state.upgrades.includes(id);
  }

  /** Can this be bought right now, and if not, why not. */
  canBuyUpgrade(id: string): UpgradeResult {
    let u: Upgrade;
    try {
      u = upgrade(id);
    } catch {
      return { ok: false, reason: 'unknown' };
    }
    if (this.has(id)) return { ok: false, reason: 'owned' };
    if (u.requires && !this.has(u.requires)) return { ok: false, reason: 'requires' };
    if (this.level < u.minLevel) return { ok: false, reason: 'level' };
    if (this.state.fish < u.cost) return { ok: false, reason: 'poor' };
    return { ok: true };
  }

  buyUpgrade(id: string): UpgradeResult {
    const r = this.canBuyUpgrade(id);
    if (!r.ok) return r;
    this.state.fish -= upgrade(id).cost;
    this.state.upgrades.push(id);
    return r;
  }

  /** How much a cat's training speeds her work: the product of every training bought for her (1 = none). */
  trainingFactor(catId: string): number {
    return this.owned().reduce((f, u) => (u.effect.type === 'training' && u.effect.catId === catId ? f * u.effect.factor : f), 1);
  }

  // --- expansions ---

  /** The expansions bought so far (ids of the upgrades that grow the café). */
  get expansions(): ReadonlySet<string> {
    return new Set(this.owned().filter((u) => u.effect.type === 'expansion').map((u) => u.id));
  }

  /** How many more guests may be in at once, and how many more residents may live here, from every expansion bought. */
  get extraVisitors(): number {
    return this.owned().reduce((n, u) => n + (u.effect.type === 'expansion' ? u.effect.visitors : 0), 0);
  }

  get extraResidents(): number {
    return this.owned().reduce((n, u) => n + (u.effect.type === 'expansion' ? u.effect.residents : 0), 0);
  }

  /** A copy of the state, to save. */
  snapshot(): EconomyState {
    return { fish: this.state.fish, xp: this.state.xp, stock: { ...this.state.stock }, upgrades: [...this.state.upgrades] };
  }
}
