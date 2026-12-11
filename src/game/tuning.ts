import type { ZoneName } from './data/petZones';

/** Petting feel constants (see PettingSystem). Speeds are in frame pixels per second. */
export interface PettingConfig {
  /** Below this finger speed the finger counts as resting. */
  restSpeed: number;
  /** At or above this speed, movement gives full intensity. */
  fastSpeed: number;
  /** How quickly the speed estimate follows the finger (ms). */
  speedTauMs: number;
  /** Intensity of a finger resting on a zone (a gentle touch). */
  restLevel: number;
  /** Intensity rises this fast (time constant, ms) and falls this slowly, so purring fades naturally. */
  riseMs: number;
  fallMs: number;
  /** A new zone must hold this long before it replaces the current one (stops flicker at borders). */
  zoneHoldMs: number;
  /** Direction reversals counted for scratch detection within this window (ms). */
  reversalWindowMs: number;
  /** A reversal only counts after at least this much travel in one direction. */
  minReversalRun: number;
  scratchBonus: number;
  /** Per-zone multiplier on intensity. */
  zoneGain: Record<ZoneName, number>;
  /** The cat settles into the relaxed pose above this intensity... */
  relaxThreshold: number;
  /** ...and returns to idle after being calm for this long (ms). */
  calmDelayMs: number;
  /** Hearts float up while petting is at least this intense, at most this often (ms). */
  heartMinIntensity: number;
  heartEveryMs: number;
}

/** Comfort and roll-over constants (see PetBehaviour). Times are in milliseconds unless noted. */
export interface ComfortConfig {
  /** Comfort gained per second at full intensity (scaled by the cat's own comfortGain). */
  gainPerSec: number;
  /** Comfort lost per second when he is not being petted. */
  decayPerSec: number;
  /** Comfort needed before he may roll over. */
  rollComfort: number;
  /** Minimum gap between roll-overs. */
  rollCooldownMs: number;
  /** How long a roll (or roll back) animation takes: 3 frames at 6 fps. */
  rollMs: number;
  /** He rolls back this long after the belly rub stops... */
  bellyLingerMs: number;
  /** ...or at the latest after this long on his back. */
  bellyMaxMs: number;
  /** ...or if comfort falls below this. */
  unrollComfort: number;
  /** A belly rub counts when intensity on the belly is at least this. */
  rubIntensity: number;
}

/** How personality shows up while petting (see PetBehaviour). Times in milliseconds. */
export interface PersonalityConfig {
  /** A shy cat backs away from a touch: this long in all (walk away, watch, walk back). */
  waryMs: number;
  /** ...walking away for the first part and walking back for the last part. */
  waryAwayMs: number;
  waryBackMs: number;
  /** A cat does not flinch again within this long. */
  flinchCooldownMs: number;
  /** A mischievous cat runs off to play for this long, and not again within the cooldown. */
  playMs: number;
  mischiefCooldownMs: number;
  /** A finger-grab lasts this long, with the paws wiggling this much faster. */
  grabMs: number;
  grabTimeScale: number;
  /** Shy cats pull their paws away from a touch unless shyness x (1 - trust) is below this. */
  pullAwayThreshold: number;
}

/**
 * Hunger and happiness. Both only change while the game is being played, never while it is closed, and
 * neither is ever punishing: hunger just makes a cat seek his bowl and want to play a little less, and
 * happiness never falls below a floor. Levels run 0..1 (hunger 0 = full, 1 = very hungry).
 */
export interface NeedsConfig {
  hungerPerSec: number;
  happinessDecayPerSec: number;
  /** Happiness never drops below this, however long he is left alone. */
  happinessFloor: number;
  /** A meal from the bowl, a treat, and what petting and a drink do for his mood. */
  eatRelief: number;
  treatRelief: number;
  treatHappiness: number;
  treatCooldownMs: number;
  /** Friendship points a favourite treat is worth. */
  treatFriendship: number;
  pettingHappinessPerSec: number;
  drinkHappiness: number;
  /** From about here a cat starts heading for the food bowl. */
  hungryAt: number;
  /** How much of a full bowl a meal / a drink takes. */
  foodPerMeal: number;
  waterPerDrink: number;
}

/**
 * Playing with the feather wand (see ToyPlay). Speeds are canvas px/s, times ms. Playing is never a chore: a tired cat
 * simply stops and rests, and nothing is lost.
 */
