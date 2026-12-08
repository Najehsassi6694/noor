// Bande sonore originale (synthèse) : bruit de ville -> nappe douce -> silence pendant la récitation -> final.
// Aucune musique n'est superposée à la récitation du Coran.
const fs = require("fs");
const SR = 48000, DUR = 60, N = SR * DUR;
const L = new Float32Array(N), R = new Float32Array(N);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const midi = m => 440 * Math.pow(2, (m - 69) / 12);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) };

// 1. Ville bruyante (0–7.2 s) : bruit brun + bips de notifications qui ralentissent
let br = 0, lp = 0;
for (let i = 0; i < SR * 7.6; i++) {
  const t = i / SR; br = (br + (rnd() * 2 - 1) * 0.02) * 0.995; lp += 0.08 * (rnd() * 2 - 1 - lp);
  const env = smooth(0, 0.8, t) * (1 - smooth(5.2, 7.4, t));
  const v = (br * 2.2 + lp * 0.18) * env * 0.5;
  L[i] += v; R[i] += v * 0.92;
}
for (let k = 0, t = 0.25; t < 6.2; k++) {
  const f = [1320, 1760, 1568, 2093, 1175][k % 5], pan = rnd(), amp = 0.06 * (1 - smooth(4.5, 6.5, t));
  const s0 = Math.floor(t * SR);
  for (let j = 0; j < SR * 0.18; j++) { const e = Math.exp(-j / (SR * 0.035)), v = Math.sin(2 * Math.PI * f * j / SR) * e * amp; L[s0 + j] += v * (1 - pan); R[s0 + j] += v * pan }
  t += 0.18 + t * t * 0.03 + rnd() * 0.15;
}

// 2. Nappe (7–42.3 s et 52–60 s) : accords tenus, sinusoïdes légèrement désaccordées
const CH = [[50, 57, 62, 65, 69], [46, 53, 62, 65, 69], [41, 53, 60, 65, 69], [48, 55, 62, 64, 67], [50, 57, 62, 65, 69], [43, 55, 62, 67, 70], [46, 53, 58, 65, 69], [45, 52, 61, 64, 69], [50, 57, 62, 66, 69]];
function pad(t0, t1, fadeIn, fadeOut, gain, chords, chordLen) {
  for (let i = Math.floor(t0 * SR); i < Math.min(N, t1 * SR); i++) {
    const t = i / SR, rel = t - t0;
    const ci = Math.min(chords.length - 1, Math.floor(rel / chordLen)), cx = (rel % chordLen) / chordLen;
    const prev = chords[Math.max(0, ci - 1)], cur = chords[ci], xf = ci === 0 ? 1 : smooth(0, 0.35, cx);
    let l = 0, r = 0;
    for (const [set, w] of [[prev, 1 - xf], [cur, xf]]) {
      if (w <= 0) continue;
      set.forEach((m, n) => {
        const f = midi(m), a = (n === 0 ? 0.5 : 0.3) * w;
        const tr = 1 + 0.15 * Math.sin(2 * Math.PI * (0.13 + n * 0.05) * t);
        l += a * tr * (Math.sin(2 * Math.PI * f * 0.998 * t) + 0.18 * Math.sin(4 * Math.PI * f * t));
        r += a * tr * (Math.sin(2 * Math.PI * f * 1.002 * t + n) + 0.18 * Math.sin(4 * Math.PI * f * t + 1));
      });
    }
    const env = smooth(t0, t0 + fadeIn, t) * (1 - smooth(t1 - fadeOut, t1, t)) * gain;
    L[i] += l * env * 0.06; R[i] += r * env * 0.06;
  }
}
pad(6.4, 42.3, 3.5, 1.6, 1, CH, 4.4);
pad(51.9, 60, 1.6, 3.2, 0.9, [[50, 57, 62, 66, 69, 74], [43, 55, 62, 66, 71], [50, 57, 62, 66, 69, 74]], 2.8);

// Notes cristallines espacées (type piano très doux)
const bells = [[8.5, 74], [11.2, 77], [14.6, 81], [17.0, 76], [19.4, 74], [22.8, 72], [25.5, 77], [28.4, 79], [31.0, 81], [33.7, 77], [36.5, 74], [39.0, 81], [53.0, 78], [55.6, 81], [57.0, 86]];
for (const [t0, m] of bells) {
  const f = midi(m), s0 = Math.floor(t0 * SR), pan = 0.3 + rnd() * 0.4;
  for (let j = 0; j < SR * 3.5 && s0 + j < N; j++) {
    const x = j / SR, e = Math.exp(-x * 1.4) * Math.min(1, x * 200);
    const v = (Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(4 * Math.PI * f * x) * Math.exp(-x * 3)) * e * 0.05;
    L[s0 + j] += v * (1 - pan); R[s0 + j] += v * pan;
  }
}
// Montée émotionnelle (30–42 s) : souffle filtré qui s'ouvre, coupé avant la récitation
let w = 0;
for (let i = Math.floor(30 * SR); i < 42.3 * SR; i++) {
  const t = i / SR, k = 0.002 + 0.03 * smooth(30, 41.5, t); w += k * (rnd() * 2 - 1 - w);
  const v = w * 0.35 * smooth(30, 41, t) * (1 - smooth(41.6, 42.3, t)); L[i] += v; R[i] += v;
}

// Réverbération simple (retards multiples)
for (const [d, g] of [[0.083, 0.28], [0.131, 0.22], [0.197, 0.17], [0.271, 0.12], [0.389, 0.08]]) {
  const D = Math.floor(d * SR);
  for (let i = N - 1; i >= D; i--) { L[i] += R[i - D] * g; R[i] += L[i - D] * g * 0.95 }
}
// Silence absolu pendant la récitation (42.3–51.9 s)
for (let i = Math.floor(42.3 * SR); i < Math.floor(51.9 * SR); i++) { L[i] = 0; R[i] = 0 }
for (let i = Math.floor(42.0 * SR); i < 42.3 * SR; i++) { const g = 1 - (i / SR - 42.0) / 0.3; L[i] *= g; R[i] *= g }

let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const norm = 0.7 / peak, buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.tanh(L[i] * norm) * 32000), 44 + i * 4); buf.writeInt16LE(Math.round(Math.tanh(R[i] * norm) * 32000), 46 + i * 4) }
fs.writeFileSync(__dirname + "/audio/music.wav", buf); console.log("music.wav ok, peak", peak.toFixed(2));
