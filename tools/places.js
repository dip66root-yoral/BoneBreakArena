/*
 * places.js: the other two arenas, built and lit here once and baked into flat pictures like the temple in stage.js.
 *   bridge  the Frozen Bridge: a stone bridge over a gorge, before the gate of a fortress in the snow
 *   peak    Thunder Peak: a ring of old standing stones on a mountain top, above the clouds
 *
 * Each place says how it is lit, which layers its picture is cut into (tools/bake.mjs) and how to build it.
 */
import * as THREE from "/vendor/three.module.js";

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ===== Noise ====================================================================

const hash = (x, y, z) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
function noise(x, y, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = t => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k);
  const line = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(line(0, 0), line(1, 0), v), mix(line(0, 1), line(1, 1), v), w);
}
const clouds = (x, y, z = 0, n = 5) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y, z + i * 7); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };
const ridges = (x, y, z = 0, n = 5) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * (1 - Math.abs(noise(x, y, z + i * 7) * 2 - 1)); x *= 2.1; y *= 2.1; z *= 2.1; a *= 0.5; } return s; };

// ===== Pictures =================================================================

const rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
function paint(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d", { willReadFrequently: true }), w, h); return c; }
function plot(g, w, h, color) { // every pixel by itself
  const d = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = color(x, y); d.data[i++] = c[0]; d.data[i++] = c[1]; d.data[i++] = c[2]; d.data[i++] = 255; }
  g.putImageData(d, 0, 0);
}
function texture(canvas, repeat, srgb = true) {
  const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } t.anisotropy = 8; return t;
}

// A row of mountains: how high it stands at x, and the color of a spot below that line
function range(base, tall, wide, seed, rock, snow, air, thick) {
  const line = x => base - tall * (ridges(x / wide, seed, 0, 6) ** 2 * 1.5);
  return (x, y) => { const top = line(x); if (y < top - 1) return null; const deep = y - top, a = (x * 0.8 + y * 0.6) / wide * 3.1, b = (y * 0.8 - x * 0.6) / wide * 2.3, face = ridges(a, b, seed, 6) - ridges(a + 0.07, b - 0.05, seed, 6);
    const white = smooth(0.46, 0.56, clouds(a * 4.2, b * 6.5, seed, 6) + face * 0.9 + 0.2 - deep / tall * 0.3), c = blend(rock.map(v => v * clamp(1 + face * 5, 0.4, 2.2)), snow, white * clamp(0.6 + face * 4, 0.15, 1)); return blend(c, air, clamp(thick + smooth(tall * 0.35, tall * 1.25, deep))); };
}

const winterSky = () => paint(2048, 1024, (g, w, h) => {
  const air = rgb("#253f5e"), up = rgb("#050917"), mid = rgb("#12294a"), white = rgb("#c4d6ea"), rock = rgb("#16243a");
  const back = [range(640, 240, 420, 3, rock, white, air, 0.62), range(720, 250, 330, 9, rock, white, air, 0.4), range(830, 210, 260, 17, rgb("#0f1a2b"), white, air, 0.24)];
  const mx = 772, my = 338, r = 74;
  plot(g, w, h, (x, y) => {
    let c = y < 420 ? blend(up, mid, smooth(60, 420, y)) : blend(mid, air, smooth(420, 640, y));
    // Northern lights: curtains hanging in the sky, with rays in them
    for (const [at, seed, tall, power] of [[400, 1, 190, 0.95], [310, 5, 150, 0.6]]) {
      const foot = at + 90 * Math.sin(x * 0.0031 + seed) + 40 * Math.sin(x * 0.0083 + seed * 2), k = foot - y; if (k < -14) continue;
      const ray = 0.35 + 0.65 * noise(x * 0.045 + Math.sin(y * 0.01) * 0.5, seed, 0) * (0.5 + noise(x * 0.011, seed + 9, 0)), a = power * ray * smooth(-14, 8, k) * Math.exp(-Math.max(0, k) / tall * 2.1) * smooth(0, 500, x + 200) * smooth(2300, 1500, x);
      const t = clamp(k / tall); c = [c[0] + a * mix(24, 92, t), c[1] + a * mix(190, 60, t), c[2] + a * mix(128, 150, t)];
    }
    const d = Math.hypot(x - mx, y - my), halo = Math.exp(-Math.max(0, d - r) / 90) * 0.42; c = [c[0] + 120 * halo, c[1] + 150 * halo, c[2] + 185 * halo];
    if (d < r + 1) { const spots = 0.8 + 0.3 * clouds(x / 34, y / 34, 4), rim = clamp(r + 1 - d); c = blend(c, [214 * spots, 226 * spots, 240 * spots], rim); }
    for (const m of back) c = m(x, y) || c;
    return c;
  });
  const rnd = seeded(12); for (let i = 0; i < 340; i++) { const x = rnd() * w, y = rnd() * 340; if (Math.hypot(x - mx, y - my) < r + 20) continue; g.fillStyle = `rgba(225,236,255,${rnd() * rnd() * 0.9})`; g.fillRect(x, y, 1.7, 1.7); }
});

