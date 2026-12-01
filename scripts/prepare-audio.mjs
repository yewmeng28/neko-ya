// Prepares recorded cat sounds for the game.
//
//   npm run audio:prepare                          reads assets-src/audio/*, writes public/audio/*.wav and manifest.json
//   node scripts/prepare-audio.mjs --src DIR --out DIR
//
// Source files are named by what they are: purr.*  (one clean, steady purr of 5 seconds or more),
// meow-1.*, meow-2.*, ... (short single meows), chirp-1.* (optional trills). Any format ffmpeg can read works
// (ogg, mp3, flac, wav...); WAV (16-bit mono) is also read directly, so the script can be tried without ffmpeg.
//
// What it does: converts to mono, trims silence, normalises loudness, fades the ends of the one-shots, and bakes a
// seamless loop into the purr. Output is small 16-bit WAV (decodes everywhere, including iPhone Safari, and loops with no
// encoder padding). The signal processing lives in src/game/audio/sampleProcess.ts, where it is unit-tested.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { decodeWav16, encodeWav16, fade, loopSeamScore, makeLoop, normalizePeak, peak, pulseRateHz, rms, trimSilence } from '../src/game/audio/sampleProcess.ts';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const SRC = arg('src', 'assets-src/audio');
const OUT = arg('out', 'public/audio');
const PURR_RATE = 22050; // a purr is all low rumble: this keeps the file small
const SHOT_RATE = 32000; // meows have harmonics up to ~8 kHz

/** Mono float samples from any audio file, at `rate`. */
function decode(file, rate) {
  if (extname(file).toLowerCase() === '.wav') {
    const wav = decodeWav16(new Uint8Array(readFileSync(file)));
    if (wav && wav.sampleRate === rate) return wav.samples;
  }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1'], { maxBuffer: 1 << 30 });
  if (r.error || r.status !== 0) {
    const why = r.error ? 'ffmpeg is not installed (try: brew install ffmpeg)' : r.stderr.toString().trim();
    throw new Error(`could not read ${file}: ${why}`);
  }
  const b = r.stdout;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

const files = existsSync(SRC) ? readdirSync(SRC).filter((f) => /\.(wav|ogg|oga|mp3|flac|m4a|aac|opus)$/i.test(f)) : [];
const byKind = (kind) => files.filter((f) => basename(f).toLowerCase().startsWith(kind)).sort();
const purrs = byKind('purr');
const meows = byKind('meow');
const chirps = byKind('chirp');

if (!purrs.length && !meows.length && !chirps.length) {
  console.log(`No recordings found in ${SRC}.\nPut purr.ogg, meow-1.ogg, meow-2.ogg ... there (see docs/AUDIO.md), then run this again.`);
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
const manifest = { version: 1, purr: null, meows: [], chirps: [] };
const report = [];
const write = (name, samples, rate) => writeFileSync(join(OUT, name), encodeWav16(samples, rate));
const note = (name, s, rate, extra = '') => report.push(`${name.padEnd(14)} ${(s.length / rate).toFixed(2).padStart(6)} s  peak ${peak(s).toFixed(2)}  rms ${rms(s).toFixed(3)} ${extra}`);
const warnings = [];

for (const f of purrs.slice(0, 1)) {
  let s = decode(join(SRC, f), PURR_RATE);
  s = trimSilence(s, PURR_RATE, -35, 30);
  if (s.length / PURR_RATE > 12) s = s.slice(0, 12 * PURR_RATE); // 12 s is plenty to loop
  if (s.length / PURR_RATE < 2) warnings.push(`${f}: only ${(s.length / PURR_RATE).toFixed(1)} s of sound; a purr loop of 5 s or more sounds much less repetitive`);
  const hz = pulseRateHz(s, PURR_RATE);
  if (hz === null) warnings.push(`${f}: no clear purr pulse found. Is it a clean purr, without meows or noise?`);
  else if (hz < 12 || hz > 40) warnings.push(`${f}: pulses at ${hz.toFixed(1)} Hz, but a cat's purr is about 20-30 Hz`);
  const loop = normalizePeak(makeLoop(s, PURR_RATE, 400), -4);
  write('purr.wav', loop, PURR_RATE);
  manifest.purr = 'purr.wav';
  note('purr.wav', loop, PURR_RATE, `pulse ${hz ? hz.toFixed(1) + ' Hz' : 'none'}  loop-seam ${loopSeamScore(loop).toFixed(2)} (about 1 or less is seamless)`);
}

const shots = (list, kind, key) =>
  list.forEach((f, i) => {
    let s = decode(join(SRC, f), SHOT_RATE);
    s = trimSilence(s, SHOT_RATE, -40, 15);
    if (s.length / SHOT_RATE > 2.5) {
      warnings.push(`${f}: ${(s.length / SHOT_RATE).toFixed(1)} s is long for one ${kind}; cutting it to 2.5 s`);
      s = s.slice(0, Math.round(2.5 * SHOT_RATE));
    }
    s = normalizePeak(fade(s, SHOT_RATE, 5, 40), -2);
    const name = `${kind}-${i + 1}.wav`;
    write(name, s, SHOT_RATE);
    manifest[key].push(name);
    note(name, s, SHOT_RATE);
  });
shots(meows, 'meow', 'meows');
shots(chirps, 'chirp', 'chirps');

writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(report.join('\n'));
if (warnings.length) console.log('\nWarnings:\n - ' + warnings.join('\n - '));
console.log(`\nWrote ${manifest.purr ? 1 : 0} purr, ${manifest.meows.length} meow(s), ${manifest.chirps.length} chirp(s) to ${OUT}`);