export interface PlayConfig {
  /** The feather must move at least this fast to catch his interest... */
  moveSpeed: number;
  /** ...excitement (0..1) builds at this rate per second for a fully engaged cat, and fades more slowly while the feather is still. */
  riseRate: number;
  fallRate: number;
  /** ...and fades this fast once the feather is gone. */
  noToyFallRate: number;
  /** He chases once excited this much, and stops this close to the feather. */
  chaseAt: number;
  stopDist: number;
  /** Chase speed range, from a lazy trot to flat out. */
  chaseMin: number;
  chaseMax: number;
  /**
   * Steadiness: he follows a smoothed version of the feather (it takes about this long to catch up with a sudden move), only
   * sets off when it is at least startDist away (and stops within stopDist, so he does not flicker at the boundary), only turns
   * to face it when it is clearly on the other side, speeds up and slows down at these rates (px/s per second), eases in over
   * easeDist as he nears it, and keeps a chase/watch for at least minDwellMs before changing his mind.
   */
  followMs: number;
  startDist: number;
  faceDist: number;
  accel: number;
  decel: number;
  easeDist: number;
  minDwellMs: number;
  /** A pounce needs the feather within this range and flicking at least this fast; at most once per cooldown. */
  pounceRange: number;
  pounceSpeed: number;
  pounceCooldownMs: number;
  pounceChancePerSec: number;
  pounceMs: number;
  /** Energy (0..1) spent chasing, per second, and per pounce. */
  chaseEnergyPerSec: number;
  pounceEnergy: number;
  /** Below this energy he is worn out and rests; he plays again from `recoverAt`. */
  tiredBelow: number;
  recoverAt: number;
  /** What a pounce is worth: happiness, friendship points, and a little hunger. */
  pounceHappiness: number;
  pounceFriendship: number;
  pounceHunger: number;
  /** A pounce is worth this much more with his favourite toy. */
  favouriteMultiplier: number;
}

/** How petting earns friendship (see Friendship). */
export interface FriendshipConfig {
  /** Points for one heart. There are five hearts. */
  pointsPerHeart: number;
  /** Points earned per second of petting at full intensity. */
  perSec: number;
  /** Petting must be at least this intense to count. */
  minIntensity: number;
}

/** Autonomous behaviour constants (see Autonomy). Times in milliseconds, speeds in canvas px/s. */
export interface AutonomyConfig {
  walkSpeed: number;
  /** How long he sits between decisions. */
  sitMinMs: number;
  sitMaxMs: number;
  /** How long a nap lasts (he wakes sooner if his energy is full). */
  sleepMinMs: number;
  sleepMaxMs: number;
  /** A walk must go at least this far. */
  minWalkDist: number;
  /** Base weights for the next thing to do, before personality and energy adjust them. */
  walkWeight: number;
  sleepWeight: number;
  sitAgainWeight: number;
  /** Energy runs 0..1: drained by sitting (a little) and walking (more), restored by sleeping. */
  startEnergy: number;
  drainSitPerSec: number;
  drainWalkPerSec: number;
  gainSleepPerSec: number;
  /** After being touched he stays put this long before going back to his own business. */
  busyGraceMs: number;
  /** A new destination keeps at least this far from other cats (and from where they are heading), so they do not pile up or follow one path. */
  avoidDist: number;
  /** A "home" walk stays within this of his favourite spot. */
  homeRadius: number;
  /** How long a meal and a drink take, and how keen a hungry cat is to go to his bowl (weights, like walk and sleep). */
  eatMs: number;
  drinkMs: number;
  eatWeight: number;
  drinkWeight: number;
  /** Energy drained per second while working a post (a little more than sitting, a lot less than walking). */
  drainWorkPerSec: number;
  /** How keen a free cat is to hop onto a seat (a weight, like walk and sleep), and how long he stays (ms). */
  seatWeight: number;
  perchMinMs: number;
  perchMaxMs: number;
  /** How much more likely a resting cat is to nap (see AutonomyContext.rest). */
  restSleepBoost: number;
}

/**
 * Visiting cats (see Visitor and VisitorSpawner). Times in ms, speeds in canvas px/s. Waiting never costs anything:
 * a long wait only dulls the mood a little (down to `waitFloor`), and nobody leaves before being served.
 */
export interface VisitorConfig {
  walkSpeed: number;
  /** Time spent settling on the seat before the order bubble appears. */
  settleMs: number;
  /** While waiting, a visitor alternates between watching the room and dozing, for this long each time (min, max). */
  watchMs: [number, number];
  dozeMs: [number, number];
  /** How long a meal takes, then how long they linger content before leaving (taken from the kind's stayMs). */
  eatMs: number;
  /** Satisfaction parts, each 0..1: how well the seat fits (best liked, second liked, anything else) and how right the dish is. */
  seatFit: [number, number, number];
  wrongDishFit: number;
  /** The mood from waiting falls from 1 towards `waitFloor` over `waitDullMs`. */
  waitDullMs: number;
  waitFloor: number;
  /** Visiting cats arrive at random: the first after `firstMs`, then every so often, never more than `maxVisitors` at once. */
  firstMs: number;
  gapMs: [number, number];
  maxVisitors: number;
}

