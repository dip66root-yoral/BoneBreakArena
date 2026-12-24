/*
 * fire.js: everything that burns, apart from the bowls in the courtyard (those are in stage.js).
 *
 * The fire itself was burned ahead of time by tools/fire.mjs and saved as two sheets of small pictures, so here it is
 * only played back. Some fighters have fire of their own color; the sheet is recolored for them once.
 */
const FLAME = { w: 128, h: 192, across: 6, count: 24 }, BURST = { w: 128, h: 128, across: 4, count: 16 };
// Whose fire is not orange. Dark, middle and light, from the edge of the flame to its heart.
const OWN_FIRE = {
  1: ["#06381c", "#2fd07c", "#eafff0"], 3: ["#2a0b52", "#a35cff", "#f6eaff"], 4: ["#07304e", "#4fc3ff", "#f2fcff"],
  6: ["#101c5c", "#7f9cff", "#f4f7ff"], 8: ["#2c3204", "#b5d62e", "#fbffd8"], 10: ["#0a2f5e", "#5cc4ff", "#f6fdff"], 11: ["#0a2466", "#4f92ff", "#f0f7ff"], 12: ["#101018", "#8a8fb4", "#f4f5ff"], 13: ["#4a0f52", "#ff5cc8", "#fff0fa"],
};
const fireSheets = { flame: {}, burst: {} };

async function loadFire() {
  for (const name of ["flame", "burst"]) {
    try { fireSheets[name].plain = await createImageBitmap(await (await fetch(`fire/${name}.webp`)).blob()); } catch { /* the glow alone still shows it */ }
  }
}
loadFire();

// The sheet in one fighter's color, made the first time it is asked for
function fireSheet(name, char) {
  const set = fireSheets[name], plain = set.plain, own = OWN_FIRE[char];
  if (!plain || !own) return plain;
  if (set[char]) return set[char];
  const c = document.createElement("canvas"); c.width = plain.width; c.height = plain.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(plain, 0, 0);
  const picture = g.getImageData(0, 0, c.width, c.height), d = picture.data, rgb = own.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const table = Array.from({ length: 256 }, (_, i) => { const t = i / 255, [a, b] = t < 0.55 ? [rgb[0], rgb[1]] : [rgb[1], rgb[2]], k = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45; return a.map((v, n) => v + (b[n] - v) * k); });
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const t = table[Math.round((d[i] * 0.35 + d[i + 1] * 0.45 + d[i + 2] * 0.2))]; d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; }
  g.putImageData(picture, 0, 0);
  return (set[char] = c);
}

/*
 * A flame standing on x, y. size: how wide it burns. seed: two flames with a different seed never move alike.
 * lean: turned, in radians (Math.PI / 2 streams to the right). tall: stretched. alpha: how strong.
 */
function flame(ctx, x, y, size, { char = -1, seed = 0, time = 0, lean = 0, tall = 1, alpha = 1 } = {}) {
  const sheet = fireSheet("flame", char); if (!sheet || alpha <= 0) return;
  const n = Math.floor(time * 0.42 + seed * 7.3) % FLAME.count, w = size * 1.9, h = w * 1.5 * tall, flip = Math.floor(seed) % 2 ? -1 : 1;
  ctx.save(); ctx.translate(x, y); if (lean) ctx.rotate(lean); ctx.scale(flip, 1); ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sheet, (n % FLAME.across) * FLAME.w, Math.floor(n / FLAME.across) * FLAME.h, FLAME.w, FLAME.h, -w / 2, -h * 0.95, w, h);
  ctx.restore();
}
// A ball of fire going off. t runs from 0 to 1.
function burst(ctx, x, y, size, t, { char = -1, turn = 0, alpha = 1 } = {}) {
  const sheet = fireSheet("burst", char); if (!sheet || t < 0 || t >= 1) return;
  const n = Math.floor(t * BURST.count);
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.globalAlpha = alpha;
  ctx.drawImage(sheet, (n % BURST.across) * BURST.w, Math.floor(n / BURST.across) * BURST.h, BURST.w, BURST.h, -size, -size, size * 2, size * 2);
  ctx.restore();
}
