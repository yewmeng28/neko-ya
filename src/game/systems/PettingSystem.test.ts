import { describe, expect, it } from 'vitest';
import { PettingSystem, type PetState } from './PettingSystem';
import { SIT_ZONES, zoneAt } from '../data/petZones';
import { TUNING } from '../tuning';

const make = () => new PettingSystem(TUNING.petting, (x, y) => zoneAt(SIT_ZONES, x, y));
const FRAME_MS = 16;

/** Run the system for `ms`, calling `moveAt(elapsed)` each frame to place the finger (or null to leave it). */
function run(
  sys: PettingSystem,
  startT: number,
  ms: number,
  moveAt?: (elapsed: number) => [number, number] | null,
): { t: number; state: PetState } {
  let t = startT;
  let state = sys.update(t);
  for (let e = FRAME_MS; e <= ms; e += FRAME_MS) {
    t = startT + e;
    const p = moveAt?.(e);
    if (p) sys.move(t, p[0], p[1]);
    state = sys.update(t);
  }
  return { t, state };
}

describe('PettingSystem', () => {
  it('a finger resting on the head gives a gentle, steady intensity', () => {
    const sys = make();
    sys.down(0, 20, 8);
    const { state } = run(sys, 0, 1000);
    expect(state.zone).toBe('head');
    expect(state.gesture).toBe('rest');
    expect(state.intensity).toBeGreaterThan(0.2);
    expect(state.intensity).toBeLessThan(0.35);
  });

  it('fast back-and-forth on the head is a scratch with high intensity', () => {
    const sys = make();
    sys.down(0, 20, 8);
    const { state } = run(sys, 0, 1500, (e) => [20 + Math.sin((e / 1000) * 2 * Math.PI * 6) * 6, 8]);
    expect(state.zone).toBe('head');
    expect(state.gesture).toBe('scratch');
    expect(state.intensity).toBeGreaterThan(0.8);
  });

  it('slow, long strokes down the back are a stroke with middling intensity', () => {
    const sys = make();
    sys.down(0, 4, 20);
    // one long sweep along the back at 40 px/s (staying clear of the chin zone): a stroke, not a scratch
    const { state } = run(sys, 0, 350, (e) => [4 + (e / 1000) * 40, 20]);
    expect(state.zone).toBe('back');
    expect(state.gesture).toBe('stroke');
    expect(state.intensity).toBeGreaterThan(0.3);
    expect(state.intensity).toBeLessThan(0.75);
  });

  it('intensity fades gradually after the finger lifts, not instantly', () => {
    const sys = make();
    sys.down(0, 20, 8);
    const peak = run(sys, 0, 1500, (e) => [20 + Math.sin((e / 1000) * 2 * Math.PI * 6) * 6, 8]);
    sys.up(peak.t);
    const soon = run(sys, peak.t, 300);
    const later = run(sys, soon.t, 3000);
    expect(soon.state.touching).toBe(false);
    expect(soon.state.intensity).toBeGreaterThan(0.4); // still purring a moment later
    expect(soon.state.intensity).toBeLessThan(peak.state.intensity);
    expect(later.state.intensity).toBeLessThan(0.05); // and it fades out naturally
  });

  it('gives no intensity for a finger off the cat', () => {
    const sys = make();
    sys.down(0, 0, 0);
    const { state } = run(sys, 0, 800, (e) => [(e / 1000) * 60, 0]);
    expect(state.zone).toBeNull();
    expect(state.intensity).toBe(0);
  });

  it('does not flicker between zones when the finger briefly crosses a border', () => {
    const sys = make();
    sys.down(0, 20, 8);
    run(sys, 0, 200);
    sys.move(216, 8, 22); // into the back zone...
    expect(sys.update(222).zone).toBe('head'); // ...but not for long enough to switch
    sys.move(232, 20, 8); // and back
    expect(sys.update(240).zone).toBe('head');
    // staying there does switch
    sys.move(300, 8, 22);
    sys.move(380, 8, 22);
    expect(sys.update(390).zone).toBe('back');
  });

  it('is gentler on the paws, which the cat does not love being touched', () => {
    const paws = make();
    paws.down(0, 24, 29);
    const head = make();
    head.down(0, 20, 8);
    const wiggle = (y: number) => (e: number): [number, number] => [20 + Math.sin((e / 1000) * 2 * Math.PI * 6) * 6, y];
    const p = run(paws, 0, 1500, (e) => [24 + Math.sin((e / 1000) * 2 * Math.PI * 6) * 3, 29]);
    const h = run(head, 0, 1500, wiggle(8));
    expect(p.state.zone).toBe('paws');
    expect(p.state.intensity).toBeLessThan(h.state.intensity * 0.6);
  });

  it('feels the same at any size: the same finger movement gives the same intensity', () => {
    // The same 10 px (screen) wiggle: at 2x that is +-5 frame px, at 6x it is +-1.67 frame px.
    const at = (scale: number) => {
      const sys = make();
      sys.distanceScale = scale / 2;
      sys.down(0, 20, 8);
      const amp = 10 / scale;
      return run(sys, 0, 1500, (e) => [20 + Math.sin((e / 1000) * 2 * Math.PI * 6) * amp, 8]).state;
    };
    const small = at(2);
    const big = at(6);
    expect(big.zone).toBe('head');
    expect(big.gesture).toBe(small.gesture);
    expect(big.intensity).toBeCloseTo(small.intensity, 1);
    // ...whereas without the correction a big cat would barely register the same movement
    const uncorrected = make();
    uncorrected.down(0, 20, 8);
    const raw = run(uncorrected, 0, 1500, (e) => [20 + Math.sin((e / 1000) * 2 * Math.PI * 6) * (10 / 6), 8]).state;
    expect(raw.intensity).toBeLessThan(small.intensity * 0.8);
  });

  it('accumulates finger travel over the cat (for friendship later)', () => {
    const sys = make();
    sys.down(0, 20, 8);
    run(sys, 0, 500, (e) => [20 + (e / 1000) * 30, 8]);
    expect(sys.totalDistance).toBeGreaterThan(10);
  });
});
