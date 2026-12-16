import { describe, expect, it } from 'vitest';
import { DOOR, inboundRoute } from '../data/cafeLayout';
import { Room } from './Room';
import { COATS, VISITOR_KINDS, visitorKind } from '../data/visitors';
import { MENU } from '../data/menu';
import { TUNING } from '../tuning';
import { giftSize, satisfaction, seatFit, Visitor, waitMood } from './Visitor';
import { visitorLimit } from './Economy';
import { Regulars } from './Regulars';
import { chooseOrder, chooseSeat, VisitorSpawner } from './VisitorSpawner';

const cfg = TUNING.visitors;
const SEATS = new Room().seats(); // the café as it begins: two tables and two cushions
const inbound = (seat = SEATS[0]) => inboundRoute(seat.approach);
const seq = (...v: number[]) => {
  let i = 0;
  return () => v[i++ % v.length];
};

function runUntil(v: Visitor, pred: () => boolean, maxMs = 400000, step = 100) {
  const events: string[] = [];
  for (let t = 0; t < maxMs && !pred(); t += step) {
    const out = v.update(step);
    if (out.event) events.push(out.event);
  }
  return events;
}

describe('data', () => {
  it('every kind only orders things on the menu, and has a sane gift range', () => {
    const ids = new Set(MENU.map((m) => m.id));
    for (const k of VISITOR_KINDS) {
      for (const id of Object.keys(k.orders)) expect(ids.has(id), `${k.id} orders ${id}`).toBe(true);
      expect(k.gift[0]).toBeGreaterThanOrEqual(1);
      expect(k.gift[1]).toBeGreaterThanOrEqual(k.gift[0]);
    }
  });
  it('coats are unique and distinct from the residents', () => {
    expect(new Set(COATS.map((c) => c.id)).size).toBe(COATS.length);
  });
  it('seats are unique', () => {
    expect(new Set(SEATS.map((s) => s.id)).size).toBe(SEATS.length);
  });
});

describe('satisfaction', () => {
  it('a liked seat fits best; any other seat still fits', () => {
    const elder = visitorKind('elder');
    const soft = SEATS.find((s) => s.tags.includes('soft'))!;
    const plain = SEATS.find((s) => s.tags.length === 1 && s.tags[0] === 'table')!;
    expect(seatFit(elder, soft, cfg.seatFit)).toBe(1);
    expect(seatFit(elder, plain, cfg.seatFit)).toBe(cfg.seatFit[2]);
    expect(cfg.seatFit[2]).toBeGreaterThan(0);
  });
  it('waiting dulls the mood but never below the floor', () => {
    expect(waitMood(0, cfg)).toBe(1);
    expect(waitMood(1e9, cfg)).toBe(cfg.waitFloor);
    expect(waitMood(cfg.waitDullMs / 2, cfg)).toBeGreaterThan(cfg.waitFloor);
  });
  it('gifts grow with satisfaction and stay within the kind range', () => {
    const elder = visitorKind('elder');
    expect(giftSize(elder, 0)).toBe(elder.gift[0]);
    expect(giftSize(elder, 1)).toBe(elder.gift[1]);
    expect(giftSize(elder, 0.8)).toBeGreaterThanOrEqual(giftSize(elder, 0.6));
    expect(satisfaction(1, 1, 1)).toBe(1);
  });
});

