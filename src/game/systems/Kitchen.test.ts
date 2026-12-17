import { describe, expect, it } from 'vitest';
import { MENU, menuAt } from '../data/menu';
import { MENU_ITEMS_WITHOUT_RECIPE, RECIPES, recipeFor, STATIONS } from '../data/recipes';
import { Kitchen, RECIPE_STATIONS_OK } from './Kitchen';
import { Prep } from './Prep';
import { cookStage, doStep, playStage } from './kitchenTestUtil';
import { swipeMatches } from './Prep';

describe('recipes', () => {
  it('every menu item has a recipe, and every stage a real station', () => {
    expect(MENU_ITEMS_WITHOUT_RECIPE).toEqual([]);
    expect(RECIPE_STATIONS_OK).toBe(true);
    expect(RECIPES.length).toBe(MENU.length);
  });
  it('every stage has steps, and every step does something', () => {
    for (const r of RECIPES) {
      expect(r.stages.length, r.item).toBeGreaterThan(0);
      for (const st of r.stages) {
        expect(st.steps.length, r.item).toBeGreaterThan(0);
        for (const s of st.steps) {
          if (s.kind === 'tap') expect(s.taps).toBeGreaterThan(0);
          else if (s.kind === 'swipe') expect(s.count).toBeGreaterThan(0);
          else if (s.kind === 'stir') expect(s.turns).toBeGreaterThan(0);
          else expect(s.ms).toBeGreaterThan(0); // hold and wait
        }
        // A stage never ends on a wait: the player takes it out, or moves it on.
        expect(st.steps[st.steps.length - 1].kind, r.item).not.toBe('wait');
      }
    }
  });
  it('a dish takes a few seconds at each station, not minutes (a quick interaction, not a simulation)', () => {
    for (const r of RECIPES) {
      for (const st of r.stages) {
        const waits = st.steps.reduce((t, s) => t + (s.kind === 'wait' ? s.ms : 0), 0);
        expect(waits, r.item).toBeLessThanOrEqual(6000);
      }
    }
  });
  it('every station is used by some recipe', () => {
    for (const s of STATIONS) expect(RECIPES.some((r) => r.stages.some((st) => st.station === s.id)), s.id).toBe(true);
  });
  it('food, drinks and snacks are prepared differently: each category has its own tools', () => {
    const kindOf = (id: string) => STATIONS.find((s) => s.id === id)!.kind;
    for (const m of MENU) {
      const kinds = recipeFor(m.id).stages.map((st) => kindOf(st.station));
      expect(kinds, `${m.id} uses a ${m.category} tool`).toContain(m.category);
      // only a combination (several stations) may borrow another kind of tool
      if (kinds.length === 1) expect(kinds[0], m.id).toBe(m.category);
    }
    // ...and each category's dishes involve different actions
    const actions = (cat: string) => new Set(MENU.filter((m) => m.category === cat).flatMap((m) => recipeFor(m.id).stages.flatMap((st) => st.steps.map((s) => s.action))));
    expect(actions('food').has('slice')).toBe(true);
    expect(actions('food').has('sear')).toBe(true);
    expect(actions('drink').has('warm') || actions('drink').has('steep')).toBe(true);
    expect(actions('drink').has('blend')).toBe(true);
    expect(actions('snack').has('bake')).toBe(true);
    expect(actions('food').has('blend')).toBe(false);
    expect(actions('drink').has('slice')).toBe(false);
  });
  it('there are dishes that combine ingredients and preparations, in every category that has them', () => {
    const combos = RECIPES.filter((r) => r.uses.length > 1 || r.stages.length > 1);
    expect(combos.length).toBeGreaterThanOrEqual(5);
    expect(combos.some((r) => r.stages.length > 1 && MENU.find((m) => m.id === r.item)!.category === 'food')).toBe(true);
    expect(combos.some((r) => r.stages.length > 1 && MENU.find((m) => m.id === r.item)!.category === 'drink')).toBe(true);
    expect(combos.some((r) => r.uses.length > 1)).toBe(true);
  });
  it('the menu grows with the café: every level adds dishes, and level 1 has some of each kind', () => {
    for (const cat of ['food', 'drink', 'snack'] as const) expect(MENU.some((m) => m.category === cat && m.minLevel === 1), cat).toBe(true);
    expect(MENU.some((m) => m.minLevel === 2)).toBe(true);
    expect(MENU.some((m) => m.minLevel === 3)).toBe(true);
    expect(MENU.some((m) => m.minLevel === 4)).toBe(true);
    expect(MENU.some((m) => m.minLevel === 5)).toBe(true);
    expect(menuAt(1).length).toBeLessThan(menuAt(3).length);
    expect(menuAt(3).length).toBeLessThan(menuAt(5).length);
    expect(menuAt(5).length).toBe(MENU.length);
  });
});

