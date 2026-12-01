/**
 * Signal processing for preparing recorded cat sounds (see scripts/prepare-audio.mjs). Pure: mono Float32 samples in,
 * mono Float32 samples out, no Web Audio and no Node APIs, so it is unit-tested and can be imported by the script.
 */

export interface Pcm {
  sampleRate: number;
  samples: Float32Array;
}

const dbToGain = (db: number): number => Math.pow(10, db / 20);

export function peak(s: Float32Array): number {
  let p = 0;
  for (let i = 0; i < s.length; i++) p = Math.max(p, Math.abs(s[i]));
  return p;
}

export function rms(s: Float32Array): number {
  if (!s.length) return 0;
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += s[i] * s[i];
  return Math.sqrt(sum / s.length);
}

/** Cut quiet lead-in and tail (below `thresholdDb` of the peak), keeping `padMs` either side so nothing is clipped. */
export function trimSilence(s: Float32Array, sampleRate: number, thresholdDb = -40, padMs = 15): Float32Array {
  const limit = peak(s) * dbToGain(thresholdDb);
  let start = 0;
  let end = s.length - 1;
  while (start < s.length && Math.abs(s[start]) < limit) start++;
  while (end > start && Math.abs(s[end]) < limit) end--;
  const pad = Math.round((padMs / 1000) * sampleRate);
  return s.slice(Math.max(0, start - pad), Math.min(s.length, end + 1 + pad));
}

/** Scale so the loudest sample sits at `targetDb` below full scale. */
export function normalizePeak(s: Float32Array, targetDb = -3): Float32Array {
  const p = peak(s);
  if (p === 0) return s.slice();
  const g = dbToGain(targetDb) / p;
  return s.map((v) => v * g);
}

/** A short fade in and out, so a clip starts and ends at silence and never clicks. */
export function fade(s: Float32Array, sampleRate: number, inMs = 5, outMs = 20): Float32Array {
  const out = s.slice();
  const nIn = Math.min(out.length, Math.round((inMs / 1000) * sampleRate));
  const nOut = Math.min(out.length, Math.round((outMs / 1000) * sampleRate));
  for (let i = 0; i < nIn; i++) out[i] *= i / nIn;
  for (let i = 0; i < nOut; i++) out[out.length - 1 - i] *= i / nOut;
  return out;
}

/**
 * Turn a recording into a seamless loop: the last `crossfadeMs` is faded into the first `crossfadeMs` with an equal-power
 * crossfade, and the result is the recording minus that overlap. When played in a loop, the end flows straight into the
 * start. (A purr is a steady, repeating sound, which is what makes this work.)
 */
export function makeLoop(s: Float32Array, sampleRate: number, crossfadeMs = 400): Float32Array {
  const x = Math.min(Math.round((crossfadeMs / 1000) * sampleRate), Math.floor(s.length / 3));
  if (x < 2) return s.slice();
  const n = s.length - x;
  const loop = s.slice(0, n);
  for (let i = 0; i < x; i++) {
    const t = i / (x - 1); // 0 -> 1 across the overlap
    const fadeIn = Math.sin((t * Math.PI) / 2); // the start of the recording fades in...
    const fadeOut = Math.cos((t * Math.PI) / 2); // ...while the tail that follows its end fades out
    loop[i] = s[i] * fadeIn + s[n + i] * fadeOut;
  }
  return loop;
}

/**
 * How jarring the join is when a loop wraps: the jump from the last sample to the first, compared with the typical
 * sample-to-sample step inside the loop. About 1 or less is seamless; a click is many times that.
 */
export function loopSeamScore(loop: Float32Array): number {
  if (loop.length < 4) return 0;
  let step = 0;
  for (let i = 1; i < loop.length; i++) step += Math.abs(loop[i] - loop[i - 1]);
  step /= loop.length - 1;
  const jump = Math.abs(loop[0] - loop[loop.length - 1]);
  return step === 0 ? 0 : jump / step;
}

/**
 * The dominant pulsing rate of a sound, in Hz, from its loudness envelope. A cat's purr pulses at about 20 to 30 times a
 * second; this lets the preparation script check that a recording really is a purr. Null if there is no clear pulse.
 */
export function pulseRateHz(s: Float32Array, sampleRate: number, minHz = 10, maxHz = 45): number | null {
  // Loudness envelope: the loudness over a 12 ms window (long enough to iron out the rumble's own ripple), every 3 ms.
  const win = Math.max(2, Math.round(sampleRate * 0.012));
  const hop = Math.max(1, Math.round(sampleRate * 0.003));
  const envRate = sampleRate / hop;
  const env: number[] = [];
  for (let i = 0; i + win <= s.length; i += hop) {
    let sum = 0;
    for (let j = 0; j < win; j++) sum += s[i + j] * s[i + j];
    env.push(Math.sqrt(sum / win));
  }
  const n = env.length;
  if (n < 8) return null;
  const mean = env.reduce((a, b) => a + b, 0) / n;
  const centred = env.map((v) => v - mean);
  const energy = centred.reduce((a, b) => a + b * b, 0);
  // A steady sound barely varies in loudness at all: there is no pulse to find.
  if (mean === 0 || Math.sqrt(energy / n) / mean < 0.05) return null;

  const lagMin = Math.max(2, Math.floor(envRate / maxHz));
  const lagMax = Math.min(Math.ceil(envRate / minHz), Math.floor(n / 2));
  const corr = new Map<number, number>();
  const at = (lag: number): number => {
    if (!corr.has(lag)) {
      let c = 0;
      for (let i = 0; i + lag < n; i++) c += centred[i] * centred[i + lag];
      corr.set(lag, c / energy / ((n - lag) / n)); // normalised, and corrected for the shorter overlap at long lags
    }
    return corr.get(lag)!;
  };
  let best = 0;
  for (let lag = lagMin - 1; lag <= lagMax + 1; lag++) best = Math.max(best, at(lag));
  if (best < 0.2) return null;
  // The FIRST strong peak is the pulse; later ones are just multiples of its period.
  for (let lag = lagMin; lag <= lagMax; lag++) {
    const c = at(lag);
    if (c >= 0.8 * best && c >= at(lag - 1) && c >= at(lag + 1)) {
      // refine between samples with a parabola through the peak and its neighbours
      const l = at(lag - 1);
      const r = at(lag + 1);
      const denom = l - 2 * c + r;
      const shift = denom === 0 ? 0 : (0.5 * (l - r)) / denom;
      return envRate / (lag + shift);
    }
  }
  return null;
}

/** 16-bit mono WAV file bytes. WAV decodes everywhere, including iPhone Safari, and loops without any encoder padding. */
export function encodeWav16(s: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = s.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const text = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  v.setUint32(16, 16, true); // PCM chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // byte rate
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  v.setUint32(40, dataBytes, true);
  for (let i = 0; i < s.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s[i])) * 32767), true);
  return new Uint8Array(buf);
}

/** Read back a 16-bit mono WAV written by encodeWav16 (null if it is anything else). */
export function decodeWav16(bytes: Uint8Array): Pcm | null {
  if (bytes.length < 44) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data') return null;
  if (v.getUint16(20, true) !== 1 || v.getUint16(22, true) !== 1 || v.getUint16(34, true) !== 16) return null;
  const n = Math.floor(v.getUint32(40, true) / 2);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = v.getInt16(44 + i * 2, true) / 32767;
  return { sampleRate: v.getUint32(24, true), samples };
}
