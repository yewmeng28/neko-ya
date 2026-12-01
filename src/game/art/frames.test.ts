import { describe, expect, it } from 'vitest';
import { FRAME_SIZE, frameProblems, parseFrames } from './frames';
import { CAT_ANIMS } from './cats/template';

describe('parseFrames', () => {
  it('splits frames on --- and ignores comments and blank lines', () => {
    const frames = parseFrames('# comment\n---\nab\ncd\n\n---\nef\ngh\n');
    expect(frames).toEqual([
      ['ab', 'cd'],
      ['ef', 'gh'],
    ]);
  });
});

describe('frameProblems', () => {
  it('accepts a valid frame', () => {
    const frame = Array.from({ length: FRAME_SIZE }, () => '.'.repeat(FRAME_SIZE));
    expect(frameProblems(frame)).toEqual([]);
  });

  it('reports wrong sizes and unknown characters', () => {
    const frame = Array.from({ length: FRAME_SIZE }, () => '.'.repeat(FRAME_SIZE));
    frame[3] = '.'.repeat(FRAME_SIZE - 1);
    frame[4] = 'x' + '.'.repeat(FRAME_SIZE - 1);
    const problems = frameProblems(frame);
    expect(problems.some((p) => p.includes('row 3'))).toBe(true);
    expect(problems.some((p) => p.includes('unknown character "x"'))).toBe(true);
  });
});

describe('cat animations (the shared template)', () => {
  it.each(CAT_ANIMS.map((a) => [a.name, a] as const))('%s is well-formed', (_name, anim) => {
    expect(anim.frames.length).toBeGreaterThan(0);
    expect(anim.fps).toBeGreaterThan(0);
    anim.frames.forEach((frame, i) => expect(frameProblems(frame), `frame ${i + 1}`).toEqual([]));
  });

  it('has unique animation names', () => {
    const names = CAT_ANIMS.map((a) => a.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps the feet on the bottom row of every frame', () => {
    for (const anim of CAT_ANIMS)
      for (const frame of anim.frames) expect(frame[FRAME_SIZE - 1]).toMatch(/o/);
  });
});
