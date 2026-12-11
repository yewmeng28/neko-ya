import { describe, expect, it } from 'vitest';
import { Autonomy, type AutonomyContext } from './Autonomy';
import { Kitchen } from './Kitchen';
import { dishMs, dutyLabel, hostBonus, levelFor, runnerMs, StaffDuty, StaffSystem } from './Staff';
import { BARISTA_POST, MOCHI_START, OBSTACLES, WALK_BOUNDS } from '../data/cafeLayout';
import { NEUTRAL_TRAITS } from '../data/cats';
import { STAFF, staffRole } from '../data/staff';
import { recipeFor } from '../data/recipes';
import { MENU } from '../data/menu';
import { TUNING } from '../tuning';

const yuki = staffRole('yuki')!;
const cfg = TUNING.staff;
const HEARTS = (n: number) => n * TUNING.friendship.pointsPerHeart;

describe('roles', () => {
  it('the barista works the drink stations only, and can make every drink on the menu from start to finish', () => {
    for (const s of yuki.stations) expect(['pot', 'kettle', 'mixer']).toContain(s);
    const drinks = MENU.filter((m) => m.category === 'drink').map((m) => m.id);
    for (const d of drinks) for (const st of recipeFor(d).stages) expect(yuki.stations, d).toContain(st.station);
    // food and snacks are never hers
    for (const m of MENU.filter((m) => m.category !== 'drink')) expect(recipeFor(m.id).stages.some((st) => !yuki.stations.includes(st.station)), m.id).toBe(true);
  });
  it('trust unlocks work: nothing, then a trial, then skilled', () => {
    expect(levelFor(0, yuki)).toBe('none');
    expect(levelFor(yuki.trialHearts - 1, yuki)).toBe('none');
    expect(levelFor(yuki.trialHearts, yuki)).toBe('trial');
    expect(levelFor(yuki.skilledHearts, yuki)).toBe('skilled');
    expect(STAFF.every((r) => r.trialHearts < r.skilledHearts)).toBe(true);
  });
  it('a skilled worker is quicker than a trial one', () => {
    expect(dishMs('skilled', cfg)).toBeLessThan(dishMs('trial', cfg));
  });
});

describe('StaffDuty', () => {
  it('works only once she trusts the player enough', () => {
    const d = new StaffDuty(yuki, cfg);
    expect(d.update(0, 1, 0).onDuty).toBe(false);
    expect(d.update(0, 1, 0).reason).toBe('not-yet');
    expect(d.update(2, 1, 0).onDuty).toBe(true);
  });
  it('rests when tired and returns only once properly rested (no flicker at the boundary)', () => {
    const d = new StaffDuty(yuki, cfg);
    expect(d.update(3, 0.5, 0.2).onDuty).toBe(true);
    expect(d.update(3, cfg.tiredBelow - 0.01, 0.2)).toMatchObject({ onDuty: false, reason: 'tired' });
    expect(d.update(3, cfg.tiredBelow + 0.05, 0.2).onDuty).toBe(false); // a little better is not enough
    expect(d.update(3, cfg.restedAt, 0.2).onDuty).toBe(true);
  });
  it('stops when hungry and returns once fed', () => {
    const d = new StaffDuty(yuki, cfg);
    expect(d.update(3, 1, cfg.hungryAbove + 0.01)).toMatchObject({ onDuty: false, reason: 'hungry' });
    expect(d.update(3, 1, cfg.hungryAbove - 0.05).onDuty).toBe(false);
    expect(d.update(3, 1, cfg.fedAt).onDuty).toBe(true);
  });
  it('a rested but hungry cat stays off until fed, and a fed but tired one until rested', () => {
    const d = new StaffDuty(yuki, cfg);
    d.update(3, 0.1, 0.9); // tired and hungry
    expect(d.update(3, 1, 0.9).onDuty).toBe(false); // rested, still hungry
    expect(d.update(3, 1, 0.2).onDuty).toBe(true);
  });
  it('the hunger and energy thresholds leave room to work', () => {
    expect(cfg.restedAt).toBeGreaterThan(cfg.tiredBelow);
    expect(cfg.fedAt).toBeLessThan(cfg.hungryAbove);
  });
});