const stormSky = () => paint(2048, 1024, (g, w, h) => {
  const air = rgb("#3a3a50"), dark = rgb("#0a0b14"), lit = rgb("#5a5872"), gold = rgb("#c98a52"), rock = rgb("#14141f"), snow = rgb("#8d92ab");
  const back = [range(645, 170, 300, 21, rock, snow, rgb("#6d5a5c"), 0.45), range(735, 235, 380, 33, rock, snow, air, 0.28)];
  plot(g, w, h, (x, y) => {
    // Heavy clouds, flattened towards the horizon, with the last light of the day under them
    const flat = 1 + 1.7 * smooth(150, 560, y), a = x / 330, b = y / 330 * flat, q = clouds(a, b, 1), p = clouds(a + q * 1.9, b * 1.3 + q * 1.2, 5, 6), body = smooth(0.24, 0.72, p);
    let c = blend(dark, lit, body * (0.35 + 0.65 * smooth(0, 480, y))); const rim = Math.max(0, clouds(a + q * 1.9, b * 1.3 + q * 1.2 + 0.07, 5, 6) - p) * 5; c = [c[0] + rim * 50, c[1] + rim * 44, c[2] + rim * 52];
    c = blend(c, gold, smooth(465, 585, y) * (0.72 - 0.5 * body) * smooth(1500, 300, Math.abs(x - 1180)));
    for (const m of back) c = m(x, y) || c;
    if (y > 600) { const t = smooth(660, 860, y + 130 * (clouds(x / 210, y / 80, 8) - 0.5)), f = clouds(x / 240, y / 70, 12), sea = blend(rgb("#262638"), rgb("#75728a"), smooth(0.25, 0.7, f)); c = blend(c, sea, t * 0.94); } // a sea of clouds below
    return c;
  });
});

