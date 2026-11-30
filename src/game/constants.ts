/**
 * Logical canvas size. Everything is authored in these pixels (see docs/ART_BIBLE.md).
 *
 * Lives in its own module that imports nothing: config.ts imports every scene, so scenes must not
 * import from config.ts, or the two would import each other and anything used at load time would
 * not be initialised yet (that is what produced a blank screen once).
 */
export const LOGICAL_WIDTH = 360;
export const LOGICAL_HEIGHT = 640;