describe('Kitchen staff jobs', () => {
  const make = () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    return k;
  };
  it('staff leave an order alone until it has waited a little, so the player can make it by hand', () => {
    const k = make();
    expect(k.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs)).toBeNull();
    k.update(cfg.noticeMs);
    expect(k.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs)?.id).toBe(1);
  });
  it('she takes only what she can make', () => {
    const k = new Kitchen();
    k.addTicket(1, 'tuna', 'grey');
    k.update(1e5);
    expect(k.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs)).toBeNull();
  });
  it('she makes the dish by herself in the time it takes, and it lands on the shelf', () => {
    const k = make();
    k.update(cfg.noticeMs);
    k.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs);
    expect(k.staffBusy('yuki')).toBe(true);
    expect(k.update(7999)).toEqual([]);
    expect(k.update(1)).toEqual([{ type: 'ready', station: 'pot', ticketId: 1, item: 'milk' }]);
    expect(k.hasDishFor(1)).toBe(true);
    expect(k.staffBusy('yuki')).toBe(false);
  });
  it('the player cannot tap a dish a cat is making, and cannot start it again', () => {
    const k = make();
    k.update(cfg.noticeMs);
    k.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs);
    expect(k.tap('pot').result.counted).toBe(false);
    expect(k.start(1)).toEqual({ ok: false, reason: 'started' });
  });
  it('one dish at a time per cat, and not at a station the player is using', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    k.addTicket(2, 'tea', 'grey');
    k.update(cfg.noticeMs);
    expect(k.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs)?.id).toBe(1);
    expect(k.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs)).toBeNull(); // busy
    const k2 = new Kitchen();
    k2.addTicket(1, 'milk', 'grey');
    k2.addTicket(2, 'milk', 'grey');
    k2.start(1); // the player has the pot
    k2.update(cfg.noticeMs);
    expect(k2.staffTake('yuki', yuki.stations, 8000, cfg.noticeMs)).toBeNull();
  });
});

describe('StaffSystem', () => {
  const happy = { friendship: HEARTS(3), energy: 0.9, hunger: 0.2 };
  const kitchenWith = (...items: string[]) => {
    const k = new Kitchen();
    items.forEach((it, i) => k.addTicket(i + 1, it, 'grey'));
    k.update(cfg.noticeMs);
    return k;
  };

  it('puts a trusted, rested barista at her post, and does nothing until she is there', () => {
    const sys = new StaffSystem(cfg);
    const k = kitchenWith('milk');
    let r = sys.update(k, { yuki: happy });
    expect(r.directives.yuki).toEqual({ atPost: true, rest: false });
    expect(r.started).toEqual([]); // not at the post yet
    sys.setAtPost('yuki', true);
    r = sys.update(k, { yuki: happy });
    expect(r.started.map((s) => s.ticket.id)).toEqual([1]);
  });
  it('an untrusted cat is left alone to be a cat', () => {
    const sys = new StaffSystem(cfg);
    sys.setAtPost('yuki', true);
    const r = sys.update(kitchenWith('milk'), { yuki: { ...happy, friendship: HEARTS(1) } });
    expect(r.directives.yuki).toEqual({ atPost: false, rest: false });
    expect(r.started).toEqual([]);
    expect(dutyLabel(yuki, sys.duty('yuki'))).toContain('2 hearts');
  });
  it('a tired barista is sent to nap, but finishes the dish in her hands first', () => {
    const sys = new StaffSystem(cfg);
    sys.setAtPost('yuki', true);
    const k = kitchenWith('milk');
    sys.update(k, { yuki: happy }); // takes the order
    const r = sys.update(k, { yuki: { ...happy, energy: 0.05 } });
    expect(r.directives.yuki).toEqual({ atPost: true, rest: true }); // still at her post until the dish is done
    k.update(1e5);
    expect(sys.update(k, { yuki: { ...happy, energy: 0.05 } }).directives.yuki).toEqual({ atPost: false, rest: true });
    expect(dutyLabel(yuki, sys.duty('yuki'))).toContain('resting');
  });
  it('a missing cat is skipped', () => {
    const sys = new StaffSystem(cfg);
    expect(sys.update(new Kitchen(), {}).directives).toEqual({});
  });
});

