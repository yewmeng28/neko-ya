import { describe, expect, it } from 'vitest';
import { decodeWav16, encodeWav16, fade, loopSeamScore, makeLoop, normalizePeak, peak, pulseRateHz, rms, trimSilence } from './sampleProcess';

const RATE = 22050;
/** A synthetic "purr": a low rumble whose loudness pulses at `pulseHz`, for `sec` seconds. */
function purr(sec: number, pulseHz = 25, f = 90, phase = 0): Float32Array {
  const s = new Float32Array(Math.round(sec * RATE));
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE + phase;
    s[i] = Math.sin(2 * Math.PI * f * t) * (0.55 + 0.45 * Math.sin(2 * Math.PI * pulseHz * t));
  }
  return s;
}

describe('levels and trimming', () => {
  it('measures peak and rms', () => {
    const s = Float32Array.from([0, 0.5, -0.8, 0.2]);
    expect(peak(s)).toBeCloseTo(0.8);
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
    expect(rms(new Float32Array(0))).toBe(0);
  });

  it('normalises the peak to the target level, and leaves silence alone', () => {
    const out = normalizePeak(Float32Array.from([0.1, -0.2, 0.05]), -6);
    expect(peak(out)).toBeCloseTo(Math.pow(10, -6 / 20), 5);
    expect(peak(normalizePeak(new Float32Array(10), -3))).toBe(0);
  });

  it('trims the quiet lead-in and tail but keeps a little padding', () => {
    const s = new Float32Array(RATE); // one second
    for (let i = RATE * 0.4; i < RATE * 0.6; i++) s[i] = 0.8 * Math.sin(i);
    const t = trimSilence(s, RATE, -40, 15);
    const pad = Math.round(0.015 * RATE);
    expect(t.length).toBeGreaterThan(RATE * 0.2);
    expect(t.length).toBeLessThanOrEqual(RATE * 0.2 + 2 * pad + 2);
    expect(peak(t)).toBeCloseTo(peak(s));
  });

  it('fades the ends to silence so a clip cannot click', () => {
    const f = fade(new Float32Array(2000).fill(1), RATE, 5, 20);
    expect(f[0]).toBe(0);
    expect(f[f.length - 1]).toBe(0);
    expect(f[1000]).toBe(1);
  });
});

describe('seamless loops', () => {
  it('a plain cut of a steady sound clicks where it wraps, a crossfaded loop does not', () => {
    // 5.013 s at 25 Hz pulsing and 90 Hz: the end is nowhere near lining up with the start
    const raw = purr(5.013);
    const cut = raw.slice(0, raw.length);
    const loop = makeLoop(raw, RATE, 400);
    expect(loopSeamScore(cut)).toBeGreaterThan(loopSeamScore(loop));
    expect(loopSeamScore(loop)).toBeLessThan(3);
  });

  it('is shorter than the recording by exactly the crossfade, and the same loudness inside', () => {
    const raw = purr(4);
    const loop = makeLoop(raw, RATE, 400);
    expect(loop.length).toBe(raw.length - Math.round(0.4 * RATE));
    expect(rms(loop)).toBeGreaterThan(rms(raw) * 0.85);
    expect(rms(loop)).toBeLessThan(rms(raw) * 1.15);
  });

  it('keeps the loudness steady through the join (no dip at the crossfade)', () => {
    const loop = makeLoop(purr(6), RATE, 400);
    const block = Math.round(0.1 * RATE);
    const overall = rms(loop);
    const atStart = rms(loop.slice(Math.round(0.1 * RATE), Math.round(0.1 * RATE) + block));
    expect(atStart).toBeGreaterThan(overall * 0.6); // not a hole where the two halves meet
  });

  it('copes with a recording too short to crossfade', () => {
    expect(makeLoop(new Float32Array(3), RATE, 400).length).toBe(3);
  });
});

describe('recognising a purr', () => {
  it('finds the rate a purr pulses at', () => {
    for (const hz of [20, 25, 30]) {
      const found = pulseRateHz(purr(3, hz), RATE);
      expect(found).not.toBeNull();
      expect(found!).toBeGreaterThan(hz * 0.9);
      expect(found!).toBeLessThan(hz * 1.1);
    }
  });

  it('finds nothing in a steady tone or in silence', () => {
    const tone = new Float32Array(RATE * 2).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 200 * i) / RATE));
    expect(pulseRateHz(tone, RATE)).toBeNull();
    expect(pulseRateHz(new Float32Array(RATE), RATE)).toBeNull();
  });
});

describe('WAV encoding', () => {
  it('round-trips through the bytes of a file', () => {
    const s = Float32Array.from([0, 0.5, -0.5, 1, -1, 0.25]);
    const wav = encodeWav16(s, 32000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(wav.length).toBe(44 + s.length * 2);
    const back = decodeWav16(wav)!;
    expect(back.sampleRate).toBe(32000);
    expect(back.samples.length).toBe(s.length);
    back.samples.forEach((v, i) => expect(v).toBeCloseTo(s[i], 3));
  });

  it('refuses anything that is not a 16-bit mono WAV', () => {
    expect(decodeWav16(new Uint8Array(10))).toBeNull();
    expect(decodeWav16(new Uint8Array(100))).toBeNull();
  });

  it('clips rather than wraps a sample that is too loud', () => {
    const back = decodeWav16(encodeWav16(Float32Array.from([2, -2]), 8000))!;
    expect(back.samples[0]).toBeCloseTo(1, 3);
    expect(back.samples[1]).toBeCloseTo(-1, 3);
  });
});
