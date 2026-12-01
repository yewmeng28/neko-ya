import type { FriendshipConfig } from '../tuning';

/** A cat's bond with the player, in "points". Five hearts, a fixed number of points each. Pure. */
export const MAX_HEARTS = 5;

/** A cat who has this much trust (and is the slow-blinking sort) does slow, loving blinks at you. */
export const SLOW_BLINK_TRUST = 0.3;

export interface Hearts {
  /** Whole hearts earned, 0..5. */
  hearts: number;
  /** 0..1 progress towards the next heart (0 when all five are earned). */
  progress: number;
}

export const maxPoints = (cfg: FriendshipConfig): number => MAX_HEARTS * cfg.pointsPerHeart;

export function heartsOf(points: number, cfg: FriendshipConfig): Hearts {
  const p = Math.min(Math.max(points, 0), maxPoints(cfg));
  const hearts = Math.floor(p / cfg.pointsPerHeart);
  return { hearts, progress: hearts >= MAX_HEARTS ? 0 : (p - hearts * cfg.pointsPerHeart) / cfg.pointsPerHeart };
}

/** Trust, 0..1: how far the bond has grown. A shy cat's reactions are driven by this. */
export function trustOf(points: number, cfg: FriendshipConfig): number {
  return Math.min(1, Math.max(0, points / maxPoints(cfg)));
}

/** A one-off gift of points (a favourite treat), capped at five hearts. */
export function addPoints(points: number, gift: number, cfg: FriendshipConfig): number {
  return Math.min(maxPoints(cfg), Math.max(0, points + gift));
}

/** Points after `dtMs` of petting at `intensity`. Petting below the minimum intensity earns nothing; capped at five hearts. */
export function addFriendship(points: number, intensity: number, dtMs: number, cfg: FriendshipConfig): number {
  if (intensity < cfg.minIntensity) return points;
  return Math.min(maxPoints(cfg), points + cfg.perSec * intensity * (dtMs / 1000));
}