// Big old stones. kind: "snow" with drifts and ice between them, "rock" for a bare mountain top. Color, or height in gray.
function ground(kind, color) {
  return paint(1024, 1024, (g, w, h) => {
    const wrap = (f, x, y, s) => { const u = x / w, v = y / h, at = (a, b) => f(a * s, b * s); const e = 0.12, k = smooth(1 - e, 1, u), l = smooth(1 - e, 1, v); return mix(mix(at(u, v), at(u - 1, v), k), mix(at(u, v - 1), at(u - 1, v - 1), k), l); };
    const rnd = seeded(kind === "snow" ? 41 : 63), row = 5, joints = [], tone = []; // slabs for the bridge
    for (let r = 0; r < row; r++) { let x = rnd() * 90; joints[r] = []; tone[r] = []; while (x < w - 90) { joints[r].push(x); tone[r].push(rnd()); x += 150 + rnd() * 160; } }
    plot(g, w, h, (x, y) => {
      const wear = wrap((a, b) => clouds(a, b, 2, 6), x, y, 9), fine = wrap((a, b) => clouds(a, b, 11, 4), x, y, 40);
      if (kind === "snow") {
        const yy = y + (wear - 0.5) * 8, r = Math.floor(clamp(yy / h * row, 0, row - 0.001)), rh = h / row, dy = Math.min(yy - r * rh, (r + 1) * rh - yy);
        let near = 1e9, which = joints[r].length - 1; joints[r].forEach((j, i) => { const d = Math.abs(x + (fine - 0.5) * 9 - j); near = Math.min(near, d, Math.abs(d - w)); if (x > j) which = i; });
        const gap = Math.min(dy, near), stone = smooth(2, 9, gap), t = tone[r][which], drift = smooth(0.44, 0.66, wrap((a, b) => clouds(a, b, 5, 5), x, y, 5) + (1 - smooth(4, 40, gap)) * 0.16), ice = smooth(0.56, 0.62, wrap((a, b) => clouds(a, b, 19, 3), x, y, 4));
        if (!color) { const v = (stone * (0.42 + 0.16 * wear + 0.1 * t) + drift * 0.22) * 255 * (1 - ice * 0.25) + ice * 40; return [v, v, v]; }
        let c = blend(rgb("#10141c"), blend(rgb("#3b434f"), rgb("#59616d"), t), stone).map(v => v * (0.62 + 0.75 * wear * (0.6 + 0.8 * fine))); c = blend(c, rgb("#5d86a4"), ice * 0.62 * (1 - drift)); return blend(c, rgb("#b9c8d8").map(v => v * (0.82 + 0.3 * fine)), drift * 0.9);
      }
      // Plates of split rock: the nearest of a scatter of points decides which plate this is
      const P = 6, u = x / w * P + (wear - 0.5) * 0.7, v = y / h * P + (fine - 0.5) * 0.25, ci = Math.floor(u), cj = Math.floor(v); let a = 9, b = 9, id = 0;
      for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const m = (ci + p + P) % P, n = (cj + q + P) % P, d = Math.hypot(ci + p + hash(m, n, 7) - u, cj + q + hash(m, n, 8) - v); if (d < a) { b = a; a = d; id = m * P + n; } else if (d < b) b = d; }
      const crack = 1 - smooth(0.01, 0.09, b - a), t = hash(id, 3, 5), moss = smooth(0.54, 0.7, wrap((p, q) => clouds(p, q, 23, 5), x, y, 7) + crack * 0.06);
      if (!color) { const z = clamp(0.3 + t * 0.25 + wear * 0.3 + fine * 0.22 - crack * 0.5) * 255; return [z, z, z]; }
      let c = blend(rgb("#3a3c42"), rgb("#74757c"), t * 0.7 + wear * 0.3).map(z => z * (0.5 + 0.55 * fine + 0.45 * wear)); c = blend(c, rgb("#48533e").map(z => z * (0.6 + 0.8 * fine)), moss * 0.6); return blend(c, rgb("#0b0b0f"), crack * 0.85);
    });
  });
}
const wet = (dry, damp, seed, n = 26) => paint(512, 512, (g, w, h) => { // drawn nine times over, so its edges meet when it repeats
  const rnd = seeded(seed); g.fillStyle = `rgb(0,${dry},0)`; g.fillRect(0, 0, w, h); g.filter = "blur(7px)";
  for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, a = 14 + rnd() * 62, b = 8 + rnd() * 22; g.fillStyle = `rgba(0,${damp + rnd() * 40},0,.9)`; for (const u of [-w, 0, w]) for (const v of [-h, 0, h]) { g.beginPath(); g.ellipse(x + u, y + v, a, b, 0, 0, TAU); g.fill(); } }
});
const blocks = (seed, dark, light, white = 0) => paint(512, 512, (g, w, h) => {
  const rnd = seeded(seed), tone = Array.from({ length: 64 }, rnd);
  plot(g, w, h, (x, y) => { const r = Math.floor(y / 64), xx = (x + (r % 2) * 64) % w, c = Math.floor(xx / 128), gap = Math.min(y % 64, 64 - y % 64, xx % 128, 128 - xx % 128), n = clouds(x / 38, y / 38, seed, 5), t = tone[(r * 7 + c) % 64];
    const s = blend(dark, light, t * 0.6 + 0.2).map(v => v * (0.5 + n) * (0.45 + 0.55 * smooth(0, 5, gap + n * 3))); return blend(s, [176, 194, 212], white * smooth(0.55, 0.72, clouds(x / 60, y / 26, seed + 3, 4) + (64 - y % 64 < 10 ? 0.16 : 0))); });
});

// ===== Shapes ===================================================================

