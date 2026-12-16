import { beforeEach, describe, expect, it } from 'vitest';
import { AISLE_X, ANNEX_ENTRY_X, ANNEX_OFFSET, DOOR, MAIN_EXIT_X, PASSAGE_Y, roomOf, FIXED_OBSTACLES, MOCHI_START, BARISTA_POST, FOOD_SPOT, WATER_SPOT, SLOTS, WALK_BOUNDS, inboundRoute, OBSTACLES } from '../data/cafeLayout';
import { CATS } from '../data/cats';
import { UPGRADES } from '../data/upgrades';
import { FURNITURE, STARTING_OWNED, STARTING_PLACED, furniture } from '../data/furniture';
import { COATS, VISITOR_KINDS } from '../data/visitors';
import { TUNING } from '../tuning';
import { Economy } from './Economy';
import { Autonomy } from './Autonomy';
import { NEUTRAL_TRAITS } from '../data/cats';
import { clearSpotFor, escapeRect, segmentIntersectsRect, pointInRect } from './geometry';
import { Room, defaultRoom, furnitureFor } from './Room';
import { resetRoom, room as liveRoom, placeFurniture, pickUpFurniture, setRoom } from '../state/roomState';

/** A room with every slot filled with the biggest thing that fits it (the most crowded the café can get). */
const ALL_EXPANSIONS = new Set(['expand-nook', 'expand-terrace']);
function fullRoom(): Room {
  const r = new Room({ owned: {}, placed: {} });
  r.bindExpansions(() => ALL_EXPANSIONS); // every expansion bought, so every spot exists
  for (const s of SLOTS) {
    const biggest = furnitureFor(s.size).filter((f) => f.seats.length || f.footprint).pop() ?? furnitureFor(s.size)[0];
    r.state.owned[biggest.id] = (r.state.owned[biggest.id] ?? 0) + 1;
    r.state.placed[s.id] = biggest.id;
  }
  return r;
}

describe('furniture data', () => {
  it('has unique ids, a fair price and a first-level choice for every kind of slot', () => {
    expect(new Set(FURNITURE.map((f) => f.id)).size).toBe(FURNITURE.length);
    for (const f of FURNITURE) {
      expect(f.price).toBeGreaterThan(0);
      expect(f.parts.length).toBeGreaterThan(0);
    }
    for (const size of ['large', 'small', 'wall'] as const) {
      expect(FURNITURE.some((f) => f.size === size && f.minLevel === 1), size).toBe(true);
      expect(SLOTS.some((s) => s.size === size), size).toBe(true);
    }
  });
  it('the starting café owns and has placed what it always had, in slots that exist and fit', () => {
    for (const [slotId, id] of Object.entries(STARTING_PLACED)) {
      expect(SLOTS.find((s) => s.id === slotId)!.size).toBe(furniture(id)!.size);
    }
    for (const id of Object.values(STARTING_PLACED)) expect(STARTING_OWNED[id]).toBeGreaterThan(0);
  });
  it('every seat quality a visitor likes is offered by some furniture or slot, so everyone can be pleased', () => {
    const offered = new Set<string>();
    for (const f of FURNITURE) for (const s of f.seats) s.tags.forEach((t) => offered.add(t));
    for (const s of SLOTS) s.tags.forEach((t) => offered.add(t));
    for (const k of VISITOR_KINDS) expect(k.likes.some((t) => offered.has(t)), k.id).toBe(true);
    expect(COATS.length).toBeGreaterThan(0);
  });
  it('seat qualities that visitors like each need an upgrade of the café at some level (no kind has only unavailable seats at level 1)', () => {
    const level1 = new Set<string>();
    for (const f of FURNITURE.filter((f) => f.minLevel === 1)) for (const s of f.seats) s.tags.forEach((t) => level1.add(t));
    for (const s of SLOTS) s.tags.forEach((t) => level1.add(t)); // a quiet corner needs only a seat there
    for (const k of VISITOR_KINDS.filter((k) => k.minLevel === 1)) expect(k.likes.some((t) => level1.has(t)), k.id).toBe(true);
  });
});

describe('the room as it begins', () => {
  it('has six seats: two at each table and a cushion each, the same as the café always had', () => {
    const seats = new Room().seats();
    expect(seats.map((s) => s.id)).toEqual(['L1:0', 'L1:1', 'L2:0', 'L2:1', 'S1:0', 'S2:0']);
    expect(seats[0].tags.sort()).toEqual(['quiet', 'table']); // the left table is the quiet one
    expect(seats[2].tags).toEqual(['table']);
    expect(seats[5].tags.sort()).toEqual(['quiet', 'soft']);
  });
  it('its footprints are exactly the obstacles the café started with', () => {
    expect([...new Room().footprints(), ...FIXED_OBSTACLES]).toEqual(OBSTACLES);
  });
});

