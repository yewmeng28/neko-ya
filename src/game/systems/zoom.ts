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

/**
 * clampPan for a canvas taller than the content: the content's y=0 sits at `top` down the canvas, and the canvas is `height` tall.
 * Coordinates stay in content space, and the visible window may reach into the backdrop that extends past the content.
 */
export function clampPanView(x: number, y: number, zoom: number, worldW: number, top: number, height: number): { x: number; y: number } {
  const p = clampPan(x, y + top, zoom, worldW, height);
  return { x: p.x, y: p.y - top };
}
