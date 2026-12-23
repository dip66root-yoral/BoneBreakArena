/*
 * fire.mjs: burns real fire once, ahead of time, and saves it as two sheets of small pictures.
 *   node tools/fire.mjs        (needs ffmpeg, only to change the fire; the game just plays the pictures)
 *
 * Hot gas is let into a box of air and followed step by step: it rises, swirls, mixes and cools.
 *   public/fire/flame.webp   a standing flame, 24 pictures (6 across, 4 down) that repeat without a jump
 *   public/fire/burst.webp   a ball of fire that goes off once, 16 pictures (4 across, 4 down)
 * Each picture is 128 wide; flames are 192 tall, bursts 128. Color is worked out from the heat, alpha is its brightness.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/fire"); mkdirSync(out, { recursive: true });
let seed = 5; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const mix = (a, b, t) => a + (b - a) * t, clamp = v => Math.max(0, Math.min(1, v));

function box(w, h, { rise, cool, swirl }) {
  const n = w * h, A = () => new Float32Array(n);
  let u = A(), v = A(), heat = A(), a = A(), b = A(), c = A(), p = A(), q = A(); const div = A(), curl = A();
  const at = (f, x, y) => { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const i = x | 0, j = y | 0, s = x - i, t = y - j, k = i + j * w; return mix(mix(f[k], f[k + 1], s), mix(f[k + w], f[k + w + 1], s), t); };
  const inner = fn => { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) fn(x + y * w, x, y); };
  return {
    get heat() { return heat; }, u: () => u, v: () => v,
    step(feed, swell = 0) { // y runs upwards; swell: how much the hot gas pushes the air away
      feed(heat, u, v);
      inner(k => { v[k] += heat[k] * rise; curl[k] = (v[k + 1] - v[k - 1] - u[k + w] + u[k - w]) / 2; });
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const k = x + y * w, gx = Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]), gy = Math.abs(curl[k + w]) - Math.abs(curl[k - w]), l = Math.hypot(gx, gy) + 1e-4; u[k] += swirl * gy / l * curl[k]; v[k] -= swirl * gx / l * curl[k]; }
      inner(k => { div[k] = (u[k + 1] - u[k - 1] + v[k + w] - v[k - w]) / 2 - swell * heat[k]; }); p.fill(0);
      for (let i = 0; i < 36; i++) { inner(k => { q[k] = (p[k - 1] + p[k + 1] + p[k - w] + p[k + w] - div[k]) / 4; }); [p, q] = [q, p]; }
      inner(k => { u[k] -= (p[k + 1] - p[k - 1]) / 2; v[k] -= (p[k + w] - p[k - w]) / 2; });
      inner((k, x, y) => { const X = x - u[k], Y = y - v[k]; a[k] = at(u, X, Y) * 0.995; b[k] = at(v, X, Y) * 0.995; const t = at(heat, X, Y); c[k] = Math.max(0, t - cool * (0.25 + (1 - Math.min(1, t)) * 0.9)); });
      [u, a] = [a, u]; [v, b] = [b, v]; [heat, c] = [c, heat];
    },
    // One finished picture, W x H, as heat. zoom: bigger than life
    picture(W, H, zoom = 1) { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[x + y * W] = at(heat, ((x + 0.5 - W / 2) / zoom + W / 2) * w / W - 0.5, ((H / 2 - y - 0.5) / zoom + H / 2) * h / H - 0.5); return o; },
  };
}

// Heat to color: deep red, orange, yellow, nearly white. Edges of the picture fade so no frame is ever cut off.
const RAMP = [[0, 90, 8, 0], [0.25, 200, 34, 4], [0.5, 255, 108, 16], [0.75, 255, 190, 70], [1, 255, 244, 205]];
function color(t) { t = clamp(t); let i = 1; while (i < RAMP.length - 1 && t > RAMP[i][0]) i++; const [a, b] = [RAMP[i - 1], RAMP[i]], k = clamp((t - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(c => mix(a[c], b[c], k)); }
function save(name, frames, W, H, across, gain) {
  const down = frames.length / across, sheet = Buffer.alloc(W * across * H * down * 4);
  frames.forEach((f, n) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = clamp(Math.min(x, W - 1 - x) / 9) * clamp(y / 14) * clamp((H - 1 - y) / 5), t = clamp(f[x + y * W] * gain) * edge, [r, g, b] = color(t), k = (((n / across | 0) * H + y) * W * across + (n % across) * W + x) * 4;
    sheet[k] = r; sheet[k + 1] = g; sheet[k + 2] = b; sheet[k + 3] = Math.round(255 * clamp(t * 1.9) ** 1.15);
  } });
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W * across}x${H * down}`, "-i", "-", "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "82", path.join(out, `${name}.webp`)], { input: sheet });
  if (r.status) throw new Error(String(r.stderr)); console.log(name, "ready");
}

{ // The standing flame
  const w = 144, h = 216, fire = box(w, h, { rise: 0.085, cool: 0.0125, swirl: 0.3 }), frames = [], N = 24, OVER = 10, tongues = Array.from({ length: 5 }, (_, i) => ({ x: 0.5 + (i - 2) * 0.085, p: rnd() * 6, s: 0.1 + rnd() * 0.12 }));
  let t = 0;
  const feed = (heat, u) => { t++; for (const o of tongues) { const X = o.x * w + Math.sin(t * o.s * 0.6 + o.p) * 5, on = 0.72 + 0.28 * Math.sin(t * o.s + o.p * 2); for (let y = 6; y < 22; y++) for (let x = X - 14 | 0; x < X + 14; x++) { const d = Math.hypot(x - X, (y - 13) * 1.4) / 13; if (d < 1) { const k = x + y * w; heat[k] = Math.max(heat[k], on * (1 - d * d) * 1.25); u[k] += (rnd() - 0.5) * 0.35; } } } };
  for (let i = 0; i < 240; i++) fire.step(feed);
  for (let i = 0; i < N + OVER; i++) { for (let k = 0; k < 3; k++) fire.step(feed); frames.push(fire.picture(128, 192)); }
  // The last pictures melt into the ones before the first, so the loop has no seam
  const loop = frames.slice(OVER); for (let i = 0; i < OVER; i++) { const k = (i + 1) / (OVER + 1), A = loop[N - OVER + i], B = frames[i]; loop[N - OVER + i] = A.map((v, j) => mix(v, B[j], k)); }
  save("flame", loop, 128, 192, 6, 1.15);
}
{ // The burst
  const w = 200, h = 200, fire = box(w, h, { rise: 0.012, cool: 0.021, swirl: 0.5 }), frames = [], cx = w / 2, cy = h * 0.48; let t = 0;
  const blobs = Array.from({ length: 26 }, (_, i) => { const a = i / 26 * 6.283 * 3 + rnd() * 0.5, r = 3 + (i / 26) ** 0.7 * 22 + rnd() * 4; return [Math.cos(a) * r, Math.sin(a) * r, 4 + rnd() * 5, 0.55 + rnd() * 0.75]; });
  // It is also drawn bigger from picture to picture, fast at first, the way a blast spreads
  const feed = (heat, u, v) => { if (++t > 3) return; for (const [bx, by, r, hot] of blobs) for (let y = -r | 0; y < r; y++) for (let x = -r | 0; x < r; x++) { const d = (x * x + y * y) / (r * r); if (d < 1) { const k = (cx + bx + x | 0) + (cy + by + y | 0) * w; heat[k] = Math.max(heat[k], hot * (1.2 - d)); u[k] += (rnd() - 0.5) * 3 * hot; v[k] += (rnd() - 0.5) * 3 * hot; } } };
  for (let i = 0; i < 16; i++) { for (let k = 0; k < 2; k++) fire.step(feed, 0.11 * Math.max(0, 1 - i / 7)); frames.push(fire.picture(128, 128, 0.9 + 1.25 * (1 - (1 - i / 15) ** 2.4)).map(v => v * (1 - (i / 16) ** 4))); }
  save("burst", frames, 128, 128, 4, 1.05);
}
