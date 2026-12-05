import { describe, expect, it } from 'vitest';
import { RECIPES } from '../data/recipes';
import { Kitchen } from './Kitchen';
import { artStateOf, stepAt } from './ArtState';

describe('stepAt', () => {
  it('splits a stage into equal steps, and never goes out of range', () => {
    expect(stepAt(4, 0)).toEqual({ index: 0, local: 0 });
    expect(stepAt(4, 0.5)).toEqual({ index: 2, local: 0 });
    expect(stepAt(4, 0.99).index).toBe(3);
    expect(stepAt(4, 1).index).toBe(3);
    expect(stepAt(4, -1)).toEqual({ index: 0, local: 0 });
    expect(stepAt(1, 0.7).local).toBeCloseTo(0.7);
  });
});

describe('what the animations are told', () => {
  it('nothing for an idle station', () => {
    expect(artStateOf(null, 'milk', 0)).toBeNull();
  });
  it('follows the player: the step, its action, and the taps so far', () => {
    const k = new Kitchen();
    k.addTicket(1, 'tuna', 'grey');
    k.start(1);
    k.tap('board');
    k.tap('board');
    const s = artStateOf(k.jobs.board, 'tuna', 0)!;
    expect(s).toMatchObject({ item: 'tuna', action: 'slice', kind: 'tap', tapsDone: 2, taps: 4, stepIndex: 0, isLast: true, auto: false });
    expect(s.stepProgress).toBeCloseTo(0.5);
  });
  it('marks the last step, which is the one that takes the stage out', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    k.start(1);
    k.tap('pot');
    expect(artStateOf(k.jobs.pot, 'milk', 0)).toMatchObject({ action: 'warm', kind: 'wait', isLast: false });
    k.update(2500);
    expect(artStateOf(k.jobs.pot, 'milk', 0)).toMatchObject({ action: 'pour', kind: 'tap', isLast: true });
  });
  it('runs a staff cat\'s job through the same steps by itself, in order, ending on the last', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    k.update(5000);
    k.staffTake('yuki', ['pot'], 9000, 3000);
    const seen: string[] = [];
    for (let t = 0; t < 9000; t += 250) {
      const s = artStateOf(k.jobs.pot, 'milk', 0);
      if (!s) break;
      expect(s.auto).toBe(true);
      if (seen[seen.length - 1] !== s.action) seen.push(s.action);
      k.update(250);
    }
    expect(seen).toEqual(['pour', 'warm', 'pour']);
  });
  it('every action of every recipe is one the drawing code knows', () => {
    const known = new Set(['slice', 'lay', 'sear', 'flip', 'takeout', 'pour', 'add', 'warm', 'steep', 'simmer', 'whisk', 'blend', 'scoop', 'press', 'bake']);
    for (const r of RECIPES) for (const st of r.stages) for (const s of st.steps) expect(known.has(s.action), `${r.item}: ${s.action}`).toBe(true);
  });
});
