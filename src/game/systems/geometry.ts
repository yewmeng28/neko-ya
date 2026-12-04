import type { Rect } from './hit';

export function pointInRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/** True when the segment (x0,y0)-(x1,y1) touches the rectangle (Liang-Barsky clipping). */
export function segmentIntersectsRect(x0: number, y0: number, x1: number, y1: number, r: Rect): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0; // parallel to this edge: inside only if on the inner side
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return (
    clip(-dx, x0 - r.x) &&
    clip(dx, r.x + r.w - x0) &&
    clip(-dy, y0 - r.y) &&
    clip(dy, r.y + r.h - y0)
  );
}

/**
 * The nearest spot just outside a rectangle for a point that is inside it (a cat standing where furniture has just been
 * placed steps out the short way). A point already outside is returned unchanged.
 */
export function escapeRect(x: number, y: number, r: Rect, margin = 2): { x: number; y: number } {
  if (!pointInRect(r, x, y)) return { x, y };
  const left = x - r.x;
  const right = r.x + r.w - x;
  const up = y - r.y;
  const down = r.y + r.h - y;
  const m = Math.min(left, right, up, down);
  if (m === left) return { x: r.x - margin, y };
  if (m === right) return { x: r.x + r.w + margin, y };
  if (m === up) return { x, y: r.y - margin };
  return { x, y: r.y + r.h + margin };
}

/**
 * Where a cat that may be standing inside furniture should be: where it is if that is clear, otherwise the nearest clear spot on the
 * walkable floor, or `fallback` if there is none. Pure.
 */
export function clearSpotFor(
  p: { x: number; y: number },
  obstacles: Rect[],
  bounds: Rect,
  fallback: { x: number; y: number },
): { x: number; y: number } {
  let cur = { ...p };
  for (let i = 0; i < 6; i++) {
    const inside = obstacles.find((o) => pointInRect(o, cur.x, cur.y));
    if (!inside) return pointInRect(bounds, cur.x, cur.y) ? cur : fallback;
    cur = escapeRect(cur.x, cur.y, inside);
  }
  return fallback;
}
