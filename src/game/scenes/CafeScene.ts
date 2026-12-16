import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, view } from '../constants';
import { TEX } from '../art/keys';
import { CatSprite } from '../entities/CatSprite';
import { CatSelection } from '../systems/CatSelection';
import { CatAutonomy } from '../systems/CatAutonomy';
import { startBlinking } from '../systems/blink';
import { clampPanView } from '../systems/zoom';
import { catStateFor } from '../state/catState';
import { ANNEX_OFFSET, FOOD_BOWL, FOOD_SPOT, OBSTACLES, WALK_BOUNDS, WATER_BOWL, WATER_SPOT, inboundRoute, type RoomId } from '../data/cafeLayout';
import { clearSpotFor } from '../systems/geometry';
import { room } from '../state/roomState';
import { FurniturePanel } from '../ui/FurniturePanel';
import { CatProfilePanel } from '../ui/CatProfilePanel';
import { GuidePanel } from '../ui/GuidePanel';
import { Toasts } from '../ui/Toasts';
import { ExpansionPanel } from '../ui/ExpansionPanel';
import { SettingsPanel } from '../ui/SettingsPanel';
import { persistence } from '../save';
import { regulars } from '../state/regularsState';
import { ADOPTED_START, defFromAdopted } from '../systems/Regulars';
import { buildCatAtlas } from '../art/atlas';
import { CAT_ANIMS } from '../art/cats/template';
import { getBowls, type Bowls } from '../state/worldState';
import { economy } from '../state/economyState';
import { VisitorCat } from '../entities/VisitorCat';
import { Visitor } from '../systems/Visitor';
import { getSpawner, nextVisitorId, presentRegulars, residentSeats, takenSeats, visitors } from '../state/visitorState';
import { kitchen } from '../state/kitchenState';
import { resetStaff, staff } from '../state/staffState';
import { jobProgress } from '../systems/Kitchen';
import { unlocksAt } from '../systems/Economy';
import { PAL } from '../art/palette';
import { drawPixelBox, UI_ICON } from '../art/uiArt';
import { staffRole } from '../data/staff';
import { menuItem } from '../data/menu';
import { afterDrink, afterMeal, tickNeeds } from '../systems/Needs';
import type { AutonomyContext } from '../systems/Autonomy';
import { audio } from '../audio/audio';
import { CATS, catDef, registerCat } from '../data/cats';
import { SLOW_BLINK_TRUST, trustOf } from '../systems/Friendship';
import { TUNING } from '../tuning';
import { DebugOverlay, debugEnabled, hooksEnabled, type NekoHooks } from '../debug/DebugOverlay';

const TILE = 16;
/** A bowl with less than this in it counts as empty: cats do not go to it. */
const BOWL_EMPTY = 0.05;
/** One frame's worth of time is never counted as more than this, so a long pause cannot age the cats. */
const MAX_FRAME_MS = 250;
const WALL_BOTTOM = 240; // y where wall meets floor
const WAINSCOT_TOP = 208;

/**
 * The camera zoom used to dive into a cat. The café draws cats at 2x, so 3x of that is the 6x cat of the
 * play screen. The zoom is a whole number so the pixels stay crisp throughout.
 */
const ZOOM_IN = 3;
const ZOOM_MS = 450;

/** The counter's middle, where the camera dives into the kitchen and comes back out. */
const COUNTER_FOCUS = { x: 272, y: 212 };

export interface CafeData {
  /** Which room to show: the main café (the default) or the annex. */
  room?: RoomId;
  /** True when arriving through the passage from the other room: fade in. */
  arrived?: boolean;
  /** True when arriving back from the play screen: zoom back out instead of just appearing. */
  fromPlay?: boolean;
  /** True when arriving back from the kitchen counter: zoom back out from the counter. */
  fromKitchen?: boolean;
  /** The cat that was being played with. */
  catId?: string;
}

/**
 * The café: the room, its furniture and its cats, who each wander, nap and blink on their own.
 * Tapping a cat zooms in and opens the play screen (see PlayScene), where he can be petted.
 * Walkable area and obstacles live in data/cafeLayout.ts so the cat AI and the scene agree.
 */
export class CafeScene extends Phaser.Scene {
  constructor() {
    super('Cafe');
  }

  /** Every cat in the café, each with his own sprite and his own wandering brain. */
  private cats: { id: string; sprite: CatSprite; ai: CatAutonomy }[] = [];
  /** The visiting cats' sprites; their visits themselves live in state/visitorState.ts so they survive a trip to the play screen. */
  private visitorCats: VisitorCat[] = [];
  private fishText!: Phaser.GameObjects.Text;
  private xpBar!: Phaser.GameObjects.Rectangle;
  private counterImage!: Phaser.GameObjects.Image;
  /** A small label over a staff cat while she works, showing what she is making. */
  private staffLabels = new Map<string, Phaser.GameObjects.Text>();
  /** What is drawn for the placed furniture, and which version of the room it shows. */
  private furnitureObjects: Phaser.GameObjects.Image[] = [];
  private renderedVersion = -1;
  /** Decorate mode: every slot shows a marker to tap, to put furniture there or lift it. */
  private decorating = false;
  private markers: Phaser.GameObjects.GameObject[] = [];
  private decorateLabel!: Phaser.GameObjects.Text;
  private panel!: FurniturePanel;
  private profile!: CatProfilePanel;
  private guide!: GuidePanel;
  private toasts!: Toasts;
  private expansion!: ExpansionPanel;
  /** Which room this scene is showing, and the things that only appear once the annex exists (the arrow and the doorway). */
  private roomId: RoomId = 'main';
  private arrived = false;
  private passageObjects: Phaser.GameObjects.GameObject[] = [];
  private settings!: SettingsPanel;
  private selection!: CatSelection;
  private bowlImages: { kind: keyof Bowls; image: Phaser.GameObjects.Image }[] = [];
  private debug: DebugOverlay | null = null;
  /** True while zooming in or out: the cats hold still and touches are ignored. */
  private transitioning = false;
  private fromPlay = false;
  private fromKitchen = false;
  private kitchenBadge!: Phaser.GameObjects.Text;
  /** The cat we are coming back from the play screen with, so the camera zooms out of the right one. */
  private returnCatId = CATS[0].id;