describe('Visitor', () => {
  const make = (kindId = 'kitten', order?: string, seat = SEATS[0]) => {
    const kind = visitorKind(kindId);
    return new Visitor(kind, seat, order ?? Object.keys(kind.orders)[0], cfg, inbound(seat), seq(0.5));
  };

  it('walks in, sits, and orders', () => {
    const v = make();
    const events = runUntil(v, () => v.state === 'waiting');
    expect(events).toContain('ordered');
    expect(v.x).toBeCloseTo(SEATS[0].x, 0);
    expect(v.y).toBeCloseTo(SEATS[0].y, 0);
    expect(v.update(0).bubble).toBe(v.order);
  });
  it('is drawn in front of its chair once seated, and by its feet while walking', () => {
    const v = make();
    expect(v.update(100).depth).toBe(Math.round(v.y));
    runUntil(v, () => v.state === 'waiting');
    expect(v.update(0).depth).toBe(SEATS[0].depth);
  });
  it('never gets impatient: it waits however long, and nobody leaves before being served', () => {
    const v = make();
    runUntil(v, () => v.state === 'waiting');
    for (let i = 0; i < 20000; i++) v.update(100); // over half an hour
    expect(v.state).toBe('waiting');
    expect(v.mood).toBeGreaterThanOrEqual(cfg.waitFloor * cfg.seatFit[2] * 0.99); // never below the waiting floor times the poorest seat
  });
  it('dozes and watches while it waits, and keeps its order showing either way', () => {
    const v = make();
    runUntil(v, () => v.state === 'waiting');
    const anims = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const o = v.update(100);
      anims.add(o.anim);
      expect(o.bubble).toBe(v.order);
    }
    expect(anims).toEqual(new Set(['idle', 'sleep']));
  });
  it('cannot be served before it has ordered, or twice', () => {
    const v = make();
    expect(v.serve(v.order)).toBe(false);
    runUntil(v, () => v.state === 'waiting');
    expect(v.serve(v.order)).toBe(true);
    expect(v.serve(v.order)).toBe(false);
  });
  it('eats, lingers, leaves a gift and walks out to the door', () => {
    const v = make();
    runUntil(v, () => v.state === 'waiting');
    v.serve(v.order);
    const events = runUntil(v, () => v.state === 'gone');
    expect(events).toEqual(['served', 'gift', 'left']);
    expect(v.x).toBeCloseTo(DOOR.x, 0);
    expect(v.y).toBeCloseTo(DOOR.y, 0);
  });
  it('the right dish on a liked seat earns a bigger gift than the wrong dish on a poor seat', () => {
    const gift = (kindId: string, seatIndex: number, dish: 'right' | 'wrong') => {
      const kind = visitorKind(kindId);
      const seat = SEATS[seatIndex];
      const order = Object.keys(kind.orders)[0];
      const v = new Visitor(kind, seat, order, cfg, inbound(seat), seq(0.5));
      runUntil(v, () => v.state === 'waiting');
      v.serve(dish === 'right' ? order : MENU.find((m) => m.id !== order)!.id);
      let g = 0;
      for (let i = 0; i < 5000 && v.state !== 'gone'; i++) g = v.update(100).gift || g;
      return g;
    };
    const soft = SEATS.findIndex((s) => s.tags.includes('soft'));
    const table = SEATS.findIndex((s) => s.tags.length === 1 && s.tags[0] === 'table');
    expect(gift('elder', soft, 'right')).toBeGreaterThan(gift('elder', table, 'wrong'));
  });
  it('decoration makes a visit nicer, but never beyond fully content', () => {
    const plain = make('elder', undefined, SEATS.find((s) => s.tags.includes('soft'))!);
    const decorated = make('elder', undefined, SEATS.find((s) => s.tags.includes('soft'))!);
    decorated.moodBonus = 0.1;
    expect(decorated.mood).toBeCloseTo(Math.min(1, plain.mood + 0.1));
    decorated.moodBonus = 5;
    expect(decorated.mood).toBe(1);
  });
  it('a brisk kitten walks in faster than an unhurried elder', () => {
    const k = make('kitten');
    const e = make('elder');
    for (let i = 0; i < 20; i++) {
      k.update(100);
      e.update(100);
    }
    expect(DOOR.y - k.y).toBeGreaterThan(DOOR.y - e.y);
  });
  it('faces the way it walks and the way its seat faces when seated', () => {
    const seat = SEATS.find((s) => s.facing === -1)!;
    const v = make('kitten', undefined, seat);
    runUntil(v, () => v.state === 'waiting');
    expect(v.update(0).facing).toBe(seat.facing);
  });
});

