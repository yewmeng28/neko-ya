import { describe, expect, it } from 'vitest';
import { MENU } from '../data/menu';
import { MENU_ITEMS_WITHOUT_RECIPE, RECIPES, recipeFor, STATIONS } from '../data/recipes';
import { Kitchen, RECIPE_STATIONS_OK } from './Kitchen';
import { Prep } from './Prep';

describe('recipes', () => {
  it('every menu item has a recipe, and every recipe a real station', () => {
    expect(MENU_ITEMS_WITHOUT_RECIPE).toEqual([]);
    expect(RECIPE_STATIONS_OK).toBe(true);
    expect(RECIPES.length).toBe(MENU.length);
  });
  it('every recipe has steps, and every step does something', () => {
    for (const r of RECIPES) {
      expect(r.steps.length).toBeGreaterThan(0);
      for (const s of r.steps) {
        if (s.kind === 'tap') expect(s.taps).toBeGreaterThan(0);
        else expect(s.ms).toBeGreaterThan(0);
      }
      // A recipe never ends on a wait: the player takes the finished dish out.
      expect(r.steps[r.steps.length - 1].kind).toBe('tap');
    }
  });
  it('a dish takes a few seconds, not minutes (a quick interaction, not a simulation)', () => {
    for (const r of RECIPES) {
      const waits = r.steps.reduce((t, s) => t + (s.kind === 'wait' ? s.ms : 0), 0);
      expect(waits).toBeLessThanOrEqual(6000);
    }
  });
  it('every station is used by some recipe', () => {
    for (const s of STATIONS) expect(RECIPES.some((r) => r.station === s.id)).toBe(true);
  });
});

describe('Prep', () => {
  it('slicing takes the right number of taps, then it is done', () => {
    const p = new Prep(recipeFor('tuna'));
    for (let i = 0; i < 3; i++) expect(p.tap().stepDone).toBe(false);
    expect(p.done).toBe(false);
    expect(p.tap().stepDone).toBe(true);
    expect(p.done).toBe(true);
    expect(p.progress).toBe(1);
  });
  it('tapping while it waits changes nothing (it cannot be spoiled)', () => {
    const p = new Prep(recipeFor('milk'));
    p.tap(); // pour
    expect(p.wantsTap).toBe(false);
    for (let i = 0; i < 20; i++) expect(p.tap().counted).toBe(false);
    p.update(2499);
    expect(p.done).toBe(false);
    p.update(1);
    expect(p.wantsTap).toBe(true);
    expect(p.tap().stepDone).toBe(true);
    expect(p.done).toBe(true);
  });
  it('time does not pass during a tap step, and taps do not do anything once it is done', () => {
    const p = new Prep(recipeFor('tuna'));
    p.update(1e6);
    expect(p.progress).toBe(0);
    for (let i = 0; i < 4; i++) p.tap();
    expect(p.tap().counted).toBe(false);
  });
  it('progress only goes up, from 0 to 1', () => {
    const p = new Prep(recipeFor('taiyaki'));
    let last = -1;
    for (let i = 0; i < 400 && !p.done; i++) {
      p.update(50);
      if (p.wantsTap) p.tap();
      expect(p.progress).toBeGreaterThanOrEqual(last);
      last = p.progress;
    }
    expect(p.done).toBe(true);
  });
});

function make(item: string, id = 1) {
  const k = new Kitchen();
  k.addTicket(id, item, 'grey');
  return k;
}

function cook(k: Kitchen, id: number) {
  const r = k.start(id);
  if (!r.ok) throw new Error(r.reason);
  for (let i = 0; i < 400 && !k.hasDishFor(id); i++) {
    k.update(50);
    k.tap(r.station);
  }
}