describe('placing furniture', () => {
  let r: Room;
  beforeEach(() => {
    r = new Room();
  });

  it('places something that is owned, free, the right size and in an empty slot', () => {
    r.state.owned.igloo = 1;
    expect(r.canPlace('S3', 'igloo')).toEqual({ ok: true });
    expect(r.place('S3', 'igloo')).toEqual({ ok: true });
    expect(r.furnitureAt('S3')?.id).toBe('igloo');
    expect(r.freeCount('igloo')).toBe(0);
  });
  it('refuses the wrong size, an occupied slot, and furniture that is not free or does not exist', () => {
    r.state.owned.igloo = 1;
    expect(r.canPlace('W1', 'igloo')).toEqual({ ok: false, reason: 'size' });
    expect(r.canPlace('S1', 'igloo')).toEqual({ ok: false, reason: 'occupied' });
    expect(r.canPlace('S3', 'window-perch')).toEqual({ ok: false, reason: 'size' });
    expect(r.canPlace('S3', 'scratching-post')).toEqual({ ok: false, reason: 'none-free' });
    expect(r.canPlace('S3', 'sofa')).toEqual({ ok: false, reason: 'unknown' });
    expect(r.canPlace('Z9', 'igloo')).toEqual({ ok: false, reason: 'unknown' });
  });
  it('picking up returns it to the store, and it can be placed elsewhere (moving)', () => {
    expect(r.pickUp('S1')).toEqual({ ok: true });
    expect(r.furnitureAt('S1')).toBeNull();
    expect(r.freeCount('cushion')).toBe(1);
    expect(r.place('S3', 'cushion')).toEqual({ ok: true });
    expect(r.pickUp('S1')).toEqual({ ok: false, reason: 'empty' });
  });
  it('cannot lift furniture a cat is sitting on or heading for, only furniture nobody is using', () => {
    expect(r.pickUp('L1', new Set(['L1:1']))).toEqual({ ok: false, reason: 'in-use' });
    expect(r.furnitureAt('L1')?.id).toBe('tuna-bar');
    expect(r.pickUp('L1', new Set(['L2:0']))).toEqual({ ok: true });
    // "L1" must not be mistaken for a slot whose id merely starts with it
    expect(r.inUse('S1', new Set(['S10:0']))).toBe(false);
  });
  it('seats follow what is placed: pick up a table and its seats go; add a perch and its seat appears', () => {
    r.pickUp('L2');
    expect(r.seats().some((s) => s.id.startsWith('L2'))).toBe(false);
    r.state.owned['window-perch'] = 1;
    r.place('W1', 'window-perch');
    const perch = r.seats().find((s) => s.id === 'W1:0')!;
    expect(perch.tags.sort()).toEqual(['high', 'quiet', 'sunny']); // the perch's own qualities and the quiet corner's
  });
  it('the version goes up with every change, so a scene knows to redraw', () => {
    const v = r.version;
    r.pickUp('S1');
    expect(r.version).toBeGreaterThan(v);
    const v2 = r.version;
    r.canPlace('S1', 'cushion');
    r.pickUp('S1'); // nothing there: no change
    expect(r.version).toBe(v2);
  });
});

describe('buying furniture', () => {
  it('costs the price in fish and goes into the store', () => {
    const e = new Economy();
    e.earn(30);
    const r = new Room();
    expect(r.buy('cushion', e)).toEqual({ ok: true });
    expect(e.fish).toBe(30 - furniture('cushion')!.price);
    expect(r.ownedCount('cushion')).toBe(3);
    expect(r.freeCount('cushion')).toBe(1);
  });
  it('needs the fish and the café level', () => {
    const e = new Economy();
    const r = new Room();
    expect(r.buy('cushion', e)).toEqual({ ok: false, reason: 'poor' });
    e.earn(1000);
    expect(r.buy('raised-shelf', e)).toEqual({ ok: false, reason: 'level' });
    expect(r.buy('nothing', e)).toEqual({ ok: false, reason: 'unknown' });
    expect(e.fish).toBe(1000);
  });
});

