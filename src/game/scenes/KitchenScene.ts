import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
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
import { jobProgress, type KitchenEvent } from '../systems/Kitchen';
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
  plate: Phaser.GameObjects.Ellipse;
  title: Phaser.GameObjects.Text;
  /** The cat making this dish, when a staff cat is (hidden otherwise). */
  worker: Phaser.GameObjects.Image;
  prompt: Phaser.GameObjects.Text;
  dish: Phaser.GameObjects.Text;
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
  private leaving = false;

  init(): void {
    // Phaser reuses this scene object on every visit: nothing from the last one may survive (see sceneRestart.test.ts).
    this.leaving = false;
  }

  create(): void {
    const cam = this.cameras.main;
    cam.resetFX();
    cam.setZoom(1);
    cam.setScroll(0, 0);
    cam.fadeIn(250, 0, 0, 0);

    this.drawBackdrop();
    this.tickets = Array.from({ length: SLOTS }, (_, i) => this.makeCard(12 + i * 114, 42, 106, 74, i));
    this.stations = STATIONS.map((s, i) => this.makeStation(s.id, s.name, 12 + (i % 2) * 176, 150 + Math.floor(i / 2) * 150));
    this.shelf = Array.from({ length: SLOTS }, (_, i) => this.makeCard(12 + i * 114, 474, 106, 74, -1));
    text(this, 24, 26, 'ORDERS', 11, PAL.creamShade).setOrigin(0, 0.5);
    text(this, 24, 458, 'SERVING SHELF', 11, PAL.creamShade).setOrigin(0, 0.5);
    this.message = text(this, LOGICAL_WIDTH / 2, 566, '', 12, PAL.lampGlow).setDepth(5);
    this.emptyHint = text(this, LOGICAL_WIDTH / 2, 79, 'No orders yet.\nCats order once they sit down.', 11, PAL.creamShade).setAlign('center');
    this.staffLine = text(this, 226, 604, '', 10, PAL.creamShade).setWordWrapWidth(240).setAlign('center');
    this.drawBackButton();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, MAX_FRAME_MS);
    // Staff keep working while the player is in here: a barista who is at her post takes up orders and makes them.
    staff.update(kitchen, Object.fromEntries(STAFF.map((r) => [r.catId, catStateFor(r.catId)])));
    const events = kitchen.update(dt);
    for (const e of events) this.onReady(e);
    this.refresh();
  }

  private drawBackdrop(): void {
    this.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, PAL.walnutDark).setOrigin(0);
    this.add.rectangle(0, 0, LOGICAL_WIDTH, 132, PAL.walnut).setOrigin(0);
    this.add.rectangle(0, 130, LOGICAL_WIDTH, 4, PAL.outline).setOrigin(0);
    this.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0xffd98a, 0.06).setOrigin(0).setDepth(1000);
  }

  /** A card: a tinted box with a cat portrait, the dish's name and a short note. Order tickets are tappable. */
  private makeCard(x: number, y: number, w: number, h: number, ticketSlot: number): Card {
    const box = this.add.rectangle(x, y, w, h, PAL.cream).setOrigin(0).setStrokeStyle(2, PAL.outline);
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
    const h = 138;
    const box = this.add.rectangle(x, y, w, h, PAL.honey).setOrigin(0).setStrokeStyle(2, PAL.outline);
    box.setInteractive({ useHandCursor: true });
    box.on('pointerdown', () => this.onStationTap(id));
    const title = text(this, x + w / 2, y + 14, name, 12, PAL.outline);
    const plate = this.add.ellipse(x + w / 2, y + 66, 76, 40, PAL.cream).setStrokeStyle(2, PAL.outline);
    const dish = text(this, x + w / 2, y + 64, '', 10, PAL.outline).setWordWrapWidth(70).setAlign('center');
    const prompt = text(this, x + w / 2, y + 104, '', 10, PAL.outline).setWordWrapWidth(w - 12).setAlign('center');
    const barBack = this.add.rectangle(x + 12, y + h - 12, w - 24, 6, PAL.outline).setOrigin(0, 0.5);
    const bar = this.add.rectangle(x + 12, y + h - 12, 0, 6, PAL.sage).setOrigin(0, 0.5);
    const worker = this.add.image(x + 28, y + 64, atlasKey('yuki'), 'idle_0').setVisible(false);
    return { id, box, plate, title, worker, prompt, dish, barBack, bar };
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

  /** Redraw everything from the kitchen's state. Cheap: a handful of objects, set every frame. */
  private refresh(): void {
    const tickets = kitchen.tickets;
    this.emptyHint.setVisible(tickets.length === 0);

    this.tickets.forEach((card, i) => {
      const t = tickets[i];
      this.showCard(card, t);
      if (!t) return;
      const state = t.status === 'waiting' ? 'tap to start' : t.status === 'cooking' ? 'being made' : 'on the shelf';
      card.note.setText(state);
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

    this.staffLine.setText(STAFF.map((r) => dutyLabel(r, staff.duty(r.catId))).join('\n'));

    for (const s of this.stations) {
      const job = kitchen.jobs[s.id];
      const next = kitchen.nextFor(s.id);
      const station = STATIONS.find((x) => x.id === s.id)!;
      s.worker.setVisible(!!job?.staff);
      if (job) {
        s.dish.setText(menuItem(kitchen.ticket(job.ticketId)!.item).name);
        const w = job.staff;
        if (w) {
          s.worker.setTexture(atlasKey(w.catId), 'idle_0');
          s.prompt.setText(`${catDef(w.catId).name} is making it...`);
          s.prompt.setColor(css(PAL.outline));
          s.box.setFillStyle(PAL.honey);
        } else {
          s.prompt.setText(job.prep.prompt);
          s.prompt.setColor(css(job.prep.wantsTap ? PAL.terracotta : PAL.outline));
          s.box.setFillStyle(job.prep.wantsTap ? PAL.honeyLight : PAL.honey);
        }
        s.bar.width = s.barBack.width * jobProgress(job);
      } else {
        s.dish.setText('');
        s.prompt.setText(next ? `Tap to start ${menuItem(next.item).name}` : station.idle);
        s.prompt.setColor(css(PAL.outlineSoft));
        s.bar.width = 0;
        s.box.setFillStyle(next ? PAL.honeyLight : PAL.honey);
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
      if (next) kitchen.start(next.id);
      else this.say('Nothing to make here right now.');
      return;
    }
    const { result, events } = kitchen.tap(id);
    if (result.counted) {
      this.playSound(result.sound);
      this.tweens.add({ targets: view.plate, scaleX: 1.12, scaleY: 0.88, duration: 70, yoyo: true });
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
    audio.chirp();
    this.say(`${menuItem(e.item).name} is ready!`);
    const view = this.stations.find((s) => s.id === e.station)!;
    this.tweens.add({ targets: view.plate, scale: 1.3, duration: 150, yoyo: true });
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
