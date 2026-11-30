import type { PettingConfig } from '../tuning';
import type { ZoneName } from '../data/petZones';

export type Gesture = 'none' | 'rest' | 'stroke' | 'scratch';

export interface PetState {
  touching: boolean;
  /** The zone the finger is on (with hysteresis), or null when it is off the cat. */
  zone: ZoneName | null;
  /** Smoothed 0..1: how much the cat is enjoying it. Rises quickly, fades slowly. */
  intensity: number;
  gesture: Gesture;
  /** Smoothed finger speed in frame px/s. */
  speed: number;
}

/**
 * Turns a stream of finger positions into petting feel. Pure: no Phaser, no clock of its own.
 * Coordinates are in the cat's frame space (see data/petZones); times are in milliseconds.
 *
 *   down(t, x, y) / move(t, x, y) / up(t)   feed the finger
 *   update(t)                               advance smoothing; returns the current PetState
 *
 * It recognises the zone under the finger, how fast it moves, whether it is scratching
 * (short back-and-forth) or stroking (longer sweeps), and outputs one smoothed intensity.
 */
export class PettingSystem {
  /** Finger travel (frame px) accumulated while over a zone. Feeds friendship later. */
  totalDistance = 0;

  /**
   * Speeds and distances are tuned for a cat drawn at 2x (see TUNING.petting). A bigger cat means the
   * same finger movement covers fewer cat pixels, so the controller sets this to (draw scale / 2) and
   * finger movement is converted to the reference scale before it is measured. Zones still use the
   * raw cat-frame coordinates. Result: petting feels the same whatever size the cat is shown at.
   */
  distanceScale = 1;

  private touching = false;
  private x = 0;
  private y = 0;
  private lastMoveT = 0;
  private lastT = 0;
  private speed = 0;
  private intensity = 0;
  private zone: ZoneName | null = null;
  private candidate: ZoneName | null = null;
  private candidateSince = 0;
  private reversals: number[] = [];
  private lastAxis: 'x' | 'y' | null = null;
  private lastSign = 0;
  private run = 0;

  constructor(
    private readonly cfg: PettingConfig,
    private readonly zoneAt: (x: number, y: number) => ZoneName | null,
  ) {}

  down(t: number, x: number, y: number): void {
    this.touching = true;
    this.x = x;
    this.y = y;
    this.lastMoveT = t;
    this.lastT = t;
    this.speed = 0;
    this.run = 0;
    this.lastAxis = null;
    this.lastSign = 0;
    this.reversals = [];
    this.zone = this.zoneAt(x, y);
    this.candidate = null;
  }

  move(t: number, x: number, y: number): void {
    if (!this.touching) return;
    const dx = (x - this.x) * this.distanceScale;
    const dy = (y - this.y) * this.distanceScale;
    const dist = Math.hypot(dx, dy);
    const dt = Math.max(1, t - this.lastMoveT);

    if (dist > 0) {
      const inst = (dist / dt) * 1000;
      this.speed += (inst - this.speed) * Math.min(1, dt / this.cfg.speedTauMs);
      if (this.zone) this.totalDistance += dist;
      this.trackDirection(t, dx, dy);
    }

    this.x = x;
    this.y = y;
    this.lastMoveT = t;
    this.observeZone(t, this.zoneAt(x, y));
  }

  up(_t: number): void {
    this.touching = false;
    this.candidate = null;
  }

  update(t: number): PetState {
    const dt = Math.max(0, t - this.lastT);
    this.lastT = t;

    // A finger that stops moving stops "being fast" even though no move events arrive.
    if (t - this.lastMoveT > this.cfg.speedTauMs) this.speed *= Math.exp(-dt / 150);
    this.reversals = this.reversals.filter((r) => t - r <= this.cfg.reversalWindowMs);

    const gesture = this.gesture();
    let target = 0;
    if (this.touching && this.zone) {
      const moving = this.speed >= this.cfg.restSpeed;
      const base = moving
        ? this.cfg.restLevel + (1 - this.cfg.restLevel) * Math.min(1, this.speed / this.cfg.fastSpeed)
        : this.cfg.restLevel;
      const bonus = gesture === 'scratch' ? this.cfg.scratchBonus : 0;
      target = Math.min(1, (base + bonus) * this.cfg.zoneGain[this.zone]);
    }
    const tau = target > this.intensity ? this.cfg.riseMs : this.cfg.fallMs;
    this.intensity += (target - this.intensity) * (1 - Math.exp(-dt / tau));

    return { touching: this.touching, zone: this.zone, intensity: this.intensity, gesture, speed: this.speed };
  }

  private gesture(): Gesture {
    if (!this.touching) return 'none';
    if (this.speed < this.cfg.restSpeed) return 'rest';
    return this.reversals.length >= 2 ? 'scratch' : 'stroke';
  }

  /** Count direction reversals along the dominant axis: the signature of scratching. */
  private trackDirection(t: number, dx: number, dy: number): void {
    const axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    const comp = axis === 'x' ? dx : dy;
    const sign = Math.sign(comp);
    if (axis === this.lastAxis && sign !== 0 && this.lastSign !== 0 && sign !== this.lastSign) {
      if (this.run >= this.cfg.minReversalRun) this.reversals.push(t);
      this.run = Math.abs(comp);
    } else if (axis !== this.lastAxis) {
      this.run = Math.abs(comp);
    } else {
      this.run += Math.abs(comp);
    }
    this.lastAxis = axis;
    if (sign !== 0) this.lastSign = sign;
  }

  /** Zone changes need to persist briefly, so crossing a border does not flicker. */
  private observeZone(t: number, z: ZoneName | null): void {
    if (z === this.zone) {
      this.candidate = null;
      return;
    }
    if (this.zone === null) {
      this.zone = z;
      this.candidate = null;
      return;
    }
    if (z !== this.candidate) {
      this.candidate = z;
      this.candidateSince = t;
    } else if (t - this.candidateSince >= this.cfg.zoneHoldMs) {
      this.zone = z;
      this.candidate = null;
    }
  }
}