// Pushes every point of a shape in or out, so it looks broken off rather than made. Points that share a spot move together.
function rough(g, amount, size, seed = 0, flat = true) {
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = q => clouds(x / size + q, y / size + seed, z / size, 4) - 0.47, r = ridges(x / size * 1.3, y / size * 1.3 + seed, z / size * 1.3, 3) - 0.5; p.setXYZ(i, x + (n(0) + r * 0.6) * amount, y + n(31) * amount * 0.7, z + (n(67) + r * 0.6) * amount); }
  if (flat && g.index) g = g.toNonIndexed(); g.computeVertexNormals(); if (!flat) return g;
  // Halfway between flat faces and a smooth surface: worn, but still broken stone
  const n = g.attributes.normal, sums = new Map(), key = i => `${Math.round(p2.getX(i) * 8)},${Math.round(p2.getY(i) * 8)},${Math.round(p2.getZ(i) * 8)}`, p2 = g.attributes.position;
  for (let i = 0; i < n.count; i++) { const k = key(i), v = sums.get(k) || [0, 0, 0]; v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); sums.set(k, v); }
  for (let i = 0; i < n.count; i++) { const v = sums.get(key(i)), l = Math.hypot(...v) || 1, m = [n.getX(i) * 0.7 + v[0] / l, n.getY(i) * 0.7 + v[1] / l, n.getZ(i) * 0.7 + v[2] / l], d = Math.hypot(...m) || 1; n.setXYZ(i, m[0] / d, m[1] / d, m[2] / d); }
  return g;
}
// Colors a shape by which way each face looks: snow, or lichen, lies on what faces up
function dust(g, rock, top, from, to, seed = 0, matrix = null) {
  const n = g.attributes.normal, p = g.attributes.position, a = new THREE.Color(rock), b = new THREE.Color(top), c = new THREE.Color(), out = new Float32Array(p.count * 3), v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(n, i); q.fromBufferAttribute(p, i); if (matrix) { v.transformDirection(matrix); q.applyMatrix4(matrix); } const k = clouds(q.x / 60, q.y / 40, q.z / 60 + seed, 4); c.copy(a).multiplyScalar(0.55 + k).lerp(b, smooth(from, to, v.y + (k - 0.47) * 1.1)); out.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(out, 3)); return g;
}

function kit(scene) {
  const arena = new THREE.Group(); scene.add(arena);
  const mesh = (geo, material, x, y, z, shadow = true) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = shadow; arena.add(m); return m; };
  const std = o => new THREE.MeshStandardMaterial(o), painted = std({ vertexColors: true, roughness: 0.92 });
  // A boulder or a crag: w wide, h high, standing on y
  const rock = (x, y, z, w, h, d, o = {}) => {
    const g = new THREE.IcosahedronGeometry(1, o.detail ?? 12); g.scale(w / 2, h / 2, d / 2); const r = rough(g, Math.min(w, h, d) * (o.rough ?? 0.42), Math.min(w, h, d) * (o.size ?? 0.5), x * 0.013 + z * 0.007);
    return mesh(dust(r, o.color, o.top, o.from ?? 0.3, o.to ?? 0.62, x), painted, x, y + h * 0.42, z);
  };
  return { arena, mesh, std, painted, rock };
}
const sheet = (arena, canvas) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6800, 3400), new THREE.MeshBasicMaterial({ map: texture(canvas), fog: false, toneMapped: false })); m.position.set(800, 430, -3000); m.userData.back = true; arena.add(m); return m; };

// ===== The Frozen Bridge ==========================================================