describe('what furniture does', () => {
  it('scratching posts slow the residents\' mood fading, with a limit', () => {
    const r = new Room();
    expect(r.residentHappinessFactor).toBe(1);
    r.state.owned['scratching-post'] = 4;
    r.place('S3', 'scratching-post');
    expect(r.residentHappinessFactor).toBeCloseTo(0.8);
    r.place('S4', 'scratching-post');
    r.pickUp('S1');
    r.pickUp('S2');
    r.place('S1', 'scratching-post');
    r.place('S2', 'scratching-post');
    expect(r.residentHappinessFactor).toBe(0.5); // four posts would be 0.41: never below the limit
  });
  it('an aquarium makes visitors a little happier, with a limit', () => {
    const r = new Room();
    expect(r.visitorMoodBonus).toBe(0);
    r.state.owned.aquarium = 2;
    r.place('W1', 'aquarium');
    expect(r.visitorMoodBonus).toBeCloseTo(0.05);
    r.place('W2', 'aquarium');
    expect(r.visitorMoodBonus).toBeCloseTo(0.1);
  });
  it('seat qualities decide the fit: an igloo suits a stray and a perch a wanderer', () => {
    const r = new Room({ owned: { igloo: 1, 'window-perch': 1, 'raised-shelf': 1 }, placed: { S3: 'igloo', W2: 'window-perch', L1: 'raised-shelf' } });
    const seats = r.seats();
    const has = (id: string, tag: string) => seats.find((s) => s.id === id)!.tags.includes(tag as never);
    expect(has('S3:0', 'enclosed')).toBe(true);
    expect(has('W2:0', 'sunny')).toBe(true);
    expect(has('L1:0', 'premium')).toBe(true);
  });
});

describe('loading a saved room', () => {
  it('keeps what makes sense and drops what does not', () => {
    const r = new Room();
    r.load({
      owned: { cushion: 1, igloo: 2, sofa: 5, 'tuna-bar': -1 },
      placed: { S1: 'cushion', S2: 'cushion', S3: 'igloo', W1: 'igloo', Z9: 'cushion', L1: 'tuna-bar' },
    });
    expect(r.state.owned).toEqual({ cushion: 1, igloo: 2 });
    // S2 would be a second cushion with only one owned; W1 is the wrong size; Z9 is no slot; tuna-bar is not owned
    expect(r.state.placed).toEqual({ S1: 'cushion', S3: 'igloo' });
  });
  it('a snapshot is a copy', () => {
    const r = new Room();
    const s = r.snapshot();
    s.placed.S1 = 'x';
    s.owned.cushion = 99;
    expect(r.state).toEqual(defaultRoom());
  });
});

describe('the café layout stays walkable however it is furnished', () => {
  const room = fullRoom();
  /** Everything in the way, in the shared world (the annex lies to the right of the main room). */
  const mainFootprints = [...room.footprints('main'), ...FIXED_OBSTACLES];
  const world = [...mainFootprints, ...room.footprints('annex').map((r) => ({ ...r, x: r.x + ANNEX_OFFSET }))];
  const local = (seat: { room: string; approach: { x: number; y: number } }) => ({ x: seat.approach.x - (seat.room === 'annex' ? ANNEX_OFFSET : 0), y: seat.approach.y });

  it('no two pieces overlap, in either room', () => {
    for (let i = 0; i < world.length; i++) {
      for (let j = i + 1; j < world.length; j++) {
        const a = world[i];
        const b = world[j];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `footprints ${i} and ${j}`).toBe(true);
      }
    }
  });
  it('every seat and its approach is on clear floor or in its own furniture, never inside something else', () => {
    for (const seat of room.seats()) {
      const p = local(seat);
      expect(pointInRect(WALK_BOUNDS, p.x, p.y), `${seat.id} approach on the floor`).toBe(true);
      for (const o of world) expect(pointInRect(o, seat.approach.x, seat.approach.y), `${seat.id} approach clear`).toBe(false);
    }
  });
  it('the walk to every seat, with every slot of both rooms full, crosses no furniture', () => {
    for (const seat of room.seats()) {
      const route = inboundRoute(seat.approach, seat.room);
      for (let i = 0; i + 1 < route.length; i++) {
        for (const o of world) {
          expect(segmentIntersectsRect(route[i].x, route[i].y, route[i + 1].x, route[i + 1].y, o), `${seat.id} leg ${i}`).toBe(false);
        }
      }
    }
  });
  it('the passage between the rooms is clear in both, so the walk to the annex never goes through anything', () => {
    for (const o of world) expect(segmentIntersectsRect(AISLE_X, PASSAGE_Y, ANNEX_OFFSET + AISLE_X, PASSAGE_Y, o)).toBe(false);
  });
  it('the cats\' own places stay clear: bowls, the barista post, and where residents start', () => {
    const spots = [FOOD_SPOT, WATER_SPOT, BARISTA_POST, MOCHI_START, ...CATS.map((c) => c.start)];
    for (const p of spots) for (const o of mainFootprints) expect(pointInRect(o, p.x, p.y), `(${p.x},${p.y})`).toBe(false);
  });
  it('residents can always reach their bowls: no furniture sits on the straight walk between the bowls and the rug', () => {
    for (const o of mainFootprints) {
      expect(segmentIntersectsRect(FOOD_SPOT.x, FOOD_SPOT.y, MOCHI_START.x, MOCHI_START.y, o)).toBe(false);
      expect(segmentIntersectsRect(WATER_SPOT.x, WATER_SPOT.y, MOCHI_START.x, MOCHI_START.y, o)).toBe(false);
    }
  });
  it('every level-1 purchase makes the café more attractive, not less (seat count only grows)', () => {
    expect(room.seats().length).toBeGreaterThan(new Room().seats().length);
    expect(TUNING.visitors.maxVisitors).toBeLessThanOrEqual(room.seats().length + 2);
  });
});

