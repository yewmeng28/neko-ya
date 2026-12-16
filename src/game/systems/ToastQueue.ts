/**
 * Where on-screen messages go so they never sit on top of each other. The messages ("Biscuit is fonder of the café!", "Level 3!")
 * are stacked in lanes, one below the next; a message takes as many lanes as it has lines, and if there is no room it waits its turn
 * and appears as soon as there is. Pure: time is passed in, nothing is drawn here (see ui/Toasts.ts).
 */
export interface ToastItem {
  text: string;
  /** How long it stays up once shown, in ms. */
  ms: number;
  /** How many lanes it needs (one per line of text). */
  span: number;
}

export interface StartedToast {
  item: ToastItem;
  /** The first lane it occupies (0 is the top one). */
  lane: number;
}

export class ToastQueue {
  /** When each lane becomes free again. */
  private readonly freeAt: number[];
  private readonly waiting: ToastItem[] = [];

  constructor(readonly lanes = 8) {
    this.freeAt = new Array(lanes).fill(0);
  }

  /** Add a message. It is shown on the next `tick` with room for it, in the order added. */
  push(text: string, ms = 2600, span?: number): void {
    const lines = text.split('\n').length;
    this.waiting.push({ text, ms, span: Math.min(this.lanes, Math.max(1, span ?? lines)) });
  }

  /** Start every waiting message that now fits (in order; a message that does not fit holds back those behind it). */
  tick(now: number): StartedToast[] {
    const started: StartedToast[] = [];
    while (this.waiting.length) {
      const item = this.waiting[0];
      const lane = this.findLanes(now, item.span);
      if (lane < 0) break;
      this.waiting.shift();
      for (let i = lane; i < lane + item.span; i++) this.freeAt[i] = now + item.ms;
      started.push({ item, lane });
    }
    return started;
  }

  /** The first run of `span` free lanes, or -1. */
  private findLanes(now: number, span: number): number {
    for (let start = 0; start + span <= this.lanes; start++) {
      let ok = true;
      for (let i = start; i < start + span; i++) {
        if (this.freeAt[i] > now) {
          ok = false;
          break;
        }
      }
      if (ok) return start;
    }
    return -1;
  }

  get pending(): number {
    return this.waiting.length;
  }
}
