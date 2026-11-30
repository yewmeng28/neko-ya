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

export type Bus = 'music' | 'ambient' | 'cat';

export const BUS_DEFAULTS: Record<Bus, number> = { music: 0.6, ambient: 0.6, cat: 0.9 };

/** A bus's gain given its volume and the global mute. */
export function busGain(volume: number, muted: boolean): number {
  return muted ? 0 : clamp01(volume);
}
