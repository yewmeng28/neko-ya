import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { UI_ICON } from '../art/uiArt';
import { atlasKey } from '../art/atlas';
import { audio } from '../audio/audio';
import { menuItem } from '../data/menu';
import { STATIONS, type StationId } from '../data/recipes';
import { coatCatId } from '../data/visitors';
import { kitchen } from '../state/kitchenState';
import { staff } from '../state/staffState';
import { catStateFor } from '../state/catState';
import { catDef } from '../data/cats';
import { STAFF } from '../data/staff';
import { dutyLabel } from '../systems/Staff';
import { economy } from '../state/economyState';
import { INGREDIENTS, ingredient } from '../data/ingredients';
import { UPGRADES, type Upgrade } from '../data/upgrades';
import { jobProgress, type KitchenEvent } from '../systems/Kitchen';
import { artStateOf } from '../systems/ArtState';
import { StationArt } from '../ui/StationArt';
import type { Sound } from '../data/recipes';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const MAX_FRAME_MS = 250;
/** Orders and dishes shown at once (the café never seats more visitors than this). */
const SLOTS = 3;

const FONT = { fontFamily: 'monospace' };
const text = (scene: Phaser.Scene, x: number, y: number, s: string, size: number, colour: number = PAL.cream) =>
  scene.add.text(x, y, s, { ...FONT, fontSize: `${size}px`, color: css(colour) }).setOrigin(0.5);

/** A little cat portrait (the cat's idle frame at 1x) with a label, used on order tickets and on the shelf. */
interface Card {
  box: Phaser.GameObjects.Rectangle;
  portrait: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
}

interface StationView {
  id: StationId;
  box: Phaser.GameObjects.Rectangle;
  /** The animated props: fish, milk, kettle, grill... (see ui/StationArt.ts). */
  art: StationArt;
  title: Phaser.GameObjects.Text;
  /** The cat making this dish, when a staff cat is (hidden otherwise). */
  worker: Phaser.GameObjects.Image;
  prompt: Phaser.GameObjects.Text;
  barBack: Phaser.GameObjects.Rectangle;
  bar: Phaser.GameObjects.Rectangle;
}

/**
 * The kitchen counter, close up: order tickets along the top, four stations (each a short tap-and-wait recipe) and
 * the serving shelf where finished dishes wait. There are no timers and nothing can go wrong. All the rules are in
 * systems/Kitchen.ts and systems/Prep.ts; this only draws them and passes taps on.
 */
export class KitchenScene extends Phaser.Scene {
  constructor() {
    super('Kitchen');
  }

  private tickets!: Card[];
  private shelf!: Card[];
  private stations!: StationView[];
  private message!: Phaser.GameObjects.Text;
  private emptyHint!: Phaser.GameObjects.Text;
  private staffLine!: Phaser.GameObjects.Text;
  private fishText!: Phaser.GameObjects.Text;
  private pantryLabel!: Phaser.GameObjects.Text;
  /** Everything in the pantry & shop panel while it is open (empty when closed). */
  private shopObjects!: Phaser.GameObjects.GameObject[];
  private leaving = false;

  init(): void {
    // Phaser reuses this scene object on every visit: nothing from the last one may survive (see sceneRestart.test.ts).
    this.leaving = false;
    this.shopObjects = [];
  }

