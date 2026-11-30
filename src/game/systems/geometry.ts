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