function buildBridge(scene) {
  const k = kit(scene), { arena, mesh, std, painted } = k, SNOW = "#c6d4e2", ROCK = "#3c4a5c", rnd = seeded(19);
  const floorMesh = mesh(new THREE.PlaneGeometry(4400, 1400).rotateX(-Math.PI / 2), std({ color: "#8d95a2", map: texture(ground("snow", true), [7, 2.4]), bumpMap: texture(ground("snow", false), [7, 2.4], false), bumpScale: 3, roughnessMap: texture(wet(235, 95, 5, 16), [4, 2], false), roughness: 1, metalness: 0.03 }), 800, 0, 460, false);
  const wallMap = r => texture(blocks(7, rgb("#28303c"), rgb("#5d6877"), 0.75), r), stone = (w, h, o = {}) => { const t = wallMap([w / 300, h / 300]); t.offset.set(0, 0.03); return std({ map: t, bumpMap: t, bumpScale: 2.4, roughness: 0.9, ...o }); }, snow = std({ color: SNOW, roughness: 0.95 }), ice = std({ color: "#9fc6e0", roughness: 0.18, metalness: 0.1, emissive: "#16324a" });
  const roof = std({ color: "#28384c", roughness: 0.8 }), iron = std({ color: "#20242b", metalness: 0.85, roughness: 0.5 }), warm = new THREE.MeshBasicMaterial({ color: "#ffa94e", fog: false });
  const heap = (x, y, z, w, h, d, seed = x) => { const g = rough(new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2).scale(w / 2, h, d / 2), h * 0.5, 34, seed * 0.01, false); return mesh(g, snow, x, y, z); };
  const icicles = (x0, x1, y, z, n, long) => { for (let i = 0; i < n; i++) { const l = long * (0.25 + rnd() * rnd() * 1.1), m = mesh(new THREE.ConeGeometry(2 + l * 0.055, l, 6), ice, mix(x0, x1, (i + rnd()) / n), y - l / 2, z); m.rotation.x = Math.PI; } };

  // The parapet at the far edge of the bridge: a wall, posts, snow on everything
  const Z = -262; mesh(new THREE.BoxGeometry(4400, 74, 44), stone(4400, 74), 800, 37, Z); mesh(new THREE.BoxGeometry(4400, 16, 62), stone(4400, 30), 800, 82, Z); icicles(-600, 2200, 75, Z + 32, 170, 34);
  for (let x = -600; x < 2250; x += 84) heap(x + rnd() * 40, 88, Z, 110 + rnd() * 60, 7 + rnd() * 13, 62, x);
  for (let i = 0; i < 26; i++) heap(-600 + i * 112 + rnd() * 60, -3, Z + 34, 150 + rnd() * 120, 12 + rnd() * 26, 60 + rnd() * 50, i * 31);
  for (const x of [-430, -80, 270, 590, 1010, 1330, 1680, 2030]) { mesh(new THREE.BoxGeometry(76, 150, 76), stone(76, 150), x, 75, Z); mesh(new THREE.BoxGeometry(96, 18, 96), stone(96, 30), x, 156, Z); icicles(x - 46, x + 46, 148, Z + 47, 9, 40); for (const s of [-1, 1]) heap(x + s * 36, 164, Z + 6, 40, 11, 92); }

  // Two chain towers of the bridge, close behind it
  for (const s of [-1, 1]) { const X = 800 + s * 640;
    mesh(new THREE.BoxGeometry(180, 1500, 170), stone(180, 1500), X, -180, -480); mesh(new THREE.BoxGeometry(214, 40, 200), stone(214, 38), X, 590, -480); for (const dx of [-84, -28, 28, 84]) { mesh(new THREE.BoxGeometry(34, 46, 200), stone(34, 38), X + dx, 632, -480); heap(X + dx, 654, -480, 42, 14, 200); } icicles(X - 104, X + 104, 572, -378, 18, 80);
    for (const [y, h] of [[300, 78], [470, 60]]) { mesh(new THREE.BoxGeometry(22, h, 8), warm, X - s * 4, y, -393, false); mesh(new THREE.BoxGeometry(44, 10, 20), snow, X - s * 4, y - h / 2 - 5, -388); }
    const link = new THREE.TorusGeometry(13, 4.4, 6, 12), chain = new THREE.InstancedMesh(link, iron, 60), m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(); let n = 0; // a heavy chain down to the bridge
    for (let i = 0; i < 44; i++) { const t = i / 43, x = X - s * (92 + 330 * t), y = 520 - 430 * t - 90 * Math.sin(t * Math.PI); e.set(i % 2 ? Math.PI / 2 : 0, 0, Math.atan2(-430 - 90 * Math.PI * Math.cos(t * Math.PI), -s * 330) + Math.PI / 2); m4.compose(new THREE.Vector3(x, y, -450 + 170 * t), q.setFromEuler(e), new THREE.Vector3(0.75, 1.15, 0.9)); chain.setMatrixAt(n++, m4); } chain.count = n; chain.castShadow = true; chain.userData.at = -480; arena.add(chain); }

  // The gorge: cliffs on both sides with waterfalls frozen in mid air
  for (const s of [-1, 1]) for (const [x, y, z, w, h, d] of [[1010, -700, -1080, 620, 1500, 420], [1420, -700, -980, 660, 1900, 420], [760, -900, -1180, 420, 1300, 340], [1850, -700, -1020, 700, 2100, 420]]) k.rock(800 + s * x, y, z, w, h, d, { color: ROCK, top: SNOW, detail: 44, rough: 0.5, size: 0.42, from: 0.12, to: 0.44 });
  for (const [x, top, w] of [[-330, 520, 150], [1950, 600, 170], [-160, 260, 70]]) for (let i = 0; i < 34; i++) { const l = 300 + rnd() * 700, r = 9 + rnd() * 17, m = mesh(rough(new THREE.CylinderGeometry(r, r * 0.25, l, 9, 12), r * 0.9, 40, i, false), ice, x + (rnd() - 0.5) * w, top - rnd() * 60 - l / 2, -820 + rnd() * 50); m.rotation.z = (rnd() - 0.5) * 0.02; }

  // The fortress, and the gate that light falls through
  const F = -1560, wall = (x, y, w, h, d, z = F) => mesh(new THREE.BoxGeometry(w, h, d), stone(w * 0.75, h * 0.75), x, y, z);
  wall(800, 0, 2700, 900, 160); for (let x = -520; x < 2130; x += 74) { wall(x, 476, 42, 54, 160); heap(x, 502, F, 50, 13, 160); }
  for (const [x, r, h, tip] of [[470, 118, 800, 300], [1130, 118, 800, 300], [40, 100, 640, 250], [1560, 100, 700, 270], [800, 150, 1040, 420], [-420, 120, 720, 280], [2020, 120, 720, 280]]) {
    const z = x === 800 ? F - 170 : F + 50; mesh(new THREE.CylinderGeometry(r, r * 1.06, h + 450, 28), stone(r * 4.7, (h + 450) * 0.75), x, (h - 450) / 2, z); mesh(new THREE.CylinderGeometry(r * 1.16, r * 1.02, 46, 28), stone(r * 5, 38), x, h, z);
    mesh(new THREE.ConeGeometry(r * 1.26, tip, 28), roof, x, h + 22 + tip / 2, z); const c = rough(new THREE.ConeGeometry(r * 1.24, tip * 0.98, 40, 14, true), 13, 40, x, false), n = c.attributes.position; for (let i = 0; i < n.count; i++) if (n.getY(i) < -tip * 0.32 + 40 * noise(n.getX(i) / 22, x)) n.setY(i, -tip * 0.3); mesh(c, snow, x, h + 34 + tip / 2, z + 6);
    for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4, y = h - 110 - (i * 137 % 300); mesh(new THREE.BoxGeometry(13, 40, 8), warm, x + Math.sin(a) * r * 1.02, y, z + Math.cos(a) * r * 1.02, false).rotation.y = a; }
  }
  const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w, h); s.absarc(0, h, w, Math.PI, 0, true); s.lineTo(w, 0); return s; };
  mesh(new THREE.ExtrudeGeometry(arch(158, 200), { depth: 60, bevelEnabled: false }), stone(1, 1), 800, 60, F + 90); mesh(new THREE.ShapeGeometry(arch(124, 200), 24), new THREE.MeshBasicMaterial({ color: "#f08a34", fog: false }), 800, 60, F + 154, false);
  for (let i = -4; i <= 4; i++) { const h = 200 + Math.sqrt(Math.max(0, 124 ** 2 - (i * 27) ** 2)); mesh(new THREE.BoxGeometry(9, h, 9), iron, 800 + i * 27, 60 + h / 2, F + 162, false); } for (let y = 90; y < 370; y += 42) mesh(new THREE.BoxGeometry(236, 8, 9), iron, 800, y, F + 160, false);
  const glow = new THREE.PointLight("#ff9a48", 1, 900, 1.4); glow.position.set(800, 210, F + 330); arena.add(glow);
  return { arena, floorMesh, banners: [], flameMaterials: [], lights: [glow], mist: [], skyMesh: sheet(arena, winterSky()), other: true, statues: { char: 11, size: 1.7, at: [-1, 1].map(s => ({ x: 800 + s * 985, y: 150, z: -330, turn: s })) , color: "#7d8fa4" } };
}

