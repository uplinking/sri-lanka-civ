// Synthesises the sound under the trailer's silent opening: surf and gull cries for the dusk-sky headline card.
// Everything is generated here (no recordings, no npm packages), so it is original and can be regenerated.
//
//   node scripts/trailer-sfx.mjs → trailer/gulls.wav (stereo, 48 kHz, from video time 0)
//
// trailer-render.mjs mixes it under the music when the file exists.

import { mkdirSync, writeFileSync } from 'node:fs';
import { CUTS, MUSIC } from '../public/js/trailer-timeline.js';

const SR = 48000;
const SKY = CUTS.find((c) => c[2] === 'dc-head');      // [start, end]: the sound lives on this card
const END = MUSIC.start + 0.6;                          // tails off under the music's drop
const N = Math.round(END * SR);
const L = new Float32Array(N), R = new Float32Array(N);

let seed = 12345;
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296) * 2 - 1;
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };

// ---- surf: two layers of filtered noise that swell like waves breaking ----
{
  let lo1 = 0, lo2 = 0, hi = 0, lo1r = 0, lo2r = 0, hir = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    if (t < SKY[0]) continue;
    const env = smooth((t - SKY[0]) / 0.08) * (1 - smooth((t - MUSIC.start) / 0.6));
    const swell = 0.55 + 0.45 * Math.sin((t - SKY[0]) * 2.1 - 1.2) ** 2;
    const nl = rnd(), nr = rnd();
    lo1 += 0.02 * (nl - lo1); lo2 += 0.02 * (lo1 - lo2); hi += 0.25 * (nl - hi);
    lo1r += 0.02 * (nr - lo1r); lo2r += 0.02 * (lo1r - lo2r); hir += 0.25 * (nr - hir);
    L[i] += env * swell * (lo2 * 2.6 + (nl - hi) * 0.035);
    R[i] += env * swell * (lo2r * 2.6 + (nr - hir) * 0.035);
  }
}

// ---- a gull cry: a raspy, nasal tone that leaps up then falls away ("kee-yow") ----
function cry(t0, dur, f0, gain, pan, { dark = 0, shape = 'kyow' } = {}) {
  const i0 = Math.round(t0 * SR), n = Math.round(dur * SR);
  let ph = 0, lp = 0;
  const harm = Array.from({ length: 10 }, (_, k) => k + 1);
  for (let j = 0; j < n && i0 + j < N; j++) {
    const u = j / n, t = j / SR;
    const contour = shape === 'kyow'
      ? (u < 0.22 ? 1 + 0.55 * smooth(u / 0.22) : 1.55 - 0.75 * smooth((u - 0.22) / 0.78))
      : 1.25 - 0.3 * u;                                              // the short "ha" of a laughing call
    const f = f0 * contour * (1 + 0.012 * Math.sin(t * 2 * Math.PI * 9));
    ph += (2 * Math.PI * f) / SR;
    let v = 0;
    for (const k of harm) {
      const fk = f * k;
      if (fk > 9000) break;
      const formant = 1 + 2.2 * Math.exp(-(((fk - 2400) / 800) ** 2)) + 0.8 * Math.exp(-(((fk - 4200) / 900) ** 2));
      v += (Math.sin(ph * k) / k) * formant;
    }
    v *= 1 + 0.35 * Math.sin(t * 2 * Math.PI * 64);                  // rasp
    v += rnd() * 0.12;                                               // breath
    const env = smooth(u / 0.06) * (1 - smooth((u - 0.78) / 0.22));
    lp += (0.12 + 0.88 * (1 - dark)) * (v - lp);                      // distance: duller and quieter
    const s = lp * env * gain;
    L[i0 + j] += s * Math.cos((pan + 1) * Math.PI / 4);
    R[i0 + j] += s * Math.sin((pan + 1) * Math.PI / 4);
  }
}

const a = SKY[0];
// a close gull, crossing left to right with the big bird in the picture
cry(a + 0.12, 0.42, 860, 0.11, -0.5);
cry(a + 0.62, 0.38, 900, 0.1, -0.2);
// a laughing call further off to the right
for (let k = 0; k < 5; k++) cry(a + 1.15 + k * 0.14, 0.12, 1050 - k * 25, 0.05, 0.55, { dark: 0.4, shape: 'ha' });
// distant ones
cry(a + 0.4, 0.4, 1000, 0.035, 0.7, { dark: 0.7 });
cry(a + 1.0, 0.45, 760, 0.04, -0.75, { dark: 0.6 });
cry(a + 1.95, 0.4, 820, 0.07, 0.1, { dark: 0.2 });
cry(a + 2.3, 0.36, 950, 0.03, 0.8, { dark: 0.75 });

// ---- write a 16-bit stereo WAV ----
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const norm = peak > 0.89 ? 0.89 / peak : 1;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * norm)) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * norm)) * 32767), 46 + i * 4);
}
const out = new URL('../trailer/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
writeFileSync(out + 'gulls.wav', buf);
console.log(`  wrote trailer/gulls.wav (${(N / SR).toFixed(2)} s, peak ${peak.toFixed(2)})`);