  create(): void {
    const cam = this.cameras.main;
    cam.resetFX();
    cam.setZoom(1);
    cam.setScroll(0, 0);
    cam.fadeIn(250, 0, 0, 0);

    this.drawBackdrop();
    this.tickets = Array.from({ length: SLOTS }, (_, i) => this.makeCard(12 + i * 114, 42, 106, 74, i));
    this.stations = STATIONS.map((s, i) => this.makeStation(s.id, s.name, 12 + (i % 2) * 176, 126 + Math.floor(i / 2) * 106));
    this.shelf = Array.from({ length: SLOTS }, (_, i) => this.makeCard(12 + i * 114, 468, 106, 74, -1));
    text(this, 24, 26, 'ORDERS', 11, PAL.creamShade).setOrigin(0, 0.5);
    text(this, 24, 454, 'SERVING SHELF', 11, PAL.creamShade).setOrigin(0, 0.5);
    this.message = text(this, LOGICAL_WIDTH / 2, 566, '', 12, PAL.lampGlow).setDepth(5);
    this.emptyHint = text(this, LOGICAL_WIDTH / 2, 79, 'No orders yet.\nCats order once they sit down.', 11, PAL.creamShade).setAlign('center');
    this.fishText = text(this, LOGICAL_WIDTH - 12, 26, '', 11, PAL.lampGlow).setOrigin(1, 0.5);
    this.add.image(LOGICAL_WIDTH - 76, 26, UI_ICON.fish).setOrigin(0.5);
    this.staffLine = text(this, 268, 604, '', 10, PAL.creamShade).setWordWrapWidth(168).setAlign('center');
    this.drawBackButton();
    this.drawPantryButton();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, MAX_FRAME_MS);
    // Staff keep working while the player is in here: a barista who is at her post takes up orders and makes them.
    staff.update(kitchen, Object.fromEntries(STAFF.map((r) => [r.catId, catStateFor(r.catId)])));
    const events = kitchen.update(dt);
    for (const e of events) this.onReady(e);
    this.refresh();
    this.animate(dt);
  }

  /** Bring each station's props up to date with what its job is doing. */
  private animate(dt: number): void {
    for (const s of this.stations) {
      const job = kitchen.jobs[s.id];
      const ticket = job ? kitchen.ticket(job.ticketId) : undefined;
      s.art.sync(job && ticket ? artStateOf(job, ticket.item, ticket.stage) : null, dt);
    }
  }

  private drawBackdrop(): void {
    // Rich honey-wood counter surface for stations.
    this.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, PAL.walnutDark).setOrigin(0);
    // Warm cream subway-tile backsplash behind the order rail.
    const g = this.add.graphics();
    g.fillStyle(PAL.creamShade, 1);
    g.fillRect(0, 0, LOGICAL_WIDTH, 130);
    g.fillStyle(PAL.cream, 1);
    for (let row = 0; row < 8; row++) {
      const y = row * 16;
      const off = (row % 2) * 16;
      for (let x = -16; x < LOGICAL_WIDTH; x += 32) {
        g.fillRect(x + off + 1, y + 1, 30, 14);
      }
    }
    // Wooden order rail trim & counter lip.
    this.add.rectangle(0, 0, LOGICAL_WIDTH, 38, PAL.walnut).setOrigin(0);
    this.add.rectangle(0, 36, LOGICAL_WIDTH, 2, PAL.honeyLight, 0.45).setOrigin(0);
    this.add.rectangle(0, 128, LOGICAL_WIDTH, 6, PAL.honey).setOrigin(0);
    this.add.rectangle(0, 134, LOGICAL_WIDTH, 3, PAL.walnutDeep).setOrigin(0);
    // Serving shelf wood plank band.
    this.add.rectangle(0, 444, LOGICAL_WIDTH, 110, PAL.walnut).setOrigin(0);
    this.add.rectangle(0, 444, LOGICAL_WIDTH, 3, PAL.honeyLight, 0.5).setOrigin(0);
    // Warm kissaten lighting tint.
    this.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, PAL.lampGlow, 0.05).setOrigin(0).setDepth(1000);
  }

  /** A card: a tinted box with a cat portrait, the dish's name and a short note. Order tickets are tappable. */
  private makeCard(x: number, y: number, w: number, h: number, ticketSlot: number): Card {
    const box = this.add.rectangle(x, y, w, h, PAL.creamWarm).setOrigin(0).setStrokeStyle(2, PAL.walnutDeep);
    // Tiny masking-tape tab pinning order tickets to the rail.
    if (ticketSlot >= 0) {
      this.add.rectangle(x + w / 2, y, 22, 6, PAL.honeyLight, 0.85).setOrigin(0.5);
    }
    const portrait = this.add.image(x + 22, y + h / 2 - 4, atlasKey(coatCatId('grey')), 'idle_0').setOrigin(0.5);
    const label = text(this, x + w - 36, y + 22, '', 10, PAL.outline).setWordWrapWidth(66).setAlign('center');
    const note = text(this, x + w / 2, y + h - 10, '', 9, PAL.outlineSoft);
    if (ticketSlot >= 0) {
      box.setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => this.onTicketTap(ticketSlot));
    }
    return { box, portrait, label, note };
  }

  private makeStation(id: StationId, name: string, x: number, y: number): StationView {
    const w = 164;
    const h = 100;
    const box = this.add.rectangle(x, y, w, h, PAL.creamShade).setOrigin(0).setStrokeStyle(2, PAL.outline);
    box.setInteractive({ useHandCursor: true });
    box.on('pointerdown', () => this.onStationTap(id));
    const title = text(this, x + 8, y + 9, name, 10, PAL.outline).setOrigin(0, 0.5).setDepth(4);
    const art = new StationArt(this, id, x + w / 2, y + 76);
    const prompt = text(this, x + w / 2, y + 86, '', 10, PAL.outline).setWordWrapWidth(w - 12).setAlign('center').setDepth(4);
    const barBack = this.add.rectangle(x + 12, y + h - 5, w - 24, 4, PAL.outline).setOrigin(0, 0.5);
    const bar = this.add.rectangle(x + 12, y + h - 5, 0, 4, PAL.sage).setOrigin(0, 0.5);
    const worker = this.add.image(x + w - 20, y + 26, atlasKey('yuki'), 'idle_0').setVisible(false).setDepth(4);
    return { id, box, art, title, worker, prompt, barBack, bar };
  }

  private drawBackButton(): void {
    const back = this.add.container(48, 604).setDepth(900);
    back.add([
      this.add.rectangle(0, 0, 80, 40, PAL.terracotta).setStrokeStyle(2, PAL.outline),
      text(this, 0, 0, '← café', 13),
    ]);
    back.setSize(80, 40).setInteractive();
    back.on('pointerup', () => this.leave());
  }

  private drawPantryButton(): void {
    const b = this.add.container(132, 604).setDepth(900);
    this.pantryLabel = text(this, 0, 0, 'pantry', 13);
    b.add([this.add.rectangle(0, 0, 78, 40, PAL.sageDark).setStrokeStyle(2, PAL.outline), this.pantryLabel]);
    b.setSize(78, 40).setInteractive();
    b.on('pointerup', () => this.renderShop(''));
  }

  /**
   * The pantry & shop panel, drawn from scratch each time something changes (a few dozen objects, only while open).
   * Ingredients are restocked for fish; upgrades are bought once. All rules are in systems/Economy.ts.
   */
  private renderShop(note: string): void {
    this.closeShop();
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.shopObjects.push(o);
      return o;
    };
    const D = 2000;
    // A dim backdrop that also swallows taps, so nothing underneath is pressed by accident.
    add(this.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0x000000, 0.6).setOrigin(0).setDepth(D).setInteractive());
    add(this.add.rectangle(12, 36, 336, 570, PAL.cream).setOrigin(0).setStrokeStyle(2, PAL.outline).setDepth(D + 1));
    const label = (x: number, y: number, s: string, size = 11, colour: number = PAL.outline, originX = 0.5) =>
      add(text(this, x, y, s, size, colour).setOrigin(originX, 0.5).setDepth(D + 2));
    const button = (x: number, y: number, w: number, s: string, enabled: boolean, onTap: () => void) => {
      const box = add(this.add.rectangle(x, y, w, 26, enabled ? PAL.sage : PAL.creamShade).setOrigin(1, 0.5).setStrokeStyle(2, enabled ? PAL.outline : PAL.steel).setDepth(D + 2));
      label(x - w / 2, y, s, 10, enabled ? PAL.outline : PAL.steelDark);
      if (enabled) box.setInteractive({ useHandCursor: true }).on('pointerdown', onTap);
    };

    label(24, 56, 'Pantry & shop', 14, PAL.outline, 0);
    label(336, 56, `fish ${economy.fish} · lv ${economy.level}`, 11, PAL.terracotta, 1);

    label(24, 86, 'INGREDIENTS', 10, PAL.outlineSoft, 0);
    INGREDIENTS.forEach((ing, i) => {
      const y = 106 + i * 26;
      const have = economy.stockOf(ing.id);
      label(24, y, ing.name, 11, PAL.outline, 0);
      label(196, y, `${have}/${economy.stockCap}`, 11, have === 0 ? PAL.terracotta : PAL.outline);
      const full = have >= economy.stockCap;
      const canPay = economy.fish >= ing.price;
      const free = !full && !canPay && have === 0;
      const text_ = full ? 'full' : free ? 'free portion' : `+${ing.portions} · ${ing.price} fish`;
      button(336, y, 92, text_, !full && (canPay || free), () => {
        const r = economy.buy(ing.id);
        this.renderShop(r.ok ? (r.free ? `A free portion of ${ing.name.toLowerCase()}, on the house.` : `Bought ${r.bought} ${ing.name.toLowerCase()}.`) : 'Not enough fish.');
      });
    });

    label(24, 318, 'UPGRADES', 10, PAL.outlineSoft, 0);
    UPGRADES.forEach((u, j) => {
      const y = 348 + j * 48;
      label(24, y - 8, u.name, 11, PAL.outline, 0);
      label(24, y + 8, u.blurb, 9, PAL.outlineSoft, 0);
      const r = economy.canBuyUpgrade(u.id);
      button(336, y, 92, this.upgradeLabel(u, r), r.ok, () => {
        economy.buyUpgrade(u.id);
        this.renderShop(`${u.name}: bought!`);
      });
    });

    label(LOGICAL_WIDTH / 2, 556, note, 10, PAL.terracotta);
    const close = add(this.add.rectangle(LOGICAL_WIDTH / 2, 584, 120, 30, PAL.terracotta).setStrokeStyle(2, PAL.outline).setDepth(D + 2).setInteractive({ useHandCursor: true }));
    close.on('pointerdown', () => this.closeShop());
    label(LOGICAL_WIDTH / 2, 584, 'close', 12, PAL.cream);
    audio.pour();
  }

  private upgradeLabel(u: Upgrade, r: ReturnType<typeof economy.canBuyUpgrade>): string {
    if (r.ok) return `${u.cost} fish`;
    if (r.reason === 'owned') return 'owned';
    if (r.reason === 'level') return `level ${u.minLevel}`;
    if (r.reason === 'requires') return 'needs earlier';
    return `${u.cost} fish`;
  }

  private closeShop(): void {
    for (const o of this.shopObjects) o.destroy();
    this.shopObjects = [];
  }

  /** Redraw everything from the kitchen's state. Cheap: a handful of objects, set every frame. */
  private refresh(): void {
    this.fishText.setText(`fish ${economy.fish} · lv ${economy.level}`);
    const anyMissing = kitchen.tickets.some((t) => t.status === 'waiting' && kitchen.missingFor(t.item, t.stage));
    this.pantryLabel.setText(anyMissing ? 'pantry !' : 'pantry');
    this.pantryLabel.setColor(css(anyMissing ? PAL.lampGlow : PAL.cream));
    const tickets = kitchen.tickets;
    this.emptyHint.setVisible(tickets.length === 0);

    this.tickets.forEach((card, i) => {
      const t = tickets[i];
      this.showCard(card, t);
      if (!t) return;
      const missing = t.status === 'waiting' ? kitchen.missingFor(t.item, t.stage) : null;
      const next = STATIONS.find((s) => s.id === kitchen.stationFor(t))!.name.toLowerCase();
      const state = missing ? `out of ${ingredient(missing).name.toLowerCase()}` : t.status === 'waiting' ? (t.stage > 0 ? `now: ${next}` : 'tap to start') : t.status === 'cooking' ? 'being made' : 'on the shelf';
      card.note.setText(state);
      card.note.setColor(css(missing ? PAL.terracotta : PAL.outlineSoft));
      card.box.setFillStyle(t.status === 'waiting' ? PAL.cream : t.status === 'cooking' ? PAL.honeyLight : PAL.sage);
    });

    const ready = kitchen.shelf;
    this.shelf.forEach((card, i) => {
      const t = ready[i];
      this.showCard(card, t, true);
      if (t) {
        card.note.setText('ready');
        card.box.setFillStyle(PAL.sage);
      } else {
        card.box.setFillStyle(PAL.walnut);
      }
    });

    this.staffLine.setText(STAFF.filter((r) => r.kind === 'kitchen').map((r) => dutyLabel(r, staff.duty(r.catId))).join('\n'));

    for (const s of this.stations) {
      const job = kitchen.jobs[s.id];
      const next = kitchen.nextFor(s.id);
      const station = STATIONS.find((x) => x.id === s.id)!;
      s.worker.setVisible(!!job?.staff);
      if (job) {
        s.title.setText(`${STATIONS.find((x) => x.id === s.id)!.name}: ${menuItem(kitchen.ticket(job.ticketId)!.item).name}`);
        const w = job.staff;
        if (w) {
          s.worker.setTexture(atlasKey(w.catId), 'idle_0');
          s.prompt.setText(`${catDef(w.catId).name} is making it...`);
          s.prompt.setColor(css(PAL.outline));
          s.box.setFillStyle(PAL.creamShade);
        } else {
          s.prompt.setText(job.prep.prompt);
          s.prompt.setColor(css(job.prep.wantsTap ? PAL.terracotta : PAL.outline));
          s.box.setFillStyle(job.prep.wantsTap ? PAL.cream : PAL.creamShade);
        }
        const left = !w ? job.prep.timeoutLeft : null;
        if (left !== null) {
          s.bar.setFillStyle(PAL.terracotta);
          s.bar.width = s.barBack.width * left;
        } else {
          s.bar.setFillStyle(PAL.sage);
          s.bar.width = s.barBack.width * jobProgress(job);
        }
      } else {
        s.title.setText(station.name);
        const missing = next ? kitchen.missingFor(next.item, next.stage) : null;
        s.prompt.setText(missing ? `Out of ${ingredient(missing).name.toLowerCase()}` : next ? `Tap to start ${menuItem(next.item).name}` : station.idle);
        s.prompt.setColor(css(missing ? PAL.terracotta : PAL.outlineSoft));
        s.bar.width = 0;
        s.box.setFillStyle(next && !missing ? PAL.cream : PAL.creamShade);
      }
    }
  }

  /** Fill a card from a ticket, or hide it when there is none. */
  private showCard(card: Card, t: { item: string; coatId: string } | undefined, keepBox = false): void {
    const show = !!t;
    card.box.setVisible(show || keepBox);
    card.portrait.setVisible(show);
    card.label.setVisible(show);
    card.note.setVisible(show);
    if (!t) return;
    card.portrait.setTexture(atlasKey(coatCatId(t.coatId)), 'idle_0');
    card.label.setText(menuItem(t.item).name);
  }

  private onTicketTap(slot: number): void {
    const t = kitchen.tickets[slot];
    if (!t) return;
    const r = kitchen.start(t.id);
    if (r.ok) {
      audio.chirp();
      this.say(`${menuItem(t.item).name}: to the ${STATIONS.find((s) => s.id === r.station)!.name.toLowerCase()}`);
    } else if (r.reason === 'out-of-stock') {
      this.say(`Out of ${ingredient(r.missing).name.toLowerCase()}: restock at the pantry.`);
    } else if (r.reason === 'busy') {
      this.say('That station is busy. It will wait.');
    } else if (r.reason === 'started') {
      this.say(t.status === 'ready' ? 'Ready: take it to the cat in the café.' : 'Already being made.');
    }
  }

  private onStationTap(id: StationId): void {
    const view = this.stations.find((s) => s.id === id)!;
    if (kitchen.jobs[id]?.staff) {
      this.say(`${catDef(kitchen.jobs[id]!.staff!.catId).name} is on it.`);
      return;
    }
    if (!kitchen.jobs[id]) {
      const next = kitchen.nextFor(id);
      if (!next) this.say('Nothing to make here right now.');
      else {
        const r = kitchen.start(next.id);
        if (!r.ok && r.reason === 'out-of-stock') this.say(`Out of ${ingredient(r.missing).name.toLowerCase()}: restock at the pantry.`);
      }
      return;
    }
    const job = kitchen.jobs[id]!;
    const ticket = kitchen.ticket(job.ticketId);
    const before = ticket ? artStateOf(job, ticket.item, ticket.stage) : null; // the step as it is when the finger lands
    const { result, events } = kitchen.tap(id);
    if (result.counted) {
      this.playSound(result.sound);
      if (before) view.art.tapped({ ...before, tapsDone: before.tapsDone + 1 });
    } else {
      this.say('Wait for it...');
    }
    for (const e of events) this.onReady(e);
  }

  private playSound(sound: Sound | null): void {
    if (sound === 'pour') audio.pour();
    else if (sound) audio.eat();
  }

  private onReady(e: KitchenEvent): void {
    if (e.type === 'expired') {
      audio.pour();
      this.say(e.message);
      return;
    }
    audio.chirp();
    if (e.type === 'stage') {
      // Half made: it now waits for its next station.
      this.say(`${menuItem(e.item).name}: on to the ${STATIONS.find((s) => s.id === e.next)!.name.toLowerCase()}`);
    } else {
      this.say(`${menuItem(e.item).name} is ready!`);
    }
  }

  private say(s: string): void {
    this.message.setText(s).setAlpha(1);
    this.tweens.killTweensOf(this.message);
    this.tweens.add({ targets: this.message, alpha: 0, delay: 1400, duration: 600 });
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Cafe', { fromKitchen: true }));
  }
}