describe('Kitchen', () => {
  it('an order becomes a dish on the shelf, and serving takes it away', () => {
    const k = make('tuna');
    expect(k.waiting.length).toBe(1);
    cook(k, 1);
    expect(k.shelf.map((t) => t.item)).toEqual(['tuna']);
    expect(k.serve(1)).toBe(true);
    expect(k.tickets.length).toBe(0);
    expect(k.serve(1)).toBe(false);
  });
  it('cannot serve a dish that is not ready', () => {
    const k = make('tuna');
    expect(k.serve(1)).toBe(false);
    k.start(1);
    expect(k.serve(1)).toBe(false);
  });
  it('one dish at a time per station: a second order waits its turn, and nothing is lost', () => {
    const k = new Kitchen();
    k.addTicket(1, 'tuna', 'grey');
    k.addTicket(2, 'salmon', 'cream');
    expect(k.start(1).ok).toBe(true);
    expect(k.start(2)).toEqual({ ok: false, reason: 'busy' });
    expect(k.ticket(2)!.status).toBe('waiting');
    for (let i = 0; i < 5; i++) k.tap('board');
    expect(k.start(2).ok).toBe(true);
  });
  it('different stations work side by side', () => {
    const k = new Kitchen();
    k.addTicket(1, 'tuna', 'grey');
    k.addTicket(2, 'milk', 'cream');
    expect(k.start(1).ok && k.start(2).ok).toBe(true);
  });
  it('cannot start an order twice or one that does not exist', () => {
    const k = make('milk');
    k.start(1);
    expect(k.start(1)).toEqual({ ok: false, reason: 'started' });
    expect(k.start(99)).toEqual({ ok: false, reason: 'unknown' });
  });
  it('nextFor finds the oldest waiting order for a station', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    k.addTicket(2, 'tuna', 'grey');
    k.addTicket(3, 'salmon', 'grey');
    expect(k.nextFor('board')!.id).toBe(2);
    expect(k.nextFor('kettle')).toBeUndefined();
  });
  it('a ready event is reported once, when the dish is finished', () => {
    const k = make('milk');
    k.start(1);
    let ready = 0;
    for (let i = 0; i < 400; i++) {
      ready += k.update(50).length + k.tap('pot').events.length;
    }
    expect(ready).toBe(1);
  });
  it('orders wait for as long as it takes', () => {
    const k = make('tuna');
    for (let i = 0; i < 10000; i++) k.update(100);
    expect(k.ticket(1)!.status).toBe('waiting');
  });
  it('cancelling frees the station', () => {
    const k = make('tuna');
    k.start(1);
    k.cancel(1);
    k.addTicket(2, 'salmon', 'grey');
    expect(k.start(2).ok).toBe(true);
  });
  it('the same order is not added twice', () => {
    const k = make('tuna');
    k.addTicket(1, 'tuna', 'grey');
    expect(k.tickets.length).toBe(1);
  });
});

describe('a visit through the kitchen', () => {
  it('an order is made and served, and the visitor then eats and leaves a gift', async () => {
    const { Visitor } = await import('./Visitor');
    const { inboundRoute } = await import('../data/cafeLayout');
    const { Room } = await import('./Room');
    const { visitorKind } = await import('../data/visitors');
    const { TUNING } = await import('../tuning');

    const seat = new Room().seats()[0];
    const kind = visitorKind('kitten');
    const v = new Visitor(kind, seat, 'milk', TUNING.visitors, inboundRoute(seat.approach), () => 0.5);
    v.id = 7;
    const k = new Kitchen();

    // They sit and order: the order reaches the kitchen.
    for (let i = 0; i < 2000 && !v.isWaiting; i++) {
      if (v.update(100).event === 'ordered') k.addTicket(v.id, v.order, 'grey');
    }
    expect(k.waiting.map((t) => t.id)).toEqual([7]);
    expect(k.serve(7)).toBe(false); // nothing on the shelf yet: the café cannot serve them

    cook(k, 7);
    expect(k.hasDishFor(7)).toBe(true);
    expect(k.serve(7) && v.serve(v.order)).toBe(true);

    const events: string[] = [];
    for (let i = 0; i < 5000 && v.state !== 'gone'; i++) {
      const e = v.update(100).event;
      if (e) events.push(e);
    }
    expect(events).toEqual(['served', 'gift', 'left']);
    expect(k.tickets).toEqual([]);
  });
});

describe('cooking from the pantry', () => {
  it('starting a dish uses its ingredients, and a dish with none left waits for a restock', async () => {
    const { Economy } = await import('./Economy');
    const e = new Economy();
    e.state.stock.tuna = 1;
    const k = new Kitchen(e);
    k.addTicket(1, 'tuna', 'grey');
    k.addTicket(2, 'tuna', 'grey');
    expect(k.start(1).ok).toBe(true);
    expect(e.stockOf('tuna')).toBe(0);
    for (let i = 0; i < 5; i++) k.tap('board'); // finishes the first
    expect(k.start(2)).toEqual({ ok: false, reason: 'out-of-stock', missing: 'tuna' });
    expect(k.ticket(2)!.status).toBe('waiting'); // nothing lost, it just waits
    expect(k.missingFor('tuna')).toBe('tuna');
    e.earn(5);
    e.buy('tuna');
    expect(k.start(2).ok).toBe(true);
  });
  it('a refused start uses nothing', async () => {
    const { Economy } = await import('./Economy');
    const e = new Economy();
    e.state.stock.tuna = 0; // taiyaki needs batter and tuna
    const batter = e.stockOf('batter');
    const k = new Kitchen(e);
    k.addTicket(1, 'taiyaki', 'grey');
    expect(k.start(1)).toMatchObject({ ok: false, reason: 'out-of-stock', missing: 'tuna' });
    expect(e.stockOf('batter')).toBe(batter);
  });
  it('staff use ingredients too, and skip an order the pantry cannot cover', async () => {
    const { Economy } = await import('./Economy');
    const e = new Economy();
    e.state.stock.milk = 0;
    const k = new Kitchen(e);
    k.addTicket(1, 'milk', 'grey');
    k.addTicket(2, 'tea', 'grey');
    k.update(5000);
    const t = k.staffTake('yuki', ['pot', 'kettle'], 8000, 3000);
    expect(t?.item).toBe('tea'); // the milk order has to wait
    expect(e.stockOf('catnip')).toBe(3);
  });
});