describe('the shared room state keeps the cats\' obstacles current', () => {
  beforeEach(() => resetRoom());
  it('starts as the café always was', () => {
    expect(OBSTACLES.length).toBe(3);
  });
  it('lifting a table frees the floor; placing an igloo takes some', () => {
    const before = OBSTACLES.length;
    expect(pickUpFurniture('L1', new Set()).ok).toBe(true);
    expect(OBSTACLES.length).toBe(before - 1);
    liveRoom.state.owned.igloo = 1;
    expect(placeFurniture('S3', 'igloo')).toBe(true);
    expect(OBSTACLES.length).toBe(before);
  });
  it('a refused placement changes nothing', () => {
    const before = [...OBSTACLES];
    expect(placeFurniture('S1', 'igloo')).toBe(false);
    expect(OBSTACLES).toEqual(before);
  });
  it('loading a room updates them too', () => {
    setRoom({ owned: {}, placed: {} });
    expect(OBSTACLES).toEqual(FIXED_OBSTACLES);
    resetRoom();
    expect(OBSTACLES.length).toBe(3);
  });
});

describe('stepping out of new furniture', () => {
  it('a point inside a rectangle leaves by the nearest side; one outside stays', () => {
    const r = { x: 100, y: 100, w: 60, h: 40 };
    expect(escapeRect(110, 120, r)).toEqual({ x: 98, y: 120 }); // nearest the left edge
    expect(escapeRect(150, 120, r)).toEqual({ x: 162, y: 120 });
    expect(escapeRect(130, 103, r)).toEqual({ x: 130, y: 98 });
    expect(escapeRect(130, 138, r)).toEqual({ x: 130, y: 142 });
    expect(escapeRect(10, 10, r)).toEqual({ x: 10, y: 10 });
  });
  it('a cat standing where furniture is placed ends up on clear floor, and a cat elsewhere is left alone', () => {
    const r = new Room({ owned: { igloo: 1 }, placed: { S3: 'igloo' } });
    const obstacles = [...r.footprints(), ...FIXED_OBSTACLES];
    const home = { x: 180, y: 340 };
    const onIt = clearSpotFor({ x: 60, y: 545 }, obstacles, WALK_BOUNDS, home);
    expect(obstacles.some((o) => pointInRect(o, onIt.x, onIt.y))).toBe(false);
    expect(pointInRect(WALK_BOUNDS, onIt.x, onIt.y)).toBe(true);
    expect(clearSpotFor({ x: 200, y: 400 }, obstacles, WALK_BOUNDS, home)).toEqual({ x: 200, y: 400 });
  });
  it('falls back to home if there is nowhere sensible', () => {
    const wall = [{ x: 0, y: 0, w: 1000, h: 1000 }];
    expect(clearSpotFor({ x: 50, y: 350 }, wall, WALK_BOUNDS, { x: 180, y: 340 })).toEqual({ x: 180, y: 340 });
  });
  it('an autonomy brain can be relocated and carries on from the new spot', () => {
    const a = new Autonomy(TUNING.autonomy, NEUTRAL_TRAITS, { bounds: WALK_BOUNDS, obstacles: OBSTACLES }, { x: 180, y: 340 }, () => 0.5, undefined, 0);
    a.update(0, false);
    a.relocate(60, 420);
    const out = a.update(100, false);
    expect(out.x).toBe(60);
    expect(out.y).toBe(420);
    expect(out.state).toBe('sit');
  });
});

