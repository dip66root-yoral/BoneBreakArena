/*
 * music.mjs: composes and plays the background music, note by note, and saves it to public/music/.
 *   node tools/music.mjs        (needs ffmpeg, only to change the music; the game just plays the finished files)
 *
 * Two tracks of the same length run side by side, so the game can mix them: `temple` is the drone, wind, plucked
 * strings and flute, `drums` is the war drum. As in sounds.js there are only soft sines and filtered noise.
 *
 * Everything repeats exactly once per loop, noise included, so the end runs into the beginning without a seam.
 * Each file has a little of the end in front and a little of the beginning behind (PAD), because .mp3 adds silence.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RATE = 44100, BPM = 72, BARS = 16, PAD = 0.3; // audio-manager.js has the same length and PAD in MUSIC
const BEAT = 60 / BPM, N = Math.round(BARS * 4 * BEAT * RATE), TAU = Math.PI * 2;
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/music");
let seed = 11; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const noise = Float32Array.from({ length: N }, () => rnd() * 2 - 1);
const hz = n => 146.83 * 2 ** (n / 12); // n: piano keys above the D below middle C
const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const track = () => [new Float32Array(N), new Float32Array(N)];
// Adds a sound at a beat. What runs past the end of the loop comes in again at its beginning.
function put([l, r], beat, seconds, volume, pan, sample) {
  const at = Math.round(beat * BEAT * RATE), n = Math.round(seconds * RATE), a = Math.cos((pan + 1) * Math.PI / 4) * volume, b = Math.sin((pan + 1) * Math.PI / 4) * volume;
  for (let i = 0; i < n; i++) { const k = (at + i) % N, v = sample(i / RATE, i / n, k); l[k] += v * a; r[k] += v * b; }
}
const band = q => { let a = 0, b = 0; return (x, f) => { const g = Math.tan(Math.PI * f / RATE), k = 1 / q, d = 1 / (1 + g * (g + k)), h = (x - (g + k) * a - b) * d, m = g * h + a, l = g * m + b; a = g * h + m; b = g * m + l; return m * k; }; };

// ----- Instruments -----
// Low voices holding a note: slow to come and go, each one two singers a hair apart
function voice(t, beat, beats, note, volume, pan) {
  const f = hz(note), s = beats * BEAT + 2.4;
  put(t, beat, s, volume, pan, (x, u) => { const w = TAU * f * x, on = smooth(x / 2.2) * smooth((s - x) / 2.4); return on * (Math.sin(w) + Math.sin(w * 1.0035 + 1) * 0.8 + (Math.sin(w * 2) + Math.sin(w * 2.005)) * 0.3 * (0.7 + 0.3 * Math.sin(x * 1.1 + note)) + Math.sin(w * 3) * 0.07); });
}
// A plucked string: the higher parts of the note die first
function string(t, beat, note, volume, pan = 0) {
  const f = hz(note), touch = band(1), s = 3.2;
  put(t, beat, s, volume, pan, (x, u, k) => {
    let v = 0; for (let n = 1; n < 6; n++) v += Math.sin(TAU * f * n * (1 + n * n * 0.00018) * x) * Math.exp(-x * (1.5 + n * 1.5)) / n ** 1.5;
    return (v * smooth(x / 0.005) + touch(noise[k], 900) * Math.exp(-x * 70) * 0.5) * (1 - u);
  });
}
// A bamboo flute, more breath than note, that starts a little low and only trembles once it has settled
function flute(t, beat, beats, note, volume, pan = 0) {
  const s = beats * BEAT + 0.5, breath = band(5); let p = 0;
  put(t, beat, s, volume, pan, (x, u, k) => {
    const f = hz(note - 0.7 * Math.exp(-x * 7) + 0.16 * Math.sin(TAU * 4.6 * x) * smooth((x - 0.7) / 1.2)); p += f / RATE;
    const on = smooth(x / 0.22) * smooth((s - x) / 0.6);
    return on * (Math.sin(TAU * p) + Math.sin(TAU * p * 2) * 0.12 + breath(noise[k], f * 1.01) * 0.9 + breath(noise[k], f) * 0.4 * Math.exp(-x * 5));
  });
}
function drum(t, beat, volume, pitch = 62, pan = 0) {
  const skin = band(0.7), hold = pitch > 90 ? 0.5 : 1.1; let p = 0;
  put(t, beat, hold, volume, pan, (x, u, k) => { p += pitch * (1 + 0.9 * Math.exp(-x * 26)) / RATE; return ((Math.sin(TAU * p) + Math.sin(TAU * p * 2) * 0.45 + Math.sin(TAU * p * 3.1) * 0.2) * Math.exp(-x * 5) + skin(noise[k], 480) * Math.exp(-x * 38) * 1.5) * smooth(x / 0.004) * (1 - u); });
}

// ----- The piece. Notes: 0 D, 1 E flat, 5 G, 7 A, 8 B flat, 12 the next D -----
const temple = track(), drums = track();
[[-12, 0, 7], [-12, 0, 8], [-7, 0, 8], [-12, 1, 8], [-12, 0, 7], [-7, 0, 5], [-11, 1, 5], [-12, 0, 7]].forEach((chord, i) => chord.forEach((n, k) => voice(temple, i * 8 - 0.6, 8, n, [0.09, 0.08, 0.075][k], [0, -0.5, 0.5][k])));
{ // wind across the courtyard, swelling twice in every loop
  const gust = band(1.1), side = band(1.4);
  for (let i = -RATE * 2; i < N; i++) { const k = (i + N) % N, u = k / N, a = gust(noise[k], 420 + 200 * Math.sin(TAU * u * 3)), b = side(noise[(k * 1 + 90000) % N], 560 + 220 * Math.sin(TAU * u * 2 + 2)); if (i < 0) continue; const v = 0.05 + 0.05 * Math.sin(TAU * u * 2 - 1) ** 2; temple[0][k] += (a + b * 0.4) * v; temple[1][k] += (b + a * 0.4) * v; }
}
const tune = [ // beat, note
  [0, 12], [1.5, 19], [2, 20], [3, 19], [4, 17], [6, 12], [8, 20], [9.5, 19], [10, 17], [11, 13], [12, 12], [16, 17], [17.5, 20], [18, 24], [19.5, 20], [20, 19], [22, 17], [24, 13], [25.5, 17], [26, 13], [27, 12], [28, 7],
  [32, 12], [33.5, 19], [36, 24], [40, 17], [41.5, 20], [44, 19], [48, 13], [49.5, 17], [52, 20], [53.5, 19], [54, 17], [55, 13], [56, 12], [58, 7], [60, 0],
];
for (const [i, [b, n]] of tune.entries()) { string(temple, b + rnd() * 0.03, n, 0.6 * (b % 4 === 0 ? 1 : 0.72), i % 2 ? 0.35 : -0.25); if (b % 8 === 0) string(temple, b, n - 12, 0.4, 0); }
for (const [b, l, n] of [[33, 5, 19], [38, 2, 20], [40.5, 5, 17], [46, 2, 19], [48.5, 5, 13], [54, 1.5, 17], [56.5, 5, 12]]) flute(temple, b, l, n, 0.2, 0.15);
for (let bar = 0; bar < BARS; bar++) {
  const b = bar * 4; drum(drums, b, 0.9, 62); drum(drums, b + 1.5, 0.4, 78, -0.25); drum(drums, b + 2, 0.55, 68, 0.2);
  if (bar % 2) drum(drums, b + 3.5, 0.4, 104, 0.35);
  if (bar % 4 === 3) for (const [d, v] of [[2.75, 0.25], [3, 0.35], [3.25, 0.45], [3.75, 0.5]]) drum(drums, b + d, v, 104, d % 1 ? -0.35 : 0.35);
}

// ----- The stone courtyard around it: echoes that feed each other and get duller. Run twice, so the loop's end is heard in its beginning. -----
function courtyard([l, r], wet, seconds) {
  const lines = [1423, 1777, 2039, 2473, 2777, 3209, 3671, 4127].map(n => ({ b: new Float32Array(n), i: 0, low: 0, g: 10 ** (-3 * n / RATE / seconds) })), o = track();
  for (let i = 0; i < N * 2; i++) {
    const k = i % N, y = lines.map(q => q.b[q.i]), sum = y.reduce((a, v) => a + v, 0) / 4;
    lines.forEach((q, n) => { q.low += ((y[n] - sum) * q.g - q.low) * 0.42; q.b[q.i] = q.low + (n % 2 ? r : l)[k] * 0.35; q.i = (q.i + 1) % q.b.length; });
    if (i >= N) { o[0][k] = l[k] + (y[0] + y[2] + y[4] - y[6]) * wet; o[1][k] = r[k] + (y[1] + y[3] + y[5] - y[7]) * wet; }
  }
  return o;
}

mkdirSync(out, { recursive: true });
for (const [name, t] of [["temple", courtyard(temple, 0.75, 3.2)], ["drums", courtyard(drums, 0.4, 1.8)]]) {
  let most = 0; for (const c of t) for (const v of c) most = Math.max(most, Math.abs(v));
  const pad = Math.round(PAD * RATE), n = N + pad * 2, wav = Buffer.alloc(44 + n * 4);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 4, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) wav.writeInt16LE(Math.round(t[c][(i - pad + N) % N] / most * 29000), 44 + i * 4 + c * 2);
  const at = path.join(out, `${name}.wav`); writeFileSync(at, wav);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", at, "-map_metadata", "-1", "-b:a", name === "drums" ? "80k" : "112k", at.replace("wav", "mp3")]); rmSync(at);
  console.log(name, "ready");
}
