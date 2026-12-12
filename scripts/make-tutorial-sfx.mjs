// Makes the tutorial's sound effects (Kevin, 2026-12-12: "add sound effects to the tutorial in every possible scenario you can think of that would work well").
// Each one is synthesized here from sine waves and seeded noise, as tick.wav was, so it has no outside source or licence. Plain Node, no packages.
// Every file is scaled to the same average level as the site's other sounds at a gain of 1 (-39.6 dBFS over the whole file: shared/sound-settings.mjs), and the script prints each
// file's peak, which goes in SOUND_PEAK_DB. The noise comes from a fixed seed, so running it again writes the same bytes.
//   node scripts/make-tutorial-sfx.mjs        writes frontend/public/sfx/tut-*.wav
import { writeFileSync } from 'node:fs';

const RATE = 44100;
const TARGET_DB = -39.6;

let seed = 12345;
const noise = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return (seed / 2147483648) * 2 - 1; }; // (a fixed sequence)
const env = (t, attack, decay) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay)); // a quick rise, then an exponential fall
const samples = (seconds, fn) => Array.from({ length: Math.round(seconds * RATE) }, (_, i) => fn(i / RATE));
// a tone whose pitch glides from f0 to f1 (the phase is summed, so the glide is smooth)
function glide(seconds, f0, f1, shape) {
  let phase = 0;
  return samples(seconds, (t) => { const f = f0 + (f1 - f0) * (t / seconds); phase += (2 * Math.PI * f) / RATE; return Math.sin(phase) * shape(t); });
}
const note = (freq, seconds, decay, partials = [[1, 1]]) => samples(seconds, (t) => partials.reduce((sum, [mult, gain]) => sum + gain * Math.sin(2 * Math.PI * freq * mult * t), 0) * env(t, 0.004, decay));
const join = (...parts) => parts.flat();
const mix = (...parts) => { const out = new Array(Math.max(...parts.map((p) => p.length))).fill(0); for (const p of parts) p.forEach((v, i) => { out[i] += v; }); return out; };
const silence = (seconds) => new Array(Math.round(seconds * RATE)).fill(0);
// noise through a one-pole low-pass whose cutoff (0..1) can change over time
function filteredNoise(seconds, cutoff, shape) {
  let last = 0;
  return samples(seconds, (t) => { const a = cutoff(t); last += a * (noise() - last); return last * shape(t); });
}

const SOUNDS = {
  // a spell lifts out of the hand to float while it is aimed: a soft rising sweep
  'tut-lift': glide(0.2, 330, 740, (t) => env(t, 0.03, 0.09)),
  // a target is chosen and the spell is cast: two quick rising notes
  'tut-cast': join(note(659.3, 0.07, 0.03, [[1, 1], [2, 0.25]]), note(987.8, 0.16, 0.06, [[1, 1], [2, 0.25]])),
  // a spell resolves: a small bell (a few inharmonic partials, a long-ish ring)
  'tut-resolve': note(880, 0.5, 0.16, [[1, 1], [2.76, 0.35], [5.4, 0.12]]),
  // a spell is countered, or has no target left: a fizzle (noise falling away with a sinking tone)
  'tut-fizzle': mix(filteredNoise(0.32, (t) => 0.5 - t, (t) => 0.5 * env(t, 0.005, 0.09)), glide(0.32, 620, 180, (t) => 0.6 * env(t, 0.005, 0.12))),
  // damage: a low thump with a click on top
  'tut-hit': mix(glide(0.18, 150, 55, (t) => env(t, 0.002, 0.06)), filteredNoise(0.03, () => 0.6, (t) => 0.4 * env(t, 0.001, 0.008))),
  // a creature dies: a falling sweep that wobbles away
  'tut-die': glide(0.42, 420, 110, (t) => env(t, 0.01, 0.16) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 14 * t))),
  // life is gained: a bright rising arpeggio
  'tut-heal': join(note(1046.5, 0.06, 0.03), note(1318.5, 0.06, 0.03), note(1568, 0.2, 0.08)),
  // creatures attack: a swoosh (noise opening up and closing)
  'tut-attack': filteredNoise(0.28, (t) => 0.05 + 0.5 * Math.sin(Math.PI * (t / 0.28)), (t) => Math.sin(Math.PI * Math.min(1, t / 0.28))),
  // a creature blocks, or Equipment is attached: a short wooden knock
  'tut-block': mix(note(190, 0.1, 0.025), note(530, 0.1, 0.012)),
  // a land is played: a soft low thud
  'tut-land': mix(glide(0.14, 120, 70, (t) => env(t, 0.003, 0.045)), filteredNoise(0.05, () => 0.15, (t) => 0.3 * env(t, 0.002, 0.015))),
};

function wav(data) {
  const pcm = Buffer.alloc(data.length * 2);
  data.forEach((v, i) => pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}
const db = (value) => 20 * Math.log10(value);

for (const [name, raw] of Object.entries(SOUNDS)) {
  const data = join(raw, silence(0.02)); // (a little room at the end, so it never stops on a click)
  const rms = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
  const scale = 10 ** (TARGET_DB / 20) / rms;
  const out = data.map((v) => v * scale);
  const peak = Math.max(...out.map(Math.abs));
  writeFileSync(`frontend/public/sfx/${name}.wav`, wav(out));
  console.log(`${name}: ${(data.length / RATE).toFixed(2)} s, average ${TARGET_DB} dBFS, peak ${db(peak).toFixed(1)} dBFS`);
}
