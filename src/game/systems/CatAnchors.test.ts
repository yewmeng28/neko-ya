import { describe, expect, it } from 'vitest';
import { CAT_ANIMS } from '../art/cats/template';
import { parseFrames } from '../art/frames';
import { anchorsFor, headAnchor } from './CatAnchors';

describe('finding a cat\'s head in a frame', () => {
  it('uses the two ear tips', () => {
    const [idle] = parseFrames(`---\n${'.'.repeat(32)}\n${'.'.repeat(32)}\n${'.'.repeat(14)}o${'.'.repeat(8)}o${'.'.repeat(9)}\n`);
    expect(headAnchor(idle)).toEqual({ x: 18.5, y: 2 });
  });
  it('is not fooled by a tail tip alone, and gives up on a frame with no ears', () => {
    expect(headAnchor(['.....o..........................'])).toBeNull();
    expect(headAnchor(['................................'])).toBeNull();
  });
  it('gives up when the first outline row is wide (a body, no ears)', () => {
    expect(headAnchor(['..oooooooooooo..................'])).toBeNull();
  });
});

describe('the real cat frames', () => {
  const anchors = anchorsFor(CAT_ANIMS);

  it('every frame of the upright poses has a head anchor', () => {
    for (const name of ['idle', 'blink', 'walk', 'eat', 'sleep', 'relaxed']) {
      expect(anchors[name].length, name).toBeGreaterThan(0);
      anchors[name].forEach((a, i) => expect(a, `${name} frame ${i}`).not.toBeNull());
    }
  });
  it('the head stays put within an animation (no jumping about between frames of a pose)', () => {
    for (const name of ['idle', 'blink', 'sleep', 'eat']) {
      const xs = anchors[name].map((a) => a!.x);
      expect(Math.max(...xs) - Math.min(...xs), name).toBeLessThanOrEqual(1);
    }
  });
  it('the anchors lie inside the frame, with the ears above where the head is', () => {
    for (const list of Object.values(anchors)) {
      for (const a of list) {
        if (!a) continue;
        expect(a.x).toBeGreaterThan(4);
        expect(a.x).toBeLessThan(28);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeLessThan(24);
      }
    }
  });
  it('the walk bobs: its head is lower on the frames where the body dips', () => {
    const ys = anchors.walk.map((a) => a!.y);
    expect(new Set(ys).size).toBeGreaterThan(1);
  });
  it('reports which frames cannot be dressed, so the game can hide the hat then', () => {
    const missing = Object.entries(anchors).flatMap(([n, l]) => l.map((a, i) => (a ? null : `${n}:${i}`)).filter(Boolean));
    // Only the poses on his back are allowed to lack a head.
    for (const m of missing) expect(String(m).startsWith('roll') || String(m).startsWith('belly'), String(m)).toBe(true);
  });
});
