/**
 * Where to point the camera when zooming into a cat. A zoomed camera sees only a (w/zoom x h/zoom)
 * window of the world, so the centre is clamped to keep that window inside the world: no empty
 * border at the edges, even for a cat standing close to a wall.
 */
export function clampPan(
  x: number,
  y: number,
  zoom: number,
  worldW: number,
  worldH: number,
): { x: number; y: number } {
  const halfW = worldW / (2 * zoom);
  const halfH = worldH / (2 * zoom);
  return {
    x: Math.min(worldW - halfW, Math.max(halfW, x)),
    y: Math.min(worldH - halfH, Math.max(halfH, y)),
  };
}
