/** Pure audio maths (no Web Audio), so the sound design can be tested and tuned in one place. */

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export interface PurrParams {
  /** Overall purr loudness, 0..1. */
  gain: number;
  /** Low-pass cutoff of the rumble (Hz): brighter when he purrs harder. */
  cutoffHz: number;
  /** Speed of the pulsing (Hz). Real purrs pulse at about 25 Hz. */
  lfoHz: number;
  /** How deep the pulsing is, 0..1. */
  lfoDepth: number;
  /** Loudness of the airy upper layer that only appears at strong purrs. */
  breathGain: number;
}

/** Below this petting intensity there is no purr at all. */
export const PURR_THRESHOLD = 0.02;

/**
 * Map petting intensity (0..1) to purr synth settings. Quiet and soft at first, then louder,
 * brighter and more pulsing. The curve is gentle at the bottom so the first touch is a whisper.
 */
export function purrParams(intensity: number): PurrParams {
  const i = clamp01(intensity);
  if (i < PURR_THRESHOLD) return { gain: 0, cutoffHz: 140, lfoHz: 22, lfoDepth: 0.5, breathGain: 0 };
  return {
    gain: 0.04 + 0.46 * Math.pow(i, 1.3),
    cutoffHz: 140 + 260 * i,
    lfoHz: 22 + 5 * i,
    lfoDepth: 0.5 + 0.3 * i,
    breathGain: 0.18 * i * i,
  };
}

export interface SamplePurrParams {
  /** Loudness, 0..1. */
  gain: number;
  /** Low-pass cutoff (Hz): a gentle purr is mellow, a happy one brighter and fuller. */
  cutoffHz: number;
  /** Playback speed: a happier purr is a touch faster, a drowsy one a touch slower (and deeper). */
  rate: number;
}

/**
 * How a RECORDED purr follows petting intensity (0..1). The recording supplies the real throat sound; we only shape it:
 * louder, brighter and a little faster as he enjoys it more. Silent below the threshold.
 */
export function purrSampleParams(intensity: number): SamplePurrParams {
  const i = clamp01(intensity);
  if (i < PURR_THRESHOLD) return { gain: 0, cutoffHz: 900, rate: 0.95 };
  return { gain: 0.1 + 0.9 * Math.pow(i, 1.15), cutoffHz: 1100 + 5400 * i, rate: 0.95 + 0.1 * i };
}

/**
 * Which of `count` recordings to play next: random, but never the same one twice in a row (a repeated meow sounds like a
 * machine). `last` is the previous pick, or -1 for none. `r` is a uniform random number in [0, 1).
 */
export function pickVariant(count: number, last: number, r: number): number {
  if (count <= 1) return 0;
  if (last < 0 || last >= count) return Math.min(count - 1, Math.floor(r * count)); // nothing to avoid: any of them
  const pick = Math.min(count - 2, Math.floor(r * (count - 1))); // one fewer than all, to skip `last`
  return pick >= last ? pick + 1 : pick;
}

export type Bus = 'music' | 'ambient' | 'cat';

export const BUS_DEFAULTS: Record<Bus, number> = { music: 0.6, ambient: 0.6, cat: 0.9 };

/** A bus's gain given its volume and the global mute. */
export function busGain(volume: number, muted: boolean): number {
  return muted ? 0 : clamp01(volume);
}
