/**
 * Frame-by-frame pixel art, authored as text (see src/game/art/cats/template/*.txt).
 * Pure module (no Phaser) so the format can be unit-tested and shared with scripts.
 *
 * File format: lines starting with `#` are comments; a line of `---` starts a new frame;
 * every other non-empty line is one pixel row. One char per pixel:
 *   . clear   o outline   b fur base   l fur light   d fur stripe
 *   c cream   p pink      e eye        h eye shine
 *   r mouth interior (dark red)        t tongue
 */
export type Frame = string[];

/** Every cat frame is a square of this size, origin bottom-centre, feet on the last row. */
export const FRAME_SIZE = 32;

export const LEGEND = '.oblcdpehrt';

export interface AnimDef {
  /** Animation name, e.g. "idle". Frames are named `${name}_${index}`. */
  name: string;
  frames: Frame[];
  fps: number;
  loop: boolean;
}

export function parseFrames(text: string): Frame[] {
  const frames: Frame[] = [];
  let current: Frame | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith('#')) continue;
    if (line === '---') {
      current = [];
      frames.push(current);
    } else if (line !== '' && current) {
      current.push(line);
    }
  }
  return frames;
}

/** Returns a list of human-readable problems with a frame (empty when valid). */
export function frameProblems(frame: Frame, size = FRAME_SIZE): string[] {
  const problems: string[] = [];
  if (frame.length !== size) problems.push(`has ${frame.length} rows, expected ${size}`);
  frame.forEach((row, y) => {
    if (row.length !== size) problems.push(`row ${y} has ${row.length} columns, expected ${size}`);
    for (const ch of row) {
      if (!LEGEND.includes(ch)) {
        problems.push(`row ${y} has unknown character "${ch}"`);
        break;
      }
    }
  });
  return problems;
}

export function defineAnim(name: string, text: string, fps: number, loop: boolean): AnimDef {
  return { name, frames: parseFrames(text), fps, loop };
}