describe('Prep', () => {
  it('slicing takes the right number of taps, then it is done', () => {
    const p = new Prep(recipeFor('tuna').stages[0]);
    for (let i = 0; i < 3; i++) expect(p.tap().stepDone).toBe(false);
    expect(p.done).toBe(false);
    expect(p.tap().stepDone).toBe(true);
    expect(p.done).toBe(true);
    expect(p.progress).toBe(1);
  });
  it('tapping while it waits changes nothing (it cannot be spoiled)', () => {
    const p = new Prep(recipeFor('tea').stages[0]);
    p.tap(); // add the catnip
    expect(p.wantsTap).toBe(false);
    for (let i = 0; i < 20; i++) expect(p.tap().counted).toBe(false);
    p.update(2999);
    expect(p.done).toBe(false);
    p.update(1);
    expect(p.wantsTap).toBe(true);
    expect(p.tap().stepDone).toBe(true);
    expect(p.done).toBe(true);
  });
  it('time does not pass during a tap step, and taps do not do anything once it is done', () => {
    const p = new Prep(recipeFor('tuna').stages[0]);
    p.update(1e6);
    expect(p.progress).toBe(0);
    for (let i = 0; i < 4; i++) p.tap();
    expect(p.tap().counted).toBe(false);
  });
  it('progress only goes up, from 0 to 1', () => {
    const p = new Prep(recipeFor('taiyaki').stages[0]);
    let last = -1;
    for (let i = 0; i < 400 && !p.done; i++) {
      p.update(50);
      if (p.wantsTap) {
        p.press(true);
        p.stir(0.8);
        p.swipe('up');
        p.tap();
      }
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

const cook = cookStage;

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
      ready += k.update(50).length + doStep(k, 'pot').length;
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

describe('a dish made at several stations', () => {
  const finishStage = (k: Kitchen, id: number) => cookStage(k, id);

  it('moves from station to station, one stage at a time, and only then goes to the shelf', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk-tea', 'grey');
    expect(k.stationFor(k.ticket(1)!)).toBe('kettle');
    const first = finishStage(k, 1);
    expect(first).toEqual([{ type: 'stage', station: 'kettle', ticketId: 1, item: 'milk-tea', next: 'pot' }]);
    expect(k.ticket(1)).toMatchObject({ status: 'waiting', stage: 1 });
    expect(k.hasDishFor(1)).toBe(false); // half made: not on the shelf yet
    expect(k.nextFor('kettle')).toBeUndefined();
    expect(k.nextFor('pot')?.id).toBe(1);
    const second = finishStage(k, 1);
    expect(second).toEqual([{ type: 'ready', station: 'pot', ticketId: 1, item: 'milk-tea' }]);
    expect(k.hasDishFor(1)).toBe(true);
  });
  it('a half-made dish waits for its next station for as long as it takes, and the first station is free again', () => {
    const k = new Kitchen();
    k.addTicket(1, 'seared-salmon', 'grey');
    k.addTicket(2, 'tuna', 'grey');
    finishStage(k, 1); // sliced
    expect(k.jobs.board).toBeNull();
    expect(k.start(2).ok).toBe(true); // the board is free for the next order while the first waits for the grill
    for (let i = 0; i < 5000; i++) k.update(100);
    expect(k.ticket(1)).toMatchObject({ status: 'waiting', stage: 1 });
  });
  it('the second station can be busy: the half-made dish waits its turn', () => {
    const k = new Kitchen();
    k.addTicket(1, 'seared-salmon', 'grey');
    k.addTicket(2, 'chicken-skewer', 'grey');
    finishStage(k, 1);
    finishStage(k, 2);
    expect(k.start(1).ok).toBe(true); // grill
    expect(k.start(2)).toEqual({ ok: false, reason: 'busy' });
  });
  it('ingredients are taken once, when the first stage starts, and a half-made dish needs no more', async () => {
    const { Economy } = await import('./Economy');
    const e = new Economy();
    const k = new Kitchen(e);
    k.addTicket(1, 'rice-bowl', 'grey'); // salmon + rice
    const salmon = e.stockOf('salmon');
    const rice = e.stockOf('rice');
    finishStage(k, 1);
    expect(e.stockOf('salmon')).toBe(salmon - 1);
    expect(e.stockOf('rice')).toBe(rice - 1);
    e.state.stock.salmon = 0;
    e.state.stock.rice = 0;
    expect(k.missingFor('rice-bowl', 1)).toBeNull();
    expect(k.start(1).ok).toBe(true); // the second stage does not need to buy anything
  });
  it('a combination dish needs everything in it before it starts', async () => {
    const { Economy } = await import('./Economy');
    const e = new Economy();
    e.state.stock.rice = 0;
    const k = new Kitchen(e);
    k.addTicket(1, 'rice-bowl', 'grey');
    expect(k.start(1)).toEqual({ ok: false, reason: 'out-of-stock', missing: 'rice' });
    expect(e.stockOf('salmon')).toBe(4); // nothing was used
  });
  it('every dish can be made from start to finish, in every case', () => {
    for (const m of MENU) {
      const k = new Kitchen();
      k.addTicket(1, m.id, 'grey');
      const stages = recipeFor(m.id).stages.length;
      for (let i = 0; i < stages; i++) finishStage(k, 1);
      expect(k.hasDishFor(1), m.id).toBe(true);
    }
  });
  it('cancelling a half-made dish clears it', () => {
    const k = new Kitchen();
    k.addTicket(1, 'seared-salmon', 'grey');
    finishStage(k, 1);
    k.start(1);
    k.cancel(1);
    expect(k.tickets).toEqual([]);
    expect(k.jobs.grill).toBeNull();
  });
});

describe('timed kitchen steps', () => {
  it('milk repeats warming if the player does not pour out while steaming', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    k.start(1);
    doStep(k, 'pot'); // hold to pour -> step 1 (Warming...)
    k.update(2500); // done warming -> step 2 (Steaming! Tap to pour out)
    expect(k.jobs.pot?.prep.index).toBe(2);
    expect(k.jobs.pot?.prep.timeoutLeft).toBe(1);
    const events = k.update(4500); // missed the window
    expect(events).toEqual([expect.objectContaining({ type: 'expired', station: 'pot', kind: 'repeat' })]);
    expect(k.jobs.pot?.prep.index).toBe(1); // back to Warming...
    expect(k.hasDishFor(1)).toBe(false);
  });

  it('taiyaki restarts from the beginning if the player does not flip or take out in time', () => {
    const k = new Kitchen();
    k.addTicket(1, 'taiyaki', 'grey');
    k.start(1);
    doStep(k, 'iron'); // hold to press the batter -> step 1 (Baking...)
    k.update(2500); // done baking -> step 2 (Swipe up to flip!)
    expect(k.jobs.iron?.prep.index).toBe(2);
    const burn1 = k.update(3500);
    expect(burn1).toEqual([expect.objectContaining({ type: 'expired', station: 'iron', kind: 'restart' })]);
    expect(k.jobs.iron?.prep.index).toBe(0); // restarted fresh

    // Now flip in time, bake second side, and miss takeout
    doStep(k, 'iron'); // press
    k.update(2500);
    k.swipe('iron', 'up'); // flip!
    k.update(2000); // done baking -> step 4 (Golden! Tap to take out)
    expect(k.jobs.iron?.prep.index).toBe(4);
    const burn2 = k.update(3500);
    expect(burn2).toEqual([expect.objectContaining({ type: 'expired', station: 'iron', kind: 'restart' })]);
    expect(k.jobs.iron?.prep.index).toBe(0);
  });
});

describe('more ways to use the finger than tapping', () => {
  it('the menu uses every kind of action: tap, hold, stir and swipe', () => {
    const kinds = new Set(RECIPES.flatMap((r) => r.stages.flatMap((st) => st.steps.map((s) => s.kind))));
    for (const k of ['tap', 'hold', 'stir', 'swipe', 'wait']) expect(kinds.has(k as never), k).toBe(true);
  });
  it('there are many dishes that need several stations, and some that need three', () => {
    const multi = RECIPES.filter((r) => r.stages.length > 1);
    expect(multi.length).toBeGreaterThanOrEqual(9);
    expect(RECIPES.filter((r) => r.stages.length >= 3).length).toBeGreaterThanOrEqual(2);
    // a dish never visits the same station twice in a row (it would simply be one stage)
    for (const r of RECIPES) r.stages.forEach((st, i) => i > 0 && expect(st.station, r.item).not.toBe(r.stages[i - 1].station));
  });
  it('every dish can still be made from start to finish, whatever kind of step it has', () => {
    for (const m of MENU) {
      const k = new Kitchen();
      k.addTicket(1, m.id, 'grey');
      for (let i = 0; i < recipeFor(m.id).stages.length; i++) cookStage(k, 1);
      expect(k.hasDishFor(1), m.id).toBe(true);
    }
  });

  describe('holding', () => {
    const hold = () => new Prep(recipeFor('milk').stages[0]); // the first step: hold to pour
    it('only counts while the finger is down, and keeps what it has when the finger lifts', () => {
      const p = hold();
      expect(p.inputKind).toBe('hold');
      p.update(5000); // not pressing: nothing happens
      expect(p.stepProgress).toBe(0);
      p.press(true);
      p.update(450);
      expect(p.holding).toBe(true);
      expect(p.stepProgress).toBeCloseTo(0.5);
      p.press(false);
      p.update(5000);
      expect(p.stepProgress).toBeCloseTo(0.5);
      p.press(true);
      p.update(450);
      expect(p.index).toBe(1); // done: on to the warming
      expect(p.holding).toBe(false); // the next step starts with the finger up
    });
    it('taps, stirs and swipes do nothing to a hold', () => {
      const p = hold();
      expect(p.tap().counted).toBe(false);
      expect(p.stir(3).counted).toBe(false);
      expect(p.swipe('up').counted).toBe(false);
    });
  });

  describe('stirring', () => {
    const stirStep = () => {
      const p = new Prep(recipeFor('broth').stages[0]);
      p.tap(); // add the salmon
      return p;
    };
    it('needs the full number of circles, in either direction', () => {
      for (const sign of [1, -1]) {
        const p = stirStep();
        expect(p.inputKind).toBe('stir');
        expect(p.turns).toBe(1);
        for (let i = 0; i < 7; i++) expect(p.stir((sign * Math.PI * 2) / 8).stepDone).toBe(false);
        expect(p.turnsDone).toBeCloseTo(7 / 8);
        expect(p.stir((sign * Math.PI * 2) / 8).stepDone).toBe(true);
      }
    });
    it('going back the other way undoes progress, so scribbling to and fro gets nowhere', () => {
      const p = stirStep();
      p.stir(1);
      p.stir(1);
      p.stir(-1.5);
      expect(p.turnsDone * Math.PI * 2).toBeCloseTo(0.5);
      for (let i = 0; i < 50; i++) {
        p.stir(0.5);
        p.stir(-0.5);
      }
      expect(p.stepProgress).toBeLessThan(0.2);
    });
    it('ignores nonsense and the wrong kind of action', () => {
      const p = stirStep();
      expect(p.stir(0).counted).toBe(false);
      expect(p.stir(NaN).counted).toBe(false);
      expect(p.tap().counted).toBe(false);
      expect(p.swipe('left').counted).toBe(false);
    });
  });

  describe('swiping', () => {
    it('matches the direction it asks for ("side" means left or right, "up" only up)', () => {
      expect(swipeMatches('up', 'up')).toBe(true);
      expect(swipeMatches('up', 'down')).toBe(false);
      expect(swipeMatches('side', 'left')).toBe(true);
      expect(swipeMatches('side', 'right')).toBe(true);
      expect(swipeMatches('side', 'up')).toBe(false);
      expect(swipeMatches('vertical', 'up')).toBe(true);
      expect(swipeMatches('vertical', 'down')).toBe(true);
      expect(swipeMatches('vertical', 'left')).toBe(false);
      expect(swipeMatches('any', 'down')).toBe(true);
    });
    it('counts swipes the right way and ignores the wrong way', () => {
      const p = new Prep(recipeFor('seared-salmon').stages[0]); // swipe up and down to slice, three times
      expect(p.inputKind).toBe('swipe');
      expect(p.swipe('left').counted).toBe(false); // sideways does nothing
      expect(p.swipe('right').counted).toBe(false);
      expect(p.swipe('up').counted).toBe(true);
      expect(p.swipe('down').counted).toBe(true);
      expect(p.prompt).toContain('2/3');
      expect(p.swipe('up').stepDone).toBe(true);
      expect(p.done).toBe(true);
    });
    it('flipping on the grill needs an upward flick, not a tap', () => {
      const k = new Kitchen();
      k.addTicket(1, 'seared-salmon', 'grey');
      cookStage(k, 1); // sliced
      k.start(1);
      doStep(k, 'grill'); // lay it on
      k.update(3000); // sears
      expect(k.jobs.grill?.prep.inputKind).toBe('swipe');
      expect(k.tap('grill').result.counted).toBe(false);
      expect(k.swipe('grill', 'down').result.counted).toBe(false);
      expect(k.swipe('grill', 'up').result.counted).toBe(true);
    });
  });

  describe('through the kitchen', () => {
    it('routes holding, stirring and swiping to the right station, and not to a staff cat\'s job', () => {
      const k = new Kitchen();
      k.addTicket(1, 'milk', 'grey');
      k.start(1);
      k.hold('pot', true);
      k.update(900);
      expect(k.jobs.pot?.prep.index).toBe(1);
      expect(k.stir('board', 1).result.counted).toBe(false); // nothing at the board
      k.hold('board', true); // nothing there: harmless

      const k2 = new Kitchen();
      k2.addTicket(1, 'milk', 'grey');
      k2.update(5000);
      k2.staffTake('yuki', ['pot'], 9000, 3000);
      k2.hold('pot', true);
      k2.update(100);
      expect(k2.jobs.pot?.prep.holding).toBe(false); // her job is hers: a finger cannot hold it
      expect(k2.swipe('pot', 'up').result.counted).toBe(false);
    });
    it('releaseAll lifts every finger', () => {
      const k = new Kitchen();
      k.addTicket(1, 'milk', 'grey');
      k.start(1);
      k.hold('pot', true);
      k.releaseAll();
      k.update(2000);
      expect(k.jobs.pot?.prep.stepProgress).toBe(0);
    });
    it('a timed swipe expires like a timed tap (taiyaki must be flipped in time)', () => {
      const k = new Kitchen();
      k.addTicket(1, 'taiyaki', 'grey');
      k.start(1);
      doStep(k, 'iron');
      k.update(2500);
      const events = k.update(3500);
      expect(events).toEqual([expect.objectContaining({ type: 'expired', kind: 'restart' })]);
    });
    it('the second station of a dish with a stirring step carries on after the first', () => {
      const k = new Kitchen();
      k.addTicket(1, 'chicken-soup', 'grey'); // board, then pot
      playStage(k, cookStageStation(k, 1));
      expect(k.ticket(1)).toMatchObject({ stage: 1, status: 'waiting' });
      expect(k.stationFor(k.ticket(1)!)).toBe('pot');
    });
  });
});

function cookStageStation(k: Kitchen, id: number) {
  const r = k.start(id);
  if (!r.ok) throw new Error(r.reason);
  return r.station;
}