/**
 * Resident cats working as staff (see Staff). Working is never a chore for the player: a tired or hungry cat simply
 * stops taking orders and rests or eats, and takes up again once she is better. Times in ms.
 */
export interface StaffConfig {
  /** She stops taking new orders below this energy, and takes them up again once rested to `restedAt`. */
  tiredBelow: number;
  restedAt: number;
  /** ...and the same for hunger (0 = full): she stops above `hungryAbove`, and returns once fed below `fedAt`. */
  hungryAbove: number;
  fedAt: number;
  /** An order must have waited this long before staff pick it up, so the player can always make it by hand first. */
  noticeMs: number;
  /** How long one dish takes a trial worker and a skilled one. */
  trialDishMs: number;
  skilledDishMs: number;
  /** How long a ready dish waits on the shelf before a runner carries it out (trial vs skilled). */
  runnerTrialMs: number;
  runnerSkilledMs: number;
  /** Mood bonus a host gives arriving visitors (trial vs skilled), plus extra comfort for shy strays. */
  hostTrialBonus: number;
  hostSkilledBonus: number;
  hostShyBonus: number;
}

/**
 * Fish, stock and the café's experience (see Economy). Nothing here can leave the player stuck: orders simply wait, and
 * a café that is out of an ingredient and out of fish is given a portion on the house.
 */
export interface EconomyConfig {
  /** Experience for serving a visitor: this much, plus up to `xpMood` more for a happy one. */
  xpServe: number;
  xpMood: number;
  /** Total experience needed to reach each café level (index 0 is level 1). */
  levelXp: number[];
  /** How many visitors may be in the café at once at each level (index 0 is level 1). */
  visitorsByLevel: number[];
}

/**
 * Regulars and adoption (see Regulars). Nobody is ever pushed: a visitor who had a lovely time may be remembered, comes back
 * now and then, grows fond of the café, and can then be invited to stay. No timers, and nothing is lost by waiting.
 */
export interface AdoptionConfig {
  /** A visitor who leaves at least this content is remembered as a regular (up to `maxRegulars`). */
  rememberMood: number;
  maxRegulars: number;
  /** Chance that an arrival is a returning regular (if there are any not already in), and that a regular orders their favourite. */
  returnChance: number;
  favouriteChance: number;
  /** Trust gained by a visit: this plus mood (0..1), and extra when served their favourite dish. */
  trustPerVisit: number;
  favouriteBonus: number;
  /** Trust for one heart, and the hearts a regular needs before they can be invited to stay. */
  trustPerHeart: number;
  adoptHearts: number;
  /** Hearts of friendship an adopted cat begins with. */
  startHearts: number;
  /** How many resident cats the café has room for: this plus its level. */
  residentBase: number;
}

/**
 * Feel constants in one place. Interaction feel can only be judged on a real phone,
 * so everything worth adjusting lives here rather than being buried in code.
 */