// ===== Thunder Peak ==============================================================

function buildPeak(scene) {
  const k = kit(scene), { arena, mesh, std, painted, rock } = k, ROCK = "#43424f", LICHEN = "#5e6656", rnd = seeded(27), R = { color: ROCK, top: LICHEN, from: 0.42, to: 0.85 };
  const floorMesh = mesh(new THREE.PlaneGeometry(4400, 1500).rotateX(-Math.PI / 2), std({ color: "#b9bac6", map: texture(ground("rock", true), [6.4, 2.6]), bumpMap: texture(ground("rock", false), [6.4, 2.6], false), bumpScale: 5, roughnessMap: texture(wet(225, 60, 8, 20), [4, 2], false), roughness: 1, metalness: 0.06 }), 800, 0, 350, false);
  // The broken edge of the mountain top
  for (let i = 0; i < 46; i++) { const x = -640 + i * 64 + rnd() * 50, near = rnd(), h = 34 + rnd() * rnd() * 120 + smooth(500, 1300, Math.abs(x - 800)) * 90; rock(x, -h * 0.35, -392 + near * 40, 120 + rnd() * 130, h, 90 + rnd() * 40, { ...R, detail: 16 }); }
  for (let i = 0; i < 34; i++) { const s = 12 + rnd() * 30; rock(-560 + rnd() * 2720, -s * 0.25, -338 + rnd() * rnd() * 90, s * 1.5, s, s, { ...R, detail: 7 }); }

  // Standing stones with marks cut into them. The game lights the marks (see peak in public/places.js).
  const sign = [[[3, 0, 6, 5], [6, 5, 3, 10], [3, 10, 0, 5], [0, 5, 3, 0]], [[0, 5, 3, 10], [3, 10, 6, 5], [0, 0, 3, 5], [3, 5, 6, 0]], [[0, 1, 6, 3], [0, 4, 6, 6], [0, 7, 6, 9]], [[0, 0, 6, 0], [0, 10, 6, 10], [0, 0, 6, 10], [6, 0, 0, 10]], [[0, 0, 0, 10], [6, 0, 6, 10], [0, 3, 6, 3], [0, 7, 6, 7]], [[3, 0, 3, 10], [0, 3, 6, 3], [1, 7, 5, 7]]]; // our own marks, not real runes: some of those carry an ugly meaning today
  const lit = new THREE.MeshBasicMaterial({ color: "#fff", fog: false, toneMapped: false });
  const slab = (x, z, w, h, tilt, turn, marks) => {
    const g = new THREE.BoxGeometry(w, h, w * 0.42, 14, 34, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + h / 2) / h, s = 1 - 0.3 * t ** 1.6; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); if (t > 0.96) p.setY(i, p.getY(i) + p.getX(i) * 0.35); }
    const m = mesh(dust(rough(g, 17, 46, x * 0.01), ROCK, LICHEN, 0.4, 0.9, x), painted, x, h / 2 - 12, z); m.rotation.set(0, turn, tilt);
    marks.forEach((s, i) => { for (const [a, b, c, d] of sign[s]) { const len = Math.hypot(c - a, d - b) * 4.1, bar = new THREE.Mesh(new THREE.BoxGeometry(6, len + 3, 5), lit); bar.position.set(((a + c) / 2 - 3) * 4.1, h / 2 - 78 - i * 62 + ((b + d) / 2 - 5) * 4.1, w * 0.2); bar.rotation.z = Math.atan2(a - c, d - b); bar.position.applyEuler(m.rotation).add(m.position); bar.rotation.z += tilt; bar.userData.tag = "marks"; arena.add(bar); } });
    return m;
  };
  slab(215, -330, 118, 400, 0.05, 0.18, [0, 3, 1]); slab(505, -372, 92, 262, -0.08, 0.05, [4, 2]); slab(1105, -372, 96, 290, 0.06, -0.08, [5, 0]); slab(1390, -330, 122, 430, -0.04, -0.2, [2, 1, 4]); slab(-95, -372, 104, 300, 0.1, 0.25, [1, 5]); slab(1712, -372, 104, 316, -0.12, -0.25, [3, 2]);
  const fallen = slab(800, -384, 84, 250, 1.46, 0, []); fallen.position.y = 26;

  // Crags behind, and trees the lightning has already found
  for (const s of [-1, 1]) for (const [x, y, z, w, h, d] of [[900, -760, -1020, 520, 1420, 380], [1240, -700, -940, 520, 1820, 380], [1640, -760, -1000, 640, 2050, 400], [640, -760, -1120, 380, 1120, 320], [1070, -200, -1000, 200, 1050, 200]]) rock(800 + s * x * (s > 0 ? 1 : 1.06), y, z, w, h * (s > 0 ? 1.06 : 0.94), d, { ...R, detail: 44, rough: 0.55, size: 0.36, top: "#7c8296", from: 0.3, to: 0.7 });
  const bark = std({ color: "#1d1a1f", roughness: 1 });
  const branch = (from, a, len, r, depth) => { // grows by itself, each piece a little thinner than the last
    const to = from.clone().add(new THREE.Vector3(Math.sin(a) * len, Math.cos(a) * len, (rnd() - 0.5) * len * 0.5)), m = mesh(new THREE.CylinderGeometry(r * 0.68, r, len * 1.04, 7), bark, 0, 0, 0); m.position.copy(from).lerp(to, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    if (depth) { branch(to, a + (rnd() - 0.5) * 0.7, len * 0.84, r * 0.68, depth - 1); if (rnd() < 0.85) branch(to, a + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.7), len * 0.62, r * 0.5, depth - 1); }
  };
  branch(new THREE.Vector3(-20, -20, -560), 0.12, 128, 19, 6); branch(new THREE.Vector3(1610, -20, -560), -0.2, 142, 21, 6);
  for (const x of [-20, 1610]) rock(x, -330, -560, 330, 340, 160, R);
  return { arena, floorMesh, banners: [], flameMaterials: [], lights: [], mist: [], skyMesh: sheet(arena, stormSky()), other: true };
}