describe('VisitorSpawner', () => {
  it('chooses a liked seat when one is free, and any free seat when not, and none when full', () => {
    const elder = visitorKind('elder');
    const soft = chooseSeat(SEATS, new Set(), elder, seq(0.1))!;
    expect(soft.tags).toContain('soft');
    const taken = new Set(SEATS.filter((s) => s.tags.includes('soft')).map((s) => s.id));
    const other = chooseSeat(SEATS, taken, elder, seq(0.1))!;
    expect(taken.has(other.id)).toBe(false);
    expect(chooseSeat(SEATS, new Set(SEATS.map((s) => s.id)), elder, seq(0.1))).toBeNull();
  });
  it('orders are weighted towards what the kind likes, and always on the menu', () => {
    const kitten = visitorKind('kitten');
    expect(chooseOrder(kitten, () => 0)).toBe('milk');
    for (let r = 0; r < 1; r += 0.05) expect(MENU.some((m) => m.id === chooseOrder(kitten, () => r))).toBe(true);
  });
  it('nobody arrives before the first delay, then one at a time, at intervals', () => {
    const sp = new VisitorSpawner(cfg, SEATS, seq(0.3));
    expect(sp.update(cfg.firstMs - 1, 0, new Set())).toBeNull();
    const first = sp.update(1, 0, new Set());
    expect(first).not.toBeNull();
    expect(sp.update(cfg.gapMs[0] - 1, 1, new Set([first!.seat.id]))).toBeNull();
    expect(sp.update(cfg.gapMs[1], 1, new Set([first!.seat.id]))).not.toBeNull();
  });
  it('who turns up grows with the café level', () => {
    const kindsAt = (level: number) => {
      const sp = new VisitorSpawner(cfg, SEATS, Math.random);
      const kinds = new Set<string>();
      for (let t = 0; t < 3_000_000; t += 100) {
        const a = sp.update(100, 0, new Set(), level); // everyone leaves at once, so only the level limits who comes
        if (a) kinds.add(a.kind.id);
      }
      return kinds;
    };
    const l1 = kindsAt(1);
    expect(l1.size).toBeGreaterThan(0);
    expect([...l1].every((id) => visitorKind(id).minLevel <= 1)).toBe(true);
    expect(kindsAt(5).size).toBe(VISITOR_KINDS.length);
  });
  it('how many may be in at once grows with the café level', () => {
    const fill = (level: number) => {
      const sp = new VisitorSpawner(cfg, SEATS, Math.random);
      const taken = new Set<string>();
      let active = 0;
      for (let t = 0; t < 1_000_000; t += 100) {
        const a = sp.update(100, active, taken, level);
        if (a) {
          taken.add(a.seat.id);
          active++;
        }
      }
      return active;
    };
    expect(fill(1)).toBe(visitorLimit(1));
    expect(fill(3)).toBe(visitorLimit(3));
    expect(fill(3)).toBeGreaterThan(fill(1));
  });
  it('a regular who is known sometimes returns: same kind, same coat, usually their favourite, never twice at once', () => {
    const book = new Regulars();
    const r = book.remember(visitorKind('elder'), 'brown', 0.9, () => 0.2);
    let returned = 0;
    let favourite = 0;
    for (let seed = 0; seed < 200; seed++) {
      const sp = new VisitorSpawner(cfg, SEATS, Math.random, book);
      const a = sp.update(cfg.firstMs, 0, new Set(), 5, new Set());
      if (a?.regular) {
        returned++;
        expect(a.regular.id).toBe(r.id);
        expect(a.kind.id).toBe('elder');
        expect(a.coatId).toBe('brown');
        if (a.order === r.favourite) favourite++;
        // already in the café: never asked to arrive again
        const again = new VisitorSpawner(cfg, SEATS, () => 0, book).update(cfg.firstMs, 1, new Set(), 5, new Set([r.id]));
        expect(again?.regular).toBeUndefined();
      }
    }
    expect(returned).toBeGreaterThan(40);
    expect(returned).toBeLessThan(160); // sometimes a stranger instead
    expect(favourite).toBeGreaterThan(returned / 2);
  });
  it('without regulars, arrivals are strangers as always', () => {
    const sp = new VisitorSpawner(cfg, SEATS, Math.random, new Regulars());
    for (let i = 0; i < 50; i++) expect(new VisitorSpawner(cfg, SEATS, Math.random, new Regulars()).update(cfg.firstMs, 0, new Set(), 5)?.regular).toBeUndefined();
    expect(sp).toBeDefined();
  });
  it('an expansion lets more guests in at once', () => {
    const fill = (bonus: number) => {
      const sp = new VisitorSpawner(cfg, SEATS.concat(SEATS.map((x) => ({ ...x, id: x.id + 'b' }))), Math.random);
      const taken = new Set<string>();
      let active = 0;
      for (let t = 0; t < 1_000_000; t += 100) {
        const a = sp.update(100, active, taken, 2, new Set(), bonus);
        if (a) {
          taken.add(a.seat.id);
          active++;
        }
      }
      return active;
    };
    expect(fill(0)).toBe(visitorLimit(2));
    expect(fill(2)).toBe(visitorLimit(2) + 2);
  });
  it('never exceeds the visitor limit and never double-books a seat', () => {
    const sp = new VisitorSpawner(cfg, SEATS, Math.random);
    const taken = new Set<string>();
    let active = 0;
    for (let t = 0; t < 600000; t += 100) {
      const a = sp.update(100, active, taken);
      if (a) {
        expect(taken.has(a.seat.id)).toBe(false);
        taken.add(a.seat.id);
        active++;
        expect(active).toBeLessThanOrEqual(cfg.maxVisitors);
      }
    }
    expect(active).toBe(Math.min(cfg.maxVisitors, visitorLimit(99), SEATS.length)); // the level's limit, or the seats there are
  });
});

describe('visitor petting and company', () => {
  const settle = (kindId: string) => {
    // Use a non-matching seat so mood starts below 1 and bonuses are visible.
    const seat = { id: 'S0:0', room: 'main' as const, x: 100, y: 350, facing: 1 as const, depth: 350, approach: { x: 100, y: 375 }, tags: [] as never[] };
    const v = new Visitor(visitorKind(kindId), seat, 'milk', cfg, [{ x: 100, y: 350 }], () => 0.5);
    v.update(100); // arrive -> settling
    v.update(cfg.settleMs); // settling -> waiting
    return v;
  };

  it('petting a seated visitor cheers them up with a cooldown, and strays are shy at first', () => {
    const stray = settle('stray');
    const before = stray.mood;
    expect(stray.pet()).toEqual({ ok: true, shy: true });
    expect(stray.mood).toBeGreaterThan(before);
    expect(stray.pet().ok).toBe(false); // on cooldown
    stray.update(3000);
    expect(stray.pet()).toEqual({ ok: true, shy: false }); // warmed up
  });

  it('nearby cats give a gentle company mood bonus while seated', () => {
    const v = settle('kitten');
    const before = v.mood;
    v.tickCompany(5000, 1);
    expect(v.mood).toBeGreaterThan(before);
    v.tickCompany(60000, 2);
    expect(v.mood).toBeLessThanOrEqual(1);
  });
});
