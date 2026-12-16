/**
 * Logical canvas size. Everything is authored in these pixels (see docs/ART_BIBLE.md).
 *
 * Lives in its own module that imports nothing: config.ts imports every scene, so scenes must not
 * import from config.ts, or the two would import each other and anything used at load time would
 * not be initialised yet (that is what produced a blank screen once).
 */
export const LOGICAL_WIDTH = 360;
export const LOGICAL_HEIGHT = 640;

/**
 * The canvas is as wide as the content (360) but as tall as the phone's screen needs, so the café reaches the top and bottom edges. The
 * 640-tall content sits inside it, pushed down by `top` and clear of the notch and home bar; scenes draw their walls, floors and
 * backdrops out to the edges (-top .. 640 + bottom) and shift their camera by `top`. See layoutView().
 */
export const view = { top: 0, bottom: 0, height: LOGICAL_HEIGHT };
export const MAX_VIEW_HEIGHT = 820;

/** Work out the canvas height and where the content sits, from the screen size and its safe areas. Call before creating the game. */
export function layoutView(sw: number, sh: number, insetTopPx: number, insetBottomPx: number): typeof view {
  if (!(sw > 0) || !(sh > 0)) return view;
  let h: number = LOGICAL_HEIGHT;
  let it = 0;
  let ib = 0;
  for (let i = 0; i < 2; i++) {
    const k = Math.max(LOGICAL_WIDTH / sw, h / sh); // logical pixels per CSS pixel
    it = Math.ceil(insetTopPx * k);
    ib = Math.ceil(insetBottomPx * k);
    h = Math.min(MAX_VIEW_HEIGHT, Math.max(LOGICAL_HEIGHT + it + ib, (LOGICAL_WIDTH * sh) / sw));
  }
  h = Math.round(h);
  const extra = Math.max(0, h - LOGICAL_HEIGHT);
  const top = Math.round(Math.min(Math.max(extra / 2, it), Math.max(it, extra - ib)));
  view.height = h;
  view.top = top;
  view.bottom = Math.max(0, h - LOGICAL_HEIGHT - top);
  return view;
}
