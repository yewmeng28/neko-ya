import { describe, expect, it } from 'vitest';
import { RECIPES } from '../data/recipes';
import { Kitchen } from './Kitchen';
import { artStateOf, stepAt } from './ArtState';
import { doStep } from './kitchenTestUtil';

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
    doStep(k, 'pot');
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
  it('tells the drawing code about a hold: whether the finger is down, and how far along it is', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    k.start(1);
    let st = artStateOf(k.jobs.pot, 'milk', 0)!;
    expect(st).toMatchObject({ kind: 'hold', action: 'pour', holding: false, stepProgress: 0 });
    k.hold('pot', true);
    k.update(450);
    st = artStateOf(k.jobs.pot, 'milk', 0)!;
    expect(st.holding).toBe(true);
    expect(st.stepProgress).toBeCloseTo(0.5);
  });
  it('tells it about a stir: how many circles it needs and how many have been made', () => {
    const k = new Kitchen();
    k.addTicket(1, 'broth', 'grey');
    k.start(1);
    doStep(k, 'pot'); // add the salmon
    k.stir('pot', Math.PI); // half a turn
    const st = artStateOf(k.jobs.pot, 'broth', 0)!;
    expect(st).toMatchObject({ kind: 'stir', action: 'stir', turns: 1 });
    expect(st.turnsDone).toBeCloseTo(0.5);
    expect(st.stepProgress).toBeCloseTo(0.5);
  });
  it('tells it about a swipe: its count, like a tap', () => {
    const k = new Kitchen();
    k.addTicket(1, 'seared-salmon', 'grey');
    k.start(1);
    k.swipe('board', 'left');
    expect(artStateOf(k.jobs.board, 'seared-salmon', 0)).toMatchObject({ kind: 'swipe', action: 'slice', tapsDone: 1, taps: 3, stepProgress: expect.closeTo(1 / 3) });
  });
  it('plays a staff cat\'s stir, hold and swipe steps by itself, with the finger "down" and the circles going round', () => {
    const k = new Kitchen();
    k.addTicket(1, 'broth', 'grey');
    k.update(5000);
    k.staffTake('yuki', ['pot'], 12000, 3000);
    const kinds = new Set<string>();
    let maxTurns = 0;
    for (let t = 0; t < 12000; t += 100) {
      const s = artStateOf(k.jobs.pot, 'broth', 0);
      if (!s) break;
      kinds.add(s.kind);
      if (s.kind === 'stir') maxTurns = Math.max(maxTurns, s.turnsDone);
      k.update(100);
    }
    expect([...kinds]).toEqual(expect.arrayContaining(['tap', 'stir', 'wait']));
    expect(maxTurns).toBeGreaterThan(0.8);
  });
  it('every action of every recipe is one the drawing code knows', () => {
    const known = new Set(['slice', 'lay', 'sear', 'flip', 'takeout', 'pour', 'add', 'warm', 'steep', 'simmer', 'whisk', 'blend', 'scoop', 'press', 'bake', 'stir']);
    for (const r of RECIPES) for (const st of r.stages) for (const s of st.steps) expect(known.has(s.action), `${r.item}: ${s.action}`).toBe(true);
  });
});