describe('the annex and its expansions', () => {
  it('the annex spots only exist once the annex is built, and the terrace adds to them', () => {
    const r = new Room();
    expect(r.slots().map((s) => s.id)).toEqual(['L1', 'L2', 'S1', 'S2', 'S3', 'S4', 'W1', 'W2']);
    expect(r.hasAnnex).toBe(false);
    r.bindExpansions(() => new Set(['expand-nook']));
    expect(r.hasAnnex).toBe(true);
    expect(r.slots('annex').map((s) => s.id)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
    expect(r.slots('main').length).toBe(8);
    r.bindExpansions(() => ALL_EXPANSIONS);
    expect(r.slots('annex').length).toBe(9);
  });
  it('every slot that needs an expansion names a real one, and every expansion opens somewhere to put things', () => {
    const real = new Set(UPGRADES.filter((u) => u.effect.type === 'expansion').map((u) => u.id));
    for (const s of SLOTS) if (s.expansion) expect(real.has(s.expansion), s.id).toBe(true);
    for (const id of real) expect(SLOTS.some((s) => s.expansion === id), id).toBe(true);
    // the main room never changes: all its spots are there from the start
    expect(SLOTS.filter((s) => roomOf(s) === 'main').every((s) => !s.expansion)).toBe(true);
  });
  it('furniture cannot go in a spot that is not there yet, and gives no seats until it is', () => {
    const r = new Room({ owned: { cushion: 3 }, placed: {} });
    expect(r.canPlace('A3', 'cushion')).toEqual({ ok: false, reason: 'locked' });
    r.bindExpansions(() => new Set(['expand-nook']));
    expect(r.place('A3', 'cushion')).toEqual({ ok: true });
    expect(r.seats().map((s) => s.id)).toContain('A3:0');
    r.bindExpansions(() => new Set());
    expect(r.seats().map((s) => s.id)).not.toContain('A3:0');
    expect(r.state.placed.A3).toBe('cushion'); // nothing is lost
  });
  it('annex seats are in the shared world, to the right of the main room, and say which room they are in', () => {
    const r = new Room({ owned: { cushion: 1 }, placed: { A3: 'cushion' } });
    r.bindExpansions(() => ALL_EXPANSIONS);
    const seat = r.seats().find((s) => s.id === 'A3:0')!;
    expect(seat.room).toBe('annex');
    expect(seat.x).toBe(ANNEX_OFFSET + 110);
    expect(seat.approach.x).toBe(ANNEX_OFFSET + 110);
    expect(new Room().seats().every((s) => s.room === 'main' && s.x < ANNEX_OFFSET)).toBe(true);
  });
  it('the annex\'s furniture is not in the main room\'s way: obstacles are per room', () => {
    const r = new Room({ owned: { igloo: 1 }, placed: { A3: 'igloo' } });
    r.bindExpansions(() => ALL_EXPANSIONS);
    expect(r.footprints('main')).toEqual([]); // the igloo is in the annex: nothing in the main room's way
    expect(r.footprints('annex').length).toBe(1);
  });
  it('a save made with furniture in an annex spot keeps it when loaded', () => {
    const r = new Room();
    r.load({ owned: { cushion: 1 }, placed: { A3: 'cushion' } });
    expect(r.state.placed.A3).toBe('cushion');
  });
  it('touch() tells the scene to redraw', () => {
    const r = new Room();
    const v = r.version;
    r.touch();
    expect(r.version).toBeGreaterThan(v);
  });
  it('the café with every expansion has many more seats than the starting one', () => {
    expect(fullRoom().seats().length).toBeGreaterThanOrEqual(new Room().seats().length + 8);
  });
  it('a guest going to the annex walks out of the main room on one side and in on the other, along the passage', () => {
    const route = inboundRoute({ x: ANNEX_OFFSET + 110, y: 420 }, 'annex');
    expect(route[0]).toEqual(DOOR);
    expect(route.some((p) => p.x === MAIN_EXIT_X && p.y === PASSAGE_Y)).toBe(true);
    expect(route.some((p) => p.x === ANNEX_OFFSET + ANNEX_ENTRY_X && p.y === PASSAGE_Y)).toBe(true);
  });
});