export const PLACES = {
  bridge: {
    build: buildBridge, light: { sky: "#7fa4dc", ground: "#23344a", fill: 0.85, key: "#cfe2ff", keyPower: 2.3, rim: "#6fb6ff", rimPower: 1.5, cold: "#58e0b8", coldPower: 0.9, fog: "#1d3450", near: 1000, far: 3700, exposure: 1.1 },
    layers: { keep: { z: -1500, x: [-1000, 2600], y: [-250, 1500], w: 2048, from: -9999, to: -1300 }, cliffs: { z: -900, x: [-800, 2400], y: [-250, 1150], w: 2048, from: -1300, to: -700 }, towers: { z: -480, x: [-420, 2020], y: [-90, 700], w: 2048, from: -700, to: -345 }, rail: { z: -262, clip: true, x: [-460, 2060], y: [-20, 560], w: 2400, from: -345, to: -100 } },
    floor: { x: [-500, 2100], z: [-240, 400], w: 3072, h: 900 },
  },
  peak: {
    build: buildPeak, light: { sky: "#8c9ab8", ground: "#25262c", fill: 0.7, key: "#d3d6f4", keyPower: 2.8, rim: "#ff9a5c", rimPower: 0.3, cold: "#86a6ff", coldPower: 1.5, fog: "#3a3a50", near: 900, far: 3000, exposure: 1.1 },
    layers: { crags: { z: -1000, x: [-900, 2500], y: [-250, 1400], w: 2048, from: -9999, to: -700 }, trees: { z: -560, x: [-420, 2020], y: [-90, 820], w: 1800, from: -700, to: -470 }, stones: { z: -345, clip: true, x: [-420, 2020], y: [-50, 500], w: 2400, from: -470, to: -200 }, marks: { z: -300, x: [-160, 1760], y: [0, 440], w: 1600, only: "marks" } },
    floor: { x: [-500, 2100], z: [-345, 400], w: 3072, h: 1024 },
  },
};