export const TUNING = {
  /** Extra touch area around a cat's 32px frame, in texture pixels per side. */
  hitPadding: 8,
  /** A cat does not flip to face a touch within this many pixels of its centre. */
  facingDeadzone: 4,
  ring: {
    /** Ring size in pixels, before scaling to the cat's size. */
    width: 30,
    height: 9,
    /** Alpha pulse range and period (ms). */
    alphaLow: 0.55,
    alphaHigh: 1,
    pulseMs: 700,
  },
  petting: {
    restSpeed: 6,
    fastSpeed: 90,
    speedTauMs: 80,
    restLevel: 0.25,
    riseMs: 150,
    fallMs: 900,
    zoneHoldMs: 60,
    reversalWindowMs: 700,
    minReversalRun: 3,
    scratchBonus: 0.1,
    zoneGain: { head: 1, chin: 1.1, back: 0.9, paws: 0.35, belly: 1.2 },
    relaxThreshold: 0.2,
    calmDelayMs: 700,
    heartMinIntensity: 0.55,
    heartEveryMs: 800,
  } satisfies PettingConfig,
  comfort: {
    gainPerSec: 0.35,
    decayPerSec: 0.06,
    rollComfort: 0.6,
    rollCooldownMs: 8000,
    rollMs: 500,
    bellyLingerMs: 3000,
    bellyMaxMs: 14000,
    unrollComfort: 0.25,
    rubIntensity: 0.3,
  } satisfies ComfortConfig,
  personality: {
    waryMs: 1700,
    waryAwayMs: 450,
    waryBackMs: 500,
    flinchCooldownMs: 6000,
    playMs: 1200,
    mischiefCooldownMs: 12000,
    grabMs: 1200,
    grabTimeScale: 2.6,
    pullAwayThreshold: 0.15,
  } satisfies PersonalityConfig,
  needs: {
    hungerPerSec: 0.0011, // about 15 minutes of play from full to very hungry
    happinessDecayPerSec: 0.0015,
    happinessFloor: 0.25,
    eatRelief: 0.45,
    treatRelief: 0.25,
    treatHappiness: 0.12,
    treatCooldownMs: 8000,
    treatFriendship: 2,
    pettingHappinessPerSec: 0.012,
    drinkHappiness: 0.02,
    hungryAt: 0.55,
    foodPerMeal: 0.15,
    waterPerDrink: 0.08,
  } satisfies NeedsConfig,
  play: {
    moveSpeed: 40,
    riseRate: 1.6,
    fallRate: 0.5,
    noToyFallRate: 1.2,
    chaseAt: 0.2,
    stopDist: 16,
    chaseMin: 35,
    chaseMax: 110,
    followMs: 160,
    startDist: 40,
    faceDist: 24,
    accel: 260,
    decel: 520,
    easeDist: 60,
    minDwellMs: 250,
    pounceRange: 70,
    pounceSpeed: 60,
    pounceCooldownMs: 1800,
    pounceChancePerSec: 0.9,
    pounceMs: 450,
    chaseEnergyPerSec: 0.012,
    pounceEnergy: 0.008,
    tiredBelow: 0.12,
    recoverAt: 0.2,
    pounceHappiness: 0.04,
    pounceFriendship: 0.4,
    pounceHunger: 0.01,
    favouriteMultiplier: 1.6,
  } satisfies PlayConfig,
  friendship: {
    pointsPerHeart: 30,
    perSec: 0.5,
    minIntensity: 0.2,
  } satisfies FriendshipConfig,
  autonomy: {
    walkSpeed: 26,
    sitMinMs: 3000,
    sitMaxMs: 7000,
    sleepMinMs: 9000,
    sleepMaxMs: 16000,
    minWalkDist: 50,
    walkWeight: 1,
    sleepWeight: 0.35,
    sitAgainWeight: 0.6,
    startEnergy: 0.8,
    drainSitPerSec: 0.004,
    drainWalkPerSec: 0.03,
    gainSleepPerSec: 0.07,
    busyGraceMs: 1500,
    avoidDist: 70,
    homeRadius: 120,
    eatMs: 5000,
    drinkMs: 3000,
    eatWeight: 4,
    drinkWeight: 0.3,
    drainWorkPerSec: 0.005,
    seatWeight: 0.9,
    perchMinMs: 14000,
    perchMaxMs: 30000,
    restSleepBoost: 6,
  } satisfies AutonomyConfig,
  staff: {
    tiredBelow: 0.2,
    restedAt: 0.5,
    hungryAbove: 0.85,
    fedAt: 0.6,
    noticeMs: 3000,
    trialDishMs: 16000,
    skilledDishMs: 8000,
    runnerTrialMs: 5000,
    runnerSkilledMs: 2500,
    hostTrialBonus: 0.06,
    hostSkilledBonus: 0.12,
    hostShyBonus: 0.04,
  } satisfies StaffConfig,
  visitors: {
    walkSpeed: 34,
    settleMs: 1500,
    watchMs: [5000, 9000],
    dozeMs: [7000, 12000],
    eatMs: 5000,
    seatFit: [1, 0.85, 0.7],
    wrongDishFit: 0.6,
    waitDullMs: 90000,
    waitFloor: 0.7,
    firstMs: 4000,
    gapMs: [12000, 24000],
    maxVisitors: 6,
  } satisfies VisitorConfig,
  adoption: {
    rememberMood: 0.75,
    maxRegulars: 6,
    returnChance: 0.45,
    favouriteChance: 0.6,
    trustPerVisit: 0.5,
    favouriteBonus: 1,
    trustPerHeart: 1.5,
    adoptHearts: 4,
    startHearts: 2,
    residentBase: 2,
  } satisfies AdoptionConfig,
  economy: {
    xpServe: 8,
    xpMood: 6,
    levelXp: [0, 60, 150, 300, 500],
    visitorsByLevel: [2, 3, 4, 5, 6],
  } satisfies EconomyConfig,
} as const;