  init(data: CafeData): void {
    // Phaser reuses this same scene object every time the scene restarts, so field initialisers run only once.
    // Anything that collects game objects must be emptied here, or it still holds the destroyed sprites from
    // the last visit, and the update loop calls into them every frame (which froze the café after the play screen).
    this.cats = [];
    this.bowlImages = [];
    this.visitorCats = [];
    this.staffLabels = new Map();
    this.furnitureObjects = [];
    this.renderedVersion = -1;
    this.decorating = false;
    this.markers = [];
    this.passageObjects = [];
    this.roomId = data?.room ?? 'main';
    this.arrived = !!data?.arrived;
    residentSeats.clear(); // the new sprites have claimed nothing yet
    resetStaff(); // nobody is at their post until the new sprites have walked there
    this.fromPlay = !!data?.fromPlay;
    this.fromKitchen = !!data?.fromKitchen;
    this.returnCatId = data?.catId ?? CATS[0].id;
    this.transitioning = false;
    this.debug = null;
  }

  create(): void {
    // A restarted scene can inherit the previous camera (zoom, scroll, a half-finished fade): start clean.
    const cam = this.cameras.main;
    cam.resetFX();
    cam.setZoom(1);
    cam.setScroll(0, -view.top);

    this.drawRoom();
    if (this.isMain) {
      this.drawFurniture();
      this.drawBowls();
      this.drawCats();
    } else {
      this.drawAnnexDecor();
    }
    this.drawVisitors();
    this.drawLighting();
    this.drawHud();
    this.panel = new FurniturePanel(this, () => takenSeats());
    this.profile = new CatProfilePanel(this, { onAdopt: (id) => this.adopt(id) });
    this.guide = new GuidePanel(this);
    this.toasts = new Toasts(this, LOGICAL_WIDTH / 2, 64);
    this.expansion = new ExpansionPanel(this, (id) => this.toast(id === 'expand-nook' ? 'The annex is open: use the arrow at the edge' : 'More annex spots: tap "decorate" there'));
    this.settings = new SettingsPanel(this, {
      onReset: () => {
        void persistence.reset().then(() => location.reload());
      },
    });
    this.drawDecorateButton();
    this.drawRosterButton();
    this.drawGuideButton();
    this.drawExpandButton();
    this.drawSettingsButton();
    this.drawRoomArrow();
    this.setupInput();
    if (hooksEnabled() && this.isMain) {
      // Read-only hook for the screenshot script (scripts/screenshots.mjs); see debug/DebugOverlay.ts.
      // It always points at the first cat (Mochi), whoever else is in the room.
      const first = this.cats[0].sprite;
      const hooks: NekoHooks = {
        scene: () => 'Cafe',
        cat: () => ({ x: first.x, y: first.y, scale: first.scaleX, facing: first.getFacing() }),
        phase: () => 'idle',
      };
      (window as unknown as { __neko?: NekoHooks }).__neko = hooks;
    }
    if (debugEnabled() && this.isMain) {
      this.debug = new DebugOverlay(
        this,
        this.cats.map((c) => c.sprite),
        this.selection,
        null,
        () =>
          this.cats
            .map((c) => {
              const st = catStateFor(c.id);
              return `${c.id}: ${c.ai.debugInfo()} · hungry ${st.hunger.toFixed(2)} · happy ${st.happiness.toFixed(2)}`;
            })
            .join('\n') + `\nbowls food ${getBowls().food.toFixed(2)} water ${getBowls().water.toFixed(2)}`,
      );
    }
    this.events.once('shutdown', () => this.cats.forEach((c) => this.saveCatState(c)));
    if (this.fromPlay || this.fromKitchen) this.zoomBackOut();
    else if (this.arrived) cam.fadeIn(220, 0, 0, 0); // came through the passage from the other room
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, MAX_FRAME_MS);
    this.toasts.update(time);
    const bowls = getBowls();
    const needs = TUNING.needs;
    // The kitchen's own clock (dishes the staff are making finish in the café too) and who is on duty.
    for (const e of kitchen.update(this.transitioning ? 0 : dt)) {
      if (e.type === 'ready' || e.type === 'stage') audio.chirp();
    }
    const waitingIds = this.visitorCats.filter((vc) => vc.visitor.state === 'waiting').map((vc) => vc.visitor.id);
    const staffOut = staff.update(
      kitchen,
      Object.fromEntries(this.cats.map((c) => [c.id, catStateFor(c.id)])),
      this.transitioning ? 0 : dt,
      waitingIds,
    );
    const directives = staffOut.directives;
    for (const del of staffOut.deliveries) {
      const vc = this.visitorCats.find((v) => v.visitor.id === del.visitorId);
      if (vc && kitchen.hasDishFor(del.visitorId)) {
        this.serveVisitor(vc);
        this.toast(`${catDef(del.catId).name} delivered ${menuItem(vc.visitor.order).name}!`);
      }
    }
    if (room.version !== this.renderedVersion) {
      this.refreshPassage();
      this.renderRoom();
      this.moveCatsOffFurniture();
      if (this.decorating) this.drawMarkers();
    }
    if (this.isMain) this.refreshKitchenBadge();
    const visitorSpots = this.updateVisitors(this.transitioning ? 0 : dt);
    const taken = takenSeats();
    const seats = room.seats().filter((s) => s.room === 'main' && !taken.has(s.id)); // the free ones in this room, for a resident who fancies a seat (residents live in the main room)
    for (const cat of this.cats) {
      const st = catStateFor(cat.id);
      // Hungrier and a little less happy, only while the game is being played (a scratching post slows the fading).
      Object.assign(st, tickNeeds(st, dt, { ...needs, happinessDecayPerSec: needs.happinessDecayPerSec * room.residentHappinessFactor }));

      // What he can see: how hungry he is, and which bowls have something in them.
      const ctx: AutonomyContext = {
        others: [...this.cats.filter((o) => o !== cat).flatMap((o) => o.ai.occupies()), ...visitorSpots], // keep clear of the other cats
        hunger: st.hunger,
        food: bowls.food > BOWL_EMPTY ? FOOD_SPOT : null,
        water: bowls.water > BOWL_EMPTY ? WATER_SPOT : null,
        post: directives[cat.id]?.atPost ? staffRole(cat.id)?.post : null,
        rest: directives[cat.id]?.rest,
        seats,
      };
      const result = cat.ai.update(time, this.transitioning, ctx);
      staff.setAtPost(cat.id, cat.ai.isWorking());
      const claimed = cat.ai.seatId();
      if (claimed) residentSeats.set(cat.id, claimed);
      else residentSeats.delete(cat.id);
      if (result.startedEating) audio.eat();
      if (result.event === 'ate') {
        Object.assign(st, afterMeal(st, needs));
        bowls.food = Math.max(0, bowls.food - needs.foodPerMeal);
      } else if (result.event === 'drank') {
        Object.assign(st, afterDrink(st, needs));
        bowls.water = Math.max(0, bowls.water - needs.waterPerDrink);
      }
      this.saveCatState(cat); // keep the shared state current, so autosave never writes a stale position
    }
    this.refreshBowls();
    this.refreshStaffLabels();
    this.selection.update();
    this.debug?.update();
  }

  /** Bring back the visitors who are already in the café (e.g. after the play screen). */
  private drawVisitors(): void {
    for (const v of visitors) this.visitorCats.push(new VisitorCat(this, v.visitor, v.coatId, this.worldOffset));
  }

  /**
   * Let visitors arrive, move the ones who are here, and react to what they do. Returns where they are, so residents
   * keep clear of them. `dt` is 0 while the camera is moving, so visits pause with the rest of the café.
   */
  private updateVisitors(dt: number): { x: number; y: number }[] {
    const arrival = getSpawner().update(dt, visitors.length, takenSeats(), economy.level, presentRegulars(), economy.extraVisitors);
    if (arrival) {
      const visitor = new Visitor(arrival.kind, arrival.seat, arrival.order, TUNING.visitors, inboundRoute(arrival.seat.approach, arrival.seat.room));
      visitor.id = nextVisitorId();
      if (arrival.regular) {
        visitor.regularId = arrival.regular.id; // a friend returning, known by name
        visitor.name = arrival.regular.name;
      }
      visitor.moodBonus = room.visitorMoodBonus + staff.hostMoodBonus(arrival.kind.id === 'stray'); // decoration and a friendly host make a visit nicer
      visitors.push({ visitor, coatId: arrival.coatId });
      this.visitorCats.push(new VisitorCat(this, visitor, arrival.coatId, this.worldOffset));
    }
    for (const vc of [...this.visitorCats]) {
      const nearby =
        this.cats.filter((c) => Math.hypot(c.sprite.x - vc.sprite.x, c.sprite.y - vc.sprite.y) < 96).length +
        this.visitorCats.filter((o) => o !== vc && Math.hypot(o.sprite.x - vc.sprite.x, o.sprite.y - vc.sprite.y) < 96).length;
      vc.visitor.tickCompany(dt, nearby);
      const out = vc.update(dt);
      if (out.event === 'ordered') {
        audio.chirp();
        kitchen.addTicket(vc.visitor.id, vc.visitor.order, vc.coatId); // the order goes to the kitchen
      }
      if (out.event === 'served') this.earnXp(vc);
      if (out.event === 'gift') this.rememberVisit(vc);
      if (out.event === 'gift' && out.gift > 0) this.giveGift(vc, out.gift);
      if (out.state === 'gone') {
        vc.destroy();
        this.visitorCats.splice(this.visitorCats.indexOf(vc), 1);
        visitors.splice(visitors.findIndex((v) => v.visitor === vc.visitor), 1);
      }
    }
    return this.visitorCats.map((vc) => ({ x: vc.sprite.x, y: vc.sprite.y }));
  }

  /** Serving a visitor earns the café experience, more for a happier one; a new level is announced. */
  private earnXp(vc: VisitorCat): void {
    const level = economy.addXp(economy.xpForServing(vc.visitor.mood));
    this.refreshHud();
    if (level) this.showLevelUp(level);
  }

  /** A banner for a new café level, with what it brings. */
  private showLevelUp(level: number): void {
    this.toasts.big([`Café level ${level}!`, ...unlocksAt(level)].join('\n'), 4200);
    audio.chirp();
  }

  /** A visitor leaves a gift of fish on their seat. */
  private giveGift(vc: VisitorCat, fish: number): void {
    economy.earn(fish);
    this.refreshHud();
    const label = this.add
      .text(vc.sprite.x, vc.sprite.y - 40, `+${fish} fish`, { fontFamily: 'monospace', fontSize: '12px', color: '#ffe9a8', stroke: '#3b2a20', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(900);
    this.tweens.add({ targets: label, y: label.y - 24, alpha: 0, duration: 1400, onComplete: () => label.destroy() });
  }

  /** While a staff cat makes a dish, a small label above her says what. */
  private refreshStaffLabels(): void {
    for (const cat of this.cats) {
      const role = staffRole(cat.id);
      if (!role) continue;
      const job = Object.values(kitchen.jobs).find((j) => j?.staff?.catId === cat.id);
      let label = this.staffLabels.get(cat.id);
      if (!job) {
        label?.setVisible(false);
        continue;
      }
      if (!label) {
        label = this.add
          .text(0, 0, '', { fontFamily: 'monospace', fontSize: '10px', color: '#f6ead3', stroke: '#3b2a20', strokeThickness: 3 })
          .setOrigin(0.5)
          .setDepth(900);
        this.staffLabels.set(cat.id, label);
      }
      const dish = menuItem(kitchen.ticket(job.ticketId)?.item ?? 'milk').name;
      label.setVisible(true).setText(`${dish} ${Math.round(jobProgress(job) * 100)}%`).setPosition(cat.sprite.x, cat.sprite.y - 70);
    }
  }

  /** Serve a waiting visitor their dish, if it is ready on the serving shelf; otherwise remind the player it is in the kitchen. */
  private serveVisitor(vc: VisitorCat): void {
    const v = vc.visitor;
    // A regular who is not being served is a friend: tap for their card (and, once they are fond enough, to invite them to stay).
    if (v.regularId && !(v.isWaiting && kitchen.hasDishFor(v.id))) {
      this.profile.openRegular(v.regularId);
      return;
    }
    if (!v.isWaiting) {
      const pet = v.pet();
      if (pet.ok) {
        this.petVisitorFeedback(vc, pet.shy);
        return;
      }
      vc.say(v.kind.lines.arrive);
      return;
    }
    if (!kitchen.hasDishFor(v.id)) {
      const pet = v.pet();
      if (pet.ok) {
        this.petVisitorFeedback(vc, pet.shy);
      } else {
        vc.say(v.kind.lines.order);
      }
      if (this.isMain) this.pulseCounter();
      return;
    }
    kitchen.serve(v.id);
    v.serve(v.order);
    audio.eat();
  }

  /** Visual & audio feedback when petting a visiting cat. */
  private petVisitorFeedback(vc: VisitorCat, shy: boolean): void {
    audio.chirp();
    vc.say(shy ? '...' : 'purrr');
    const emote = shy
      ? this.add.text(vc.sprite.x, vc.sprite.y - 44, '·', { fontFamily: 'monospace', fontSize: '12px', color: '#f6ead3', stroke: '#3b2a20', strokeThickness: 3 }).setOrigin(0.5).setDepth(900)
      : this.add.image(vc.sprite.x, vc.sprite.y - 46, UI_ICON.heart).setOrigin(0.5).setDepth(900);
    this.tweens.add({ targets: emote, y: emote.y - 18, alpha: 0, duration: 900, onComplete: () => emote.destroy() });
  }

  /** The kitchen counter: tap it to go and prepare orders. A small badge shows how many wait and how many are ready. */
  private drawCounter(): void {
    const counter = this.counterImage;
    counter.setInteractive();
    counter.setData('counter', true);
    this.kitchenBadge = this.add
      .text(COUNTER_FOCUS.x, 248, '', { fontFamily: 'monospace', fontSize: '11px', color: '#f6ead3', stroke: '#3b2a20', strokeThickness: 3 })
      .setOrigin(0.5, 0)
      .setDepth(250);
  }

  private refreshKitchenBadge(): void {
    const waiting = kitchen.waiting.length;
    const ready = kitchen.shelf.length;
    const cooking = kitchen.tickets.length - waiting - ready;
    const parts = [];
    if (waiting + cooking > 0) parts.push(`orders ${waiting + cooking}`);
    if (ready > 0) parts.push(`ready ${ready}`);
    this.kitchenBadge.setText(parts.length ? parts.join(' · ') : 'kitchen');
    this.kitchenBadge.setColor(ready > 0 ? '#c9f0b4' : waiting + cooking > 0 ? '#ffe9a8' : '#f6ead3');
  }

  private pulseCounter(): void {
    this.tweens.add({ targets: this.counterImage, alpha: 0.6, duration: 120, yoyo: true, repeat: 2 });
  }

  /** Dive into the counter, then fade into the kitchen screen. */
  private openKitchen(): void {
    this.transitioning = true;
    const target = clampPanView(COUNTER_FOCUS.x, COUNTER_FOCUS.y, ZOOM_IN, LOGICAL_WIDTH, view.top, view.height);
    const cam = this.cameras.main;
    cam.pan(target.x, target.y, ZOOM_MS, 'Sine.easeInOut');
    cam.zoomTo(ZOOM_IN, ZOOM_MS, 'Sine.easeInOut');
    this.time.delayedCall(ZOOM_MS, () => cam.fadeOut(200, 0, 0, 0));
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Kitchen'));
  }

  private drawHud(): void {
    // Rounded parchment HUD pill top-right with pixel fish coin icon and XP bar.
    drawPixelBox(this, LOGICAL_WIDTH - 134, 6, 128, 30, PAL.walnutDeep, 1099, { border: PAL.outline, highlight: PAL.walnut, shade: PAL.outline });
    this.add.image(LOGICAL_WIDTH - 122, 18, UI_ICON.fish).setOrigin(0.5).setDepth(1101);
    this.fishText = this.add
      .text(LOGICAL_WIDTH - 12, 10, '', { fontFamily: 'monospace', fontSize: '11px', color: '#ffe9a8', stroke: '#3b2a20', strokeThickness: 3 })
      .setOrigin(1, 0)
      .setDepth(1101);
    this.add.rectangle(LOGICAL_WIDTH - 12, 27, 94, 4, PAL.outline).setOrigin(1, 0).setDepth(1101);
    this.xpBar = this.add.rectangle(LOGICAL_WIDTH - 106, 27, 0, 4, PAL.sageLight).setOrigin(0, 0).setDepth(1102);
    this.refreshHud();
  }

  /** The "decorate" button, bottom-left; while decorating it says "done". */
  private drawDecorateButton(): void {
    drawPixelBox(this, 6, 602, 86, 28, PAL.terracotta, 1099, { highlight: PAL.terracottaLight, shade: PAL.terracottaDark });
    const b = this.add.container(49, 616).setDepth(1100);
    this.decorateLabel = this.add.text(9, 0, 'decorate', { fontFamily: 'monospace', fontSize: '11px', color: '#fff5dc' }).setOrigin(0.5);
    b.add([this.add.image(-30, 0, UI_ICON.chair).setOrigin(0.5), this.decorateLabel]);
    b.setSize(86, 28).setInteractive({ useHandCursor: true });
    b.on('pointerup', () => {
      if (this.transitioning || this.panel.isOpen || this.profile.isOpen || this.guide.isOpen || this.settings.isOpen || this.expansion.isOpen) return;
      this.setDecorating(!this.decorating);
    });
  }

  private setDecorating(on: boolean): void {
    this.decorating = on;
    this.decorateLabel.setText(on ? 'done' : 'decorate');
    if (on) this.drawMarkers();
    else this.clearMarkers();
  }

  private clearMarkers(): void {
    for (const m of this.markers) m.destroy();
    this.markers = [];
  }

  /** A tappable outline on every slot: a plus where it is empty, the name of what stands there otherwise. */
  private drawMarkers(): void {
    this.clearMarkers();
    for (const s of room.slots(this.roomId)) {
      const size = s.size === 'large' ? { w: 124, h: 56, up: 24 } : s.size === 'small' ? { w: 50, h: 40, up: 18 } : { w: 56, h: 30, up: 10 };
      const f = room.furnitureAt(s.id);
      const cx = s.x;
      const cy = s.y - size.up;
      const box = this.add
        .rectangle(cx, cy, size.w, size.h, f ? 0xffffff : PAL.lampGlow, f ? 0.08 : 0.25)
        .setStrokeStyle(2, f ? PAL.cream : PAL.lampGlow)
        .setDepth(1050)
        .setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => this.panel.open(s.id));
      const text = this.add
        .text(cx, cy, f ? f.name : '+', { fontFamily: 'monospace', fontSize: f ? '9px' : '18px', color: '#f6ead3', stroke: '#3b2a20', strokeThickness: 3 })
        .setOrigin(0.5)
        .setDepth(1051);
      this.markers.push(box, text);
    }
  }

  private refreshHud(): void {
    this.fishText.setText(`${economy.fish} · lv ${economy.level}`);
    this.xpBar.width = 94 * economy.levelProgress;
  }

  /** Every cat starts where his definition says (or where he was when we last left), then wanders, naps and blinks on his own. */
  private drawCats(): void {
    for (const def of CATS) this.addResident(def);
  }

  /** Put a resident into the café: his sprite (building his frames if he is new), his brain and his blinking. */
  private addResident(def: (typeof CATS)[number]): void {
    buildCatAtlas(this, def.id, def.fur, CAT_ANIMS); // already built for the founders; an adopted cat's is built when he arrives
    const st = catStateFor(def.id);
    const sprite = new CatSprite(this, st.x, st.y, def.id).setDepth(st.y).setScale(2);
    sprite.setFacing(st.facing);
    // Stagger the starts, so the cats do not all set off at the same moment.
    const startDelayMs = this.cats.length * 2200 + Math.random() * 2500;
    this.cats.push({ id: def.id, sprite, ai: new CatAutonomy(sprite, st.energy, startDelayMs) });
    startBlinking(this, sprite, { slow: () => def.traits.slowBlink && trustOf(catStateFor(def.id).friendship, TUNING.friendship) > SLOW_BLINK_TRUST });
  }

  /**
   * A visitor has finished their visit. A stranger who had a lovely time is remembered by name; a regular grows fonder
   * (a good deal fonder if they got their favourite dish).
   */
  private rememberVisit(vc: VisitorCat): void {
    const v = vc.visitor;
    const mood = v.mood;
    if (v.regularId) {
      const r = regulars.get(v.regularId);
      if (!r) return;
      const before = regulars.hearts(r);
      regulars.record(r.id, mood, v.served === r.favourite);
      if (regulars.hearts(r) > before) this.toast(`${r.name} is fonder of the café!`);
      if (regulars.canAdopt(r.id, economy.level, CATS.length, economy.extraResidents).ok && before < regulars.hearts(r)) this.toast(`${r.name} would love to stay! (open "cats")`);
    } else if (regulars.rememberable(mood)) {
      const r = regulars.remember(v.kind, vc.coatId, mood, Math.random, economy.level);
      this.toast(`${r.name} says they will be back!`);
    }
  }

  /**
   * Invite a regular to stay: they become a resident, appearing at the door (their visit, if they are here, ends). Returns a
   * message for the panel.
   */
  private adopt(regularId: string): string {
    const adopted = regulars.adopt(regularId, economy.level, CATS.length, economy.extraResidents);
    if (!adopted) return 'They cannot stay just yet.';
    // If they are in the café as a visitor, that visit is over: they have moved in.
    const vc = this.visitorCats.find((c) => c.visitor.regularId === regularId);
    if (vc) {
      kitchen.cancel(vc.visitor.id);
      vc.destroy();
      this.visitorCats.splice(this.visitorCats.indexOf(vc), 1);
      visitors.splice(visitors.findIndex((x) => x.visitor === vc.visitor), 1);
    }
    const def = defFromAdopted(adopted);
    registerCat(def);
    const st = catStateFor(def.id);
    st.friendship = Math.max(st.friendship, TUNING.adoption.startHearts * TUNING.friendship.pointsPerHeart);
    Object.assign(st, { x: ADOPTED_START.x, y: ADOPTED_START.y });
    this.addResident(def);
    this.toast(`${def.name} has moved in!`);
    audio.meow();
    return `${def.name} has moved in!`;
  }

  /** A short message near the top; several at once stack neatly instead of overlapping. */
  private toast(text: string): void {
    this.toasts.show(text);
  }

  /** A pixel guide-book button at the top-left that opens the how-to-play guide. */
  private drawGuideButton(): void {
    drawPixelBox(this, 8, 7, 28, 26, PAL.sageDark, 1099, { highlight: PAL.sage, shade: PAL.outline });
    const b = this.add.container(22, 20).setDepth(1100);
    b.add([this.add.image(0, 0, UI_ICON.book).setOrigin(0.5)]);
    b.setSize(28, 26).setInteractive({ useHandCursor: true });
    b.on('pointerup', () => {
      if (this.transitioning || this.panel.isOpen || this.profile.isOpen || this.settings.isOpen || this.expansion.isOpen || this.decorating) return;
      this.guide.open();
    });
  }

  /** A pixel gear button next to the guide that opens audio & reset settings. */
  private drawSettingsButton(): void {
    drawPixelBox(this, 42, 7, 28, 26, PAL.sageDark, 1099, { highlight: PAL.sage, shade: PAL.outline });
    const b = this.add.container(56, 20).setDepth(1100);
    b.add([this.add.image(0, 0, UI_ICON.gear).setOrigin(0.5)]);
    b.setSize(28, 26).setInteractive({ useHandCursor: true });
    b.on('pointerup', () => {
      if (this.transitioning || this.panel.isOpen || this.profile.isOpen || this.guide.isOpen || this.expansion.isOpen || this.decorating) return;
      this.settings.open();
    });
  }

  private get isMain(): boolean {
    return this.roomId === 'main';
  }

  /** Where this room starts in the shared world (see data/cafeLayout.ts). */
  private get worldOffset(): number {
    return this.isMain ? 0 : ANNEX_OFFSET;
  }

  /**
   * The annex: a second room, with the same shape as the café, a little greener, and with its own windows and rug. The furniture
   * that goes in it is drawn by `renderRoom`, like the café's.
   */
  private drawAnnexDecor(): void {
    this.add.image(40, 80, TEX.window).setOrigin(0).setDepth(1);
    this.add.image(256, 80, TEX.window).setOrigin(0).setDepth(1);
    this.add.image(126, 108, TEX.wallPainting).setOrigin(0.5, 0).setDepth(1);
    this.add.image(170, 166, TEX.lamp).setOrigin(0.5, 0).setDepth(2);
    this.add.circle(170, 188, 34, PAL.lampGlow, 0.12).setDepth(1);
    this.add.image(8, 176, TEX.plant).setOrigin(0).setDepth(2);
    this.add.image(LOGICAL_WIDTH - 44, 176, TEX.plant).setOrigin(0).setDepth(2).setFlipX(true);
    this.add.image(LOGICAL_WIDTH / 2, 330, TEX.rug).setDepth(3);
    // A softer, greener light than the café's, and the doorway back to it on the left.
    this.add.rectangle(0, -view.top, LOGICAL_WIDTH, view.height, PAL.sage, 0.1).setOrigin(0).setDepth(1001);
    this.renderRoom();
  }

  /**
   * The passage between the rooms: a doorway at the edge of this room and an arrow button to go through it. The café's only
   * appears once the annex has been built; the annex's is always there (it is how you get back).
   */
  private drawRoomArrow(): void {
    const toAnnex = this.isMain;
    const x = toAnnex ? LOGICAL_WIDTH - 22 : 22;
    const doorX = toAnnex ? LOGICAL_WIDTH - 12 : 0;
    const door = this.add.rectangle(doorX, 262, 12, 84, PAL.walnutDeep).setOrigin(0).setDepth(3);
    const frame = this.add.rectangle(toAnnex ? doorX - 2 : doorX + 12, 262, 2, 84, PAL.honeyDark).setOrigin(0).setDepth(3);
    const box = drawPixelBox(this, x - 19, 304, 38, 52, PAL.sageDark, 1099, { highlight: PAL.sage, shade: PAL.outline });
    const b = this.add.container(x, 330).setDepth(1100);
    b.add([
      this.add.text(0, -7, toAnnex ? '→' : '←', { fontFamily: 'monospace', fontSize: '22px', color: '#fff5dc' }).setOrigin(0.5),
      this.add.text(0, 14, toAnnex ? 'annex' : 'café', { fontFamily: 'monospace', fontSize: '9px', color: '#fff5dc' }).setOrigin(0.5),
    ]);
    b.setSize(38, 52).setInteractive({ useHandCursor: true });
    b.on('pointerup', () => {
      if (this.transitioning || this.panel.isOpen || this.profile.isOpen || this.guide.isOpen || this.settings.isOpen || this.expansion.isOpen || this.decorating) return;
      this.switchRoom(toAnnex ? 'annex' : 'main');
    });
    this.passageObjects = [door, frame, box, b];
    this.refreshPassage();
  }

  /** Show the way to the annex once it exists (the annex's own way back always shows). */
  private refreshPassage(): void {
    const show = !this.isMain || room.hasAnnex;
    for (const o of this.passageObjects) (o as Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown }).setVisible(show);
    const arrow = this.passageObjects[3] as Phaser.GameObjects.Container | undefined;
    if (arrow) {
      if (show) arrow.setInteractive();
      else arrow.disableInteractive();
    }
  }

  /** Go through the passage: fade out, and come back in in the other room. */
  private switchRoom(target: RoomId): void {
    this.transitioning = true;
    const cam = this.cameras.main;
    cam.fadeOut(200, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Cafe', { room: target, arrived: true }));
  }

  /** The "expand" button, bottom-middle: spend fish on more room for cats. */
  private drawExpandButton(): void {
    drawPixelBox(this, LOGICAL_WIDTH / 2 - 40, 602, 80, 28, PAL.honeyDark, 1099, { highlight: PAL.honey, shade: PAL.walnutDeep });
    const b = this.add.container(LOGICAL_WIDTH / 2, 616).setDepth(1100);
    b.add([this.add.text(0, 0, 'expand', { fontFamily: 'monospace', fontSize: '11px', color: '#fff5dc' }).setOrigin(0.5)]);
    b.setSize(80, 28).setInteractive({ useHandCursor: true });
    b.on('pointerup', () => {
      if (this.transitioning || this.panel.isOpen || this.profile.isOpen || this.guide.isOpen || this.settings.isOpen || this.expansion.isOpen || this.decorating) return;
      this.expansion.open();
    });
  }

  /** The "cats" button, bottom-right: everyone in the café, and the regulars. */
  private drawRosterButton(): void {
    drawPixelBox(this, LOGICAL_WIDTH - 86, 602, 80, 28, PAL.sageDark, 1099, { highlight: PAL.sage, shade: PAL.outline });
    const b = this.add.container(LOGICAL_WIDTH - 46, 616).setDepth(1100);
    b.add([this.add.image(-22, 0, UI_ICON.paw).setOrigin(0.5), this.add.text(9, 0, 'cats', { fontFamily: 'monospace', fontSize: '11px', color: '#fff5dc' }).setOrigin(0.5)]);
    b.setSize(80, 28).setInteractive({ useHandCursor: true });
    b.on('pointerup', () => {
      if (this.transitioning || this.panel.isOpen || this.profile.isOpen || this.guide.isOpen || this.settings.isOpen || this.expansion.isOpen || this.decorating) return;
      this.profile.openRoster();
    });
  }

  /** Remember where a cat is and how tired, so the café carries on from the same moment when we come back. */
  private saveCatState(cat: { id: string; ai: CatAutonomy }): void {
    Object.assign(catStateFor(cat.id), cat.ai.snapshot());
  }

  /** The food and water bowls: tap one to refill it (free, there is no pressure). */
  private drawBowls(): void {
    const place = (kind: keyof Bowls, at: { x: number; y: number }) => {
      // Depth matches the bowl's base (at.y) so cats behind stay above it and eating cats in front draw cleanly in front.
      const image = this.add.image(at.x, at.y, TEX.bowlEmpty).setOrigin(0.5, 1).setScale(2).setDepth(at.y);
      // A hit area bigger than the bowl, so it is easy to tap.
      image.setInteractive(new Phaser.Geom.Rectangle(-6, -8, 34, 24), Phaser.Geom.Rectangle.Contains);
      image.setData('bowl', kind);
      this.bowlImages.push({ kind, image });
    };
    place('food', FOOD_BOWL);
    place('water', WATER_BOWL);
    this.refreshBowls();
  }

  /** Show how full each bowl is. */
  private refreshBowls(): void {
    const bowls = getBowls();
    for (const { kind, image } of this.bowlImages) {
      const level = bowls[kind];
      const full = kind === 'food' ? TEX.bowlFoodFull : TEX.bowlWaterFull;
      const half = kind === 'food' ? TEX.bowlFoodHalf : TEX.bowlWaterHalf;
      image.setTexture(level > 0.6 ? full : level > BOWL_EMPTY ? half : TEX.bowlEmpty);
    }
  }

  private refill(kind: keyof Bowls): void {
    const bowls = getBowls();
    if (bowls[kind] >= 0.95) return; // already full
    bowls[kind] = 1;
    audio.pour();
    const at = kind === 'food' ? FOOD_BOWL : WATER_BOWL;
    const label = this.add
      .text(at.x, at.y - 34, kind === 'food' ? 'filled!' : 'fresh water!', { fontFamily: 'monospace', fontSize: '11px', color: '#f6ead3', stroke: '#3b2a20', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(900);
    this.tweens.add({ targets: label, y: label.y - 14, alpha: 0, duration: 900, onComplete: () => label.destroy() });
    this.refreshBowls();
  }

  /** Touch a cat to zoom in and play with him (the generous hit area lives on CatSprite), or a bowl to refill it. */
  private setupInput(): void {
    this.selection = new CatSelection(this);
    this.input.on('pointerdown', (_pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.transitioning || this.decorating || this.panel.isOpen || this.profile.isOpen || this.guide.isOpen || this.settings.isOpen || this.expansion.isOpen) return; // decorating: only the slot markers respond
      const cats = over.filter((o): o is CatSprite => o instanceof CatSprite);
      // A visiting cat is served; one of the residents opens the play screen.
      const visitor = cats.find((c) => c.getData('visitor'));
      if (visitor) {
        const vc = this.visitorCats.find((v) => v.sprite === visitor);
        if (vc) this.serveVisitor(vc);
        return;
      }
      const cat = cats[0];
      if (cat) {
        this.openPlay(cat);
        return;
      }
      if (over.some((o) => o.getData('counter'))) {
        this.openKitchen();
        return;
      }
      // A cat standing at the bowl wins; otherwise a tap on a bowl refills it.
      const bowl = over.find((o) => o.getData('bowl'));
      if (bowl) this.refill(bowl.getData('bowl') as keyof Bowls);
    });
  }

  /** Ring on the cat, camera glides in on him, then fade into the play screen. */
  private openPlay(cat: CatSprite): void {
    this.transitioning = true;
    this.selection.select(cat);
    const target = clampPanView(cat.x, cat.y - 24, ZOOM_IN, LOGICAL_WIDTH, view.top, view.height);
    const cam = this.cameras.main;
    cam.pan(target.x, target.y, ZOOM_MS, 'Sine.easeInOut');
    cam.zoomTo(ZOOM_IN, ZOOM_MS, 'Sine.easeInOut');
    this.time.delayedCall(ZOOM_MS, () => cam.fadeOut(200, 0, 0, 0));
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Play', { catId: cat.catId }));
  }

  /** Arrive zoomed in on the cat (where the play screen left off), then glide back out to the whole café. */
  private zoomBackOut(): void {
    this.transitioning = true;
    const cat = this.cats.find((c) => c.id === this.returnCatId)?.sprite ?? this.cats[0].sprite;
    const focus = this.fromKitchen ? COUNTER_FOCUS : { x: cat.x, y: cat.y - 24 };
    const target = clampPanView(focus.x, focus.y, ZOOM_IN, LOGICAL_WIDTH, view.top, view.height);
    const cam = this.cameras.main;
    cam.setZoom(ZOOM_IN);
    cam.centerOn(target.x, target.y);
    cam.fadeIn(250, 0, 0, 0);
    this.time.delayedCall(200, () => {
      cam.pan(LOGICAL_WIDTH / 2, view.height / 2 - view.top, ZOOM_MS, 'Sine.easeInOut');
      cam.zoomTo(1, ZOOM_MS, 'Sine.easeInOut');
    });
    this.time.delayedCall(200 + ZOOM_MS + 50, () => {
      this.transitioning = false;
    });
  }

  private drawRoom(): void {
    // Wall, wainscot, baseboard, floor as tiled sprites (cheap, crisp).
    this.add.tileSprite(0, -view.top, LOGICAL_WIDTH, WAINSCOT_TOP + view.top, TEX.wall).setOrigin(0);
    this.add.tileSprite(0, WAINSCOT_TOP, LOGICAL_WIDTH, WALL_BOTTOM - WAINSCOT_TOP, TEX.wainscot).setOrigin(0);
    this.add.tileSprite(0, WALL_BOTTOM - 8, LOGICAL_WIDTH, 8, TEX.baseboard).setOrigin(0);
    this.add.tileSprite(0, WALL_BOTTOM, LOGICAL_WIDTH, LOGICAL_HEIGHT - WALL_BOTTOM + view.bottom, TEX.floor).setOrigin(0);
    // Soft ambient-occlusion shadow where the back wall meets the wooden floorboards.
    this.add.rectangle(0, WALL_BOTTOM, LOGICAL_WIDTH, 6, PAL.outline, 0.14).setOrigin(0).setDepth(1);
  }

  private drawFurniture(): void {
    // Windows, wall art, and warm hanging lamp on the back wall.
    this.add.image(40, 80, TEX.window).setOrigin(0).setDepth(1);
    this.add.image(256, 80, TEX.window).setOrigin(0).setDepth(1);
    this.add.image(126, 108, TEX.wallPainting).setOrigin(0.5, 0).setDepth(1);
    this.add.image(216, 102, TEX.wallMenu).setOrigin(0.5, 0).setDepth(1);
    this.add.image(170, 166, TEX.lamp).setOrigin(0.5, 0).setDepth(2);
    // Soft layered pixel glow halo under the hanging lamp.
    this.add.circle(170, 188, 34, PAL.lampGlow, 0.12).setDepth(1);
    this.add.circle(170, 188, 18, PAL.creamWarm, 0.14).setDepth(1);

    // Counter + machine along the back wall, right side.
    this.counterImage = this.add.image(200, 184, TEX.counter).setOrigin(0).setDepth(2);
    this.drawCounter();
    // The machine stands on the countertop (its slab's top face is rows 5-13 of the counter image; the base rests about row 9),
    // with a soft contact shadow so it sits on it rather than hovering above.
    this.add.ellipse(228, 193, 30, 4, PAL.outline, 0.22).setDepth(2);
    this.add.image(212, 157, TEX.coffeeMachine).setOrigin(0).setDepth(2);

    // Plants.
    this.add.image(8, 176, TEX.plant).setOrigin(0).setDepth(2);
    // Depth-sorted by its base (y = 564 + 48) so cats walk behind and in front of it correctly.
    this.add.image(LOGICAL_WIDTH - 36, LOGICAL_HEIGHT - 76, TEX.plant).setOrigin(0).setDepth(LOGICAL_HEIGHT - 28);

    // Rug in the middle: the cat-petting area for Phase 1.
    this.add.image(LOGICAL_WIDTH / 2, 330, TEX.rug).setDepth(3);

    // The placed furniture (tables, cushions and so on) is drawn by renderRoom, and redrawn when it changes.
    this.renderRoom();
  }

  /** Furniture just placed where a resident stands would trap him: he steps out of it the short way. */
  private moveCatsOffFurniture(): void {
    for (const cat of this.cats) {
      if (cat.ai.seatId()) continue; // sitting on furniture (inside its footprint) is where he is meant to be
      const spot = clearSpotFor({ x: cat.sprite.x, y: cat.sprite.y }, OBSTACLES, WALK_BOUNDS, catDef(cat.id).start);
      if (spot.x !== cat.sprite.x || spot.y !== cat.sprite.y) cat.ai.relocate(spot.x, spot.y);
    }
  }

  /** Draw every piece of placed furniture from its parts. Called when the room changes. */
  private renderRoom(): void {
    for (const o of this.furnitureObjects) o.destroy();
    this.furnitureObjects = [];
    for (const s of room.slots(this.roomId)) {
      const f = room.furnitureAt(s.id);
      if (!f) continue;
      for (const p of f.parts) {
        const img = this.add.image(s.x + p.dx, s.y + p.dy, p.key).setOrigin(0.5, 1).setDepth(s.y + p.depth);
        if (p.flipX) img.setFlipX(true);
        this.furnitureObjects.push(img);
      }
    }
    this.renderedVersion = room.version;
  }

  private drawLighting(): void {
    // Soft diagonal golden sunbeams falling from the two windows onto the café floor.
    const beams = this.add.graphics().setDepth(995);
    beams.fillStyle(PAL.lampGlow, 0.085);
    beams.fillPoints([
      new Phaser.Geom.Point(44, 154),
      new Phaser.Geom.Point(100, 154),
      new Phaser.Geom.Point(152, 348),
      new Phaser.Geom.Point(72, 348),
    ], true);
    beams.fillPoints([
      new Phaser.Geom.Point(260, 154),
      new Phaser.Geom.Point(316, 154),
      new Phaser.Geom.Point(356, 336),
      new Phaser.Geom.Point(282, 336),
    ], true);

    // Gentle slow-drifting golden dust motes in the sunlight.
    const motes = [
      { x: 78, y: 210 }, { x: 112, y: 256 }, { x: 96, y: 310 },
      { x: 288, y: 215 }, { x: 312, y: 268 }, { x: 298, y: 304 },
    ];
    for (let i = 0; i < motes.length; i++) {
      const m = this.add.rectangle(motes[i].x, motes[i].y, 2, 2, PAL.creamWarm, 0.55).setDepth(996);
      this.tweens.add({
        targets: m,
        x: motes[i].x + (i % 2 === 0 ? 10 : -8),
        y: motes[i].y - 16,
        alpha: { from: 0.25, to: 0.7 },
        duration: 2800 + i * 450,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Soft warm kissaten tint over everything.
    this.add
      .rectangle(0, -view.top, LOGICAL_WIDTH, view.height, PAL.lampGlow, 0.06)
      .setOrigin(0)
      .setDepth(1000);
    void TILE;
  }
}
