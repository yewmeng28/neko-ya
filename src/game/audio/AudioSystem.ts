import { BUS_DEFAULTS, busGain, pickVariant, purrParams, purrSampleParams, type Bus } from './audioParams';

interface PurrGraph {
  out: GainNode;
  am: GainNode;
  lowpass: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  breath: GainNode;
}

type AudioContextCtor = typeof AudioContext;

/** A recorded purr, looping, with its filter and volume (see loadSamples). */
interface SamplePurr {
  src: AudioBufferSourceNode;
  lowpass: BiquadFilterNode;
  out: GainNode;
}

/** The recorded sounds, if public/audio has them (made by scripts/prepare-audio.mjs). Empty means: use the synthesised ones. */
interface Samples {
  purr: AudioBuffer | null;
  meows: AudioBuffer[];
  chirps: AudioBuffer[];
}

/**
 * All of Neko-ya's sound, synthesised with Web Audio (no audio files yet; see docs/ASSET_MANIFEST.md).
 *
 * iPhone notes:
 *  - iOS Safari only allows audio after a real user gesture. `installUnlockListeners` hooks the
 *    first touch/click, creates the AudioContext inside it and resumes it. Until then every call
 *    here is a silent no-op, so nothing plays unexpectedly.
 *  - iOS can put the context in an "interrupted" state (phone call, app switch). We try to resume
 *    on every later gesture and when the page becomes visible again.
 *  - `navigator.audioSession.type = 'playback'` stops the ring/silent switch muting the game
 *    (iOS 16.4+; ignored elsewhere).
 *  - We use our own AudioContext; Phaser's audio is disabled in the game config.
 *
 * The purr is one continuous graph (looped noise through a low-pass filter, pulsed at about
 * 25 Hz). It is started once and only its parameters ramp, so it never restarts or clicks.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buses: Partial<Record<Bus, GainNode>> = {};
  private purr: PurrGraph | null = null;
  private muted = false;
  private volumes: Record<Bus, number> = { ...BUS_DEFAULTS };
  private lastPurrUpdate = -1;
  private samples: Samples = { purr: null, meows: [], chirps: [] };
  private samplePurr: SamplePurr | null = null;
  private lastMeow = -1;
  private lastChirp = -1;
  private lastPlayed = new Map<string, number>();
  private listening = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  /** 'running', 'suspended', 'interrupted', or 'locked' before the first gesture. */
  get state(): string {
    return this.ctx ? this.ctx.state : 'locked';
  }

  get isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Hook the first user gesture (and every later one, to recover from interruptions). */
  installUnlockListeners(target: Window = window): void {
    if (this.listening) return;
    this.listening = true;
    const handler = () => this.unlock();
    // pointerup/touchend/click count as user activation on iOS; touchstart does not.
    for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) {
      target.addEventListener(ev, handler, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stopPurr();
      else this.resumeIfNeeded();
    });
  }

  /** Create (first time) and resume the audio context. Must be called from a user gesture. */
  unlock(): void {
    if (!this.ctx && !this.build()) return;
    this.resumeIfNeeded();
    const ctx = this.ctx;
    if (!ctx) return;
    // A one-sample silent blip: older iOS versions only treat the context as unlocked after something plays.
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
  }

  // --- volumes ---

  setVolume(bus: Bus, volume: number): void {
    this.volumes[bus] = Math.min(1, Math.max(0, volume));
    this.applyBus(bus);
    this.persistSettings();
  }

  getVolume(bus: Bus): number {
    return this.volumes[bus];
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    (Object.keys(this.volumes) as Bus[]).forEach((b) => this.applyBus(b));
    this.persistSettings();
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Restore saved volume & mute settings from localStorage (safe no-op in tests or private mode). */
  restoreSettings(): void {
    try {
      const raw = window.localStorage?.getItem('neko-ya:audio');
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Record<Bus, unknown>> & { muted?: unknown };
      for (const bus of ['music', 'ambient', 'cat'] as Bus[]) {
        const v = parsed[bus];
        if (typeof v === 'number' && Number.isFinite(v)) {
          this.volumes[bus] = Math.min(1, Math.max(0, v));
          this.applyBus(bus);
        }
      }
      if (typeof parsed.muted === 'boolean') {
        this.muted = parsed.muted;
        (Object.keys(this.volumes) as Bus[]).forEach((b) => this.applyBus(b));
      }
    } catch {
      /* ignore storage errors */
    }
  }

  private persistSettings(): void {
    try {
      window.localStorage?.setItem('neko-ya:audio', JSON.stringify({ ...this.volumes, muted: this.muted }));
    } catch {
      /* ignore storage errors */
    }
  }

  // --- purring ---

  /** Drive the purr from petting intensity (0..1). Call every frame; cheap, and a no-op until unlocked. */
  setPurr(intensity: number): void {
    const ctx = this.ctx;
    const p = this.purr;
    if (!ctx || !p || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - this.lastPurrUpdate < 0.04) return; // no need to retarget every frame
    this.lastPurrUpdate = now;

    // A recorded purr, once loaded, replaces the synthesised one.
    if (this.samplePurr) {
      const sp = purrSampleParams(intensity);
      const tc = 0.12;
      this.samplePurr.out.gain.setTargetAtTime(sp.gain, now, tc);
      this.samplePurr.lowpass.frequency.setTargetAtTime(sp.cutoffHz, now, tc);
      this.samplePurr.src.playbackRate.setTargetAtTime(sp.rate, now, 0.25);
      return;
    }

    const params = purrParams(intensity);
    const tc = 0.12; // smooth ramps: the purr swells and fades, never jumps
    p.out.gain.setTargetAtTime(params.gain, now, tc);
    p.lowpass.frequency.setTargetAtTime(params.cutoffHz, now, tc);
    p.lfo.frequency.setTargetAtTime(params.lfoHz, now, tc);
    p.lfoGain.gain.setTargetAtTime(params.lfoDepth / 2, now, tc);
    p.am.gain.setTargetAtTime(1 - params.lfoDepth / 2, now, tc);
    p.breath.gain.setTargetAtTime(params.breathGain, now, tc);
  }

  /** Fade the purr out quickly (the cat moved away, or the page was hidden). */
  stopPurr(): void {
    const ctx = this.ctx;
    if (ctx && this.samplePurr) this.samplePurr.out.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    if (!ctx || !this.purr) return;
    this.purr.out.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    this.purr.breath.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  }

  // --- one-shots (throttled so they never pile up) ---

  /** A soft, short "mew". */
  meow(): void {
    const ctx = this.ctx;
    const bus = this.buses.cat;
    if (!ctx || !bus || ctx.state !== 'running' || !this.canPlay('meow', 3500)) return;
    if (this.samples.meows.length) {
      this.lastMeow = pickVariant(this.samples.meows.length, this.lastMeow, Math.random());
      this.playSample(this.samples.meows[this.lastMeow], bus, 0.7 + Math.random() * 0.3, 0.93 + Math.random() * 0.14);
      return;
    }
    const t = ctx.currentTime;
    const dur = 0.5;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(820, t + 0.18);
    osc.frequency.exponentialRampToValueAtTime(470, t + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.32, t + 0.05);
    env.gain.setTargetAtTime(0, t + 0.22, 0.09);

    // Two vocal "formants" give the sawtooth a mouth-like tone.
    for (const [freq, q, level] of [[850, 4, 1], [1900, 6, 0.5]] as const) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(f).connect(g).connect(env);
    }
    env.connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.1);
  }

  /** A happy two-note chirp. */
  chirp(): void {
    const ctx = this.ctx;
    const bus = this.buses.cat;
    if (!ctx || !bus || ctx.state !== 'running' || !this.canPlay('chirp', 1500)) return;
    if (this.samples.chirps.length) {
      this.lastChirp = pickVariant(this.samples.chirps.length, this.lastChirp, Math.random());
      this.playSample(this.samples.chirps[this.lastChirp], bus, 0.7 + Math.random() * 0.3, 0.95 + Math.random() * 0.1);
      return;
    }
    const t = ctx.currentTime;
    for (let k = 0; k < 2; k++) {
      const start = t + k * 0.12;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(900 + k * 150, start);
      osc.frequency.exponentialRampToValueAtTime(1500 + k * 200, start + 0.08);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(0.22, start + 0.02);
      env.gain.linearRampToValueAtTime(0, start + 0.1);
      osc.connect(env).connect(bus);
      osc.start(start);
      osc.stop(start + 0.12);
    }
  }

  /** A few quick crunches: a cat eating. Quiet, and throttled so several cats do not pile up. */
  eat(): void {
    const ctx = this.ctx;
    const bus = this.buses.cat;
    if (!ctx || !bus || ctx.state !== 'running' || !this.canPlay('eat', 1500)) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 4; k++) this.noiseBurst(t + k * 0.13, 0.05, 2200, 0.1, bus);
  }

  /** A soft pouring swish: filling a bowl. */
  pour(): void {
    const ctx = this.ctx;
    const bus = this.buses.ambient;
    if (!ctx || !bus || ctx.state !== 'running' || !this.canPlay('pour', 800)) return;
    this.noiseBurst(ctx.currentTime, 0.35, 1200, 0.12, bus);
  }

  /** One short burst of filtered noise. */
  private noiseBurst(start: number, dur: number, freq: number, level: number, bus: GainNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.2;
    const env = ctx.createGain();
    env.gain.setValueAtTime(level, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(env).connect(bus);
    src.start(start);
  }

  /** One line of state for the debug overlay. */
  debugInfo(): string {
    const s = this.samples;
    const real = s.purr || s.meows.length || s.chirps.length ? `recorded: purr ${s.purr ? 'yes' : 'no'}, ${s.meows.length} meow, ${s.chirps.length} chirp` : 'synthesised';
    return `audio ${this.state}${this.muted ? ' (muted)' : ''} · ${real}`;
  }

  /** Play a recording once, with a little random pitch and volume so repeats never sound identical. */
  private playSample(buffer: AudioBuffer, bus: GainNode, level: number, rate: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = level;
    src.connect(g).connect(bus);
    src.start();
  }

  /**
   * Load the recorded sounds from public/audio (see scripts/prepare-audio.mjs and docs/AUDIO.md). Anything missing or
   * unreadable is simply skipped and the synthesised sound stays in use, so the game is never silent.
   */
  private async loadSamples(ctx: AudioContext): Promise<void> {
    try {
      const base = import.meta.env.BASE_URL ?? './';
      const res = await fetch(`${base}audio/manifest.json`);
      if (!res.ok) return;
      const m = (await res.json().catch(() => null)) as { purr?: unknown; meows?: unknown; chirps?: unknown } | null; // a dev server may answer with a web page
      if (!m || typeof m !== 'object') return;
      const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[\w.-]+\.wav$/.test(x)) : []);
      const load = async (file: string): Promise<AudioBuffer | null> => {
        try {
          const data = await (await fetch(`${base}audio/${file}`)).arrayBuffer();
          // The callback form works on every iPhone, including older Safari that has no promise version.
          return await new Promise<AudioBuffer>((ok, fail) => ctx.decodeAudioData(data, ok, fail));
        } catch {
          return null;
        }
      };
      const loadAll = async (list: unknown) => (await Promise.all(names(list).map(load))).filter((b): b is AudioBuffer => b !== null);
      const [purr, meows, chirps] = await Promise.all([typeof m.purr === 'string' ? load(m.purr) : Promise.resolve(null), loadAll(m.meows), loadAll(m.chirps)]);
      this.samples = { purr, meows, chirps };
      if (purr) this.buildSamplePurr(ctx, purr);
    } catch {
      /* no recordings: stay with the synthesised sounds */
    }
  }

  /** A recorded purr that loops for as long as the page is open; only its volume, brightness and speed change. */
  private buildSamplePurr(ctx: AudioContext, buffer: AudioBuffer): void {
    const bus = this.buses.cat;
    if (!bus || this.samplePurr) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true; // the file already has a seamless loop baked in
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 900;
    const out = ctx.createGain();
    out.gain.value = 0;
    src.connect(lowpass).connect(out).connect(bus);
    src.start();
    this.samplePurr = { src, lowpass, out };
    // The synthesised purr is retired: silence it so only the real one is heard.
    this.purr?.out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    this.purr?.breath.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }

  // --- internals ---

  private build(): boolean {
    const Ctor: AudioContextCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
    if (!Ctor) return false;

    // Keep sound on when the iPhone silent switch is on (iOS 16.4+).
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) {
      try {
        session.type = 'playback';
      } catch {
        /* unsupported value: ignore */
      }
    }

    const ctx = new Ctor({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    for (const bus of Object.keys(this.volumes) as Bus[]) {
      const g = ctx.createGain();
      g.connect(this.master);
      this.buses[bus] = g;
      this.applyBus(bus);
    }
    this.buildPurr(ctx);
    this.buildAmbience(ctx);
    this.startMusic();
    void this.loadSamples(ctx); // real recordings, if there are any; the synthesised sounds cover until then (and if not)
    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'interrupted' || ctx.state === 'suspended') this.stopPurr();
    });
    return true;
  }

  private buildPurr(ctx: AudioContext): void {
    const bus = this.buses.cat;
    if (!bus) return;

    // Two seconds of brown noise (a deep rumble), looped.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    const noise = (): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      return s;
    };

    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(bus);

    // The pulse: gain wobbles between (1 - depth) and 1 at the LFO rate.
    const am = ctx.createGain();
    am.gain.value = 0.75;
    am.connect(out);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 25;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.25;
    lfo.connect(lfoGain).connect(am.gain);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 200;
    lowpass.Q.value = 0.7;
    const rumble = noise();
    rumble.connect(lowpass).connect(am);

    // An airy upper layer that only fades in at strong purrs.
    const breath = ctx.createGain();
    breath.gain.value = 0;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 1;
    const air = noise();
    air.connect(band).connect(breath).connect(am);

    rumble.start();
    air.start();
    lfo.start();
    this.purr = { out, am, lowpass, lfo, lfoGain, breath };
  }

  /** Soft, warm room tone on the ambient bus so the café feels cosy rather than silent. */
  private buildAmbience(ctx: AudioContext): void {
    const bus = this.buses.ambient;
    if (!bus) return;
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.015 * (Math.random() * 2 - 1)) / 1.015;
      data[i] = last * 2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    src.connect(filter).connect(gain).connect(bus);
    src.start();
  }

  /** Gentle lo-fi pentatonic café chimes on the music bus (quiet, spaced out, never intrusive). */
  private startMusic(): void {
    if (this.musicTimer) return;
    // Warm C-major pentatonic / kissaten chord progression (Hz).
    const melody = [261.63, 329.63, 392.0, 493.88, 349.23, 440.0, 523.25, 392.0, 220.0, 329.63, 392.0, 440.0, 196.0, 293.66, 392.0, 329.63];
    const playNote = () => {
      const ctx = this.ctx;
      const bus = this.buses.music;
      if (!ctx || !bus || ctx.state !== 'running' || document.hidden || this.muted || this.volumes.music <= 0.001) return;
      const freq = melody[this.musicStep % melody.length];
      this.musicStep++;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.06, t + 0.08);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      osc.connect(filter).connect(env).connect(bus);
      osc.start(t);
      osc.stop(t + 1.9);
    };
    this.musicTimer = setInterval(playNote, 1800);
  }

  private resumeIfNeeded(): void {
    const ctx = this.ctx;
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => undefined);
  }

  private applyBus(bus: Bus): void {
    const g = this.buses[bus];
    if (!g || !this.ctx) return;
    g.gain.setTargetAtTime(busGain(this.volumes[bus], this.muted), this.ctx.currentTime, 0.03);
  }

  private canPlay(id: string, minGapMs: number): boolean {
    const now = performance.now();
    if (now - (this.lastPlayed.get(id) ?? -Infinity) < minGapMs) return false;
    this.lastPlayed.set(id, now);
    return true;
  }
}