describe('Autonomy posts', () => {
  const layout = { bounds: WALK_BOUNDS, obstacles: OBSTACLES };
  const make = () => new Autonomy(TUNING.autonomy, NEUTRAL_TRAITS, layout, MOCHI_START, () => 0.5, undefined, 0);
  const ctx = (extra: Partial<AutonomyContext> = {}): AutonomyContext => ({ hunger: 0.3, food: null, water: null, ...extra });
  const run = (a: Autonomy, ms: number, c: AutonomyContext, from = 0) => {
    let out = a.update(from, false, c);
    for (let t = from + 50; t <= from + ms; t += 50) out = a.update(t, false, c);
    return out;
  };

  it('walks to a post and stands there, facing the right way', () => {
    const a = make();
    const out = run(a, 30000, ctx({ post: BARISTA_POST }));
    expect(out.state).toBe('work');
    expect(out.x).toBeCloseTo(BARISTA_POST.x, 0);
    expect(out.y).toBeCloseTo(BARISTA_POST.y, 0);
    expect(out.facing).toBe(BARISTA_POST.facing);
    expect(out.anim).toBe('idle');
  });
  it('stays at the post for as long as it is held, and goes back to his own business when it is withdrawn', () => {
    const a = make();
    run(a, 30000, ctx({ post: BARISTA_POST }));
    expect(run(a, 60000, ctx({ post: BARISTA_POST }), 30050).state).toBe('work');
    const out = run(a, 20000, ctx(), 90100);
    expect(out.state).not.toBe('work');
  });
  it('working tires her more than sitting but far less than walking', () => {
    const c = TUNING.autonomy;
    expect(c.drainWorkPerSec).toBeGreaterThan(c.drainSitPerSec);
    expect(c.drainWorkPerSec).toBeLessThan(c.drainWalkPerSec);
  });
  it('a post she cannot walk straight to is ignored (she does not walk through furniture)', () => {
    const a = new Autonomy(TUNING.autonomy, NEUTRAL_TRAITS, layout, { x: 78, y: 500 }, () => 0.5, undefined, 0);
    // from below table 0, the straight line to a spot behind the table would cross it
    const behind = { x: 78, y: 400, facing: 1 as const };
    const out = run(a, 20000, ctx({ post: behind }));
    expect(out.state).not.toBe('work');
  });
  it('a cat due a rest naps far more readily', () => {
    const naps = (rest: boolean) => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        let s = seed;
        const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        const a = new Autonomy(TUNING.autonomy, NEUTRAL_TRAITS, layout, MOCHI_START, rng, undefined, 0);
        a.energy = 0.3;
        const out = run(a, 12000, ctx({ rest }));
        if (out.state === 'sleep') n++;
      }
      return n;
    };
    expect(naps(true)).toBeGreaterThan(naps(false));
  });
});

describe('training', () => {
  it('a trained barista takes proportionally less time over a dish', () => {
    const k = new Kitchen();
    k.addTicket(1, 'milk', 'grey');
    k.update(cfg.noticeMs);
    const sys = new StaffSystem(cfg, () => 0.5);
    sys.setAtPost('yuki', true);
    const r = sys.update(k, { yuki: { friendship: HEARTS(2), energy: 1, hunger: 0.1 } });
    expect(r.started.length).toBe(1);
    expect(k.jobs.pot?.staff?.totalMs).toBe(cfg.trialDishMs * 0.5);
  });
});

describe('host and runner roles', () => {
  const trusted = { friendship: HEARTS(2), energy: 0.9, hunger: 0.2 };
  const skilled = { friendship: HEARTS(4), energy: 0.9, hunger: 0.2 };

  it('Mochi (host) boosts visitor mood while on duty at his post, and comforts shy strays extra', () => {
    const sys = new StaffSystem(cfg);
    const k = new Kitchen();
    sys.update(k, { mochi: trusted });
    expect(sys.hostMoodBonus(false)).toBe(0); // not at post yet
    sys.setAtPost('mochi', true);
    expect(sys.hostMoodBonus(false)).toBeCloseTo(cfg.hostTrialBonus);
    expect(sys.hostMoodBonus(true)).toBeCloseTo(cfg.hostTrialBonus + cfg.hostShyBonus);
    sys.update(k, { mochi: skilled });
    expect(sys.hostMoodBonus(false)).toBeCloseTo(cfg.hostSkilledBonus);
    expect(hostBonus('skilled', cfg, false, 0.75)).toBeGreaterThan(hostBonus('skilled', cfg, false, 1));
  });

  it('Kuro (runner) delivers ready dishes from the shelf once on duty at his post', () => {
    const sys = new StaffSystem(cfg);
    const k = new Kitchen();
    k.addTicket(7, 'milk', 'grey');
    k.update(cfg.noticeMs);
    k.staffTake('yuki', yuki.stations, 1000, cfg.noticeMs);
    k.update(1000); // dish for visitor 7 is now ready on the shelf
    expect(k.hasDishFor(7)).toBe(true);

    sys.setAtPost('kuro', true);
    const r1 = sys.update(k, { kuro: trusted }, runnerMs('trial', cfg) - 100, [7]);
    expect(r1.deliveries).toEqual([]);
    const r2 = sys.update(k, { kuro: trusted }, 100, [7]);
    expect(r2.deliveries).toEqual([{ catId: 'kuro', visitorId: 7 }]);
  });

  it('a skilled or trained runner delivers faster than a trial runner', () => {
    expect(runnerMs('skilled', cfg)).toBeLessThan(runnerMs('trial', cfg));
  });
});
