/*
 * fighters.js: the look of every fighter, and how a pose moves their 3D body.
 * Shapes come from sculpt.js. The rules for each fighter are in sim.js.
 */
import * as THREE from "/vendor/three.module.js";
import { B, BONES, Clay, cone, egg, block, hoop, mat, dress, mirrored, noise3, makeMaterial } from "./sculpt.js";

const hyp = Math.hypot, SPLAY = 38 * Math.PI / 180, LEG = 7 * Math.PI / 180;
const add = (a, d, t) => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];

// ===== The body everyone starts from ==========================================

/*
 * o: torso, arm, fore, thigh, shin (bone lengths), sw (half shoulder width),
 *    hw (half hip width), m (muscle), fem (female frame), belly
 */
function restPose(o) {
  const armD = [0, -Math.cos(SPLAY), Math.sin(SPLAY)], legD = [0, -Math.cos(LEG), Math.sin(LEG)];
  const sh = [0, o.torso * 0.88, o.sw], el = add(sh, armD, o.arm), wr = add(el, armD, o.fore);
  const hip = [0, -2, o.hw], kn = add(hip, legD, o.thigh), an = add(kn, legD, o.shin);
  return { armD, legD, sh, el, wr, hip, kn, an };
}

function flesh(clay, o, material) {
  const { torso: T, m, fem, belly = 0 } = o, r = restPose(o), { armD: a, legD: l } = r;
  const s = clay.layer(material, 4), w = o.sw / 19, up = [0, 1, 0];
  const onArm = (p, t, x, z = 0) => add([p[0] + x, p[1] + z * a[2], p[2] - z * a[1]], a, t);
  // Torso
  s.add(B.pelvis, egg([0, 1, 0], [9.2 * w, 9, (fem ? 13.6 : 12) * w]), { both: false });
  s.add(B.spine, egg([belly * 0.35, T * 0.27, 0], [(fem ? 7 : 8.2) * w + belly, 13, (fem ? 9 : 11) * w + belly * 0.8]), { both: false });
  s.add(B.chest, egg([-0.8, T * 0.63, 0], [(fem ? 9 : 10.4) * w, 16, (fem ? 12 : 14.4) * w]), { both: false });
  s.add(B.pelvis, egg([-6 * w, -2, 6.2 * w], [6.4 * w, 7.6, 6.6 * w]));
  if (fem) s.add(B.chest, egg([7, T * 0.64, 5.8], [5, 5.4, 5.6]), { melt: 4 });
  else {
    s.add(B.chest, egg([6.9 * w, T * 0.71, 7.3 * w], [4.2 * m, 6.6, 7.6 * w], [0.16, 1, 0.16]), { melt: 1 });
    if (!belly) for (let i = 0; i < 3; i++) s.add(B.spine, egg([7.2 * w - i * 0.1, T * (0.13 + i * 0.125), 3 * w], [2.5 * m, 2.9, 2.6 * w]), { melt: 0.7 });
    for (let i = 0; i < 3; i++) s.add(B.chest, cone([6.4 * w - i * 0.5, T * (0.5 - i * 0.075), (9.6 - i * 0.2) * w + belly * 0.4], [2.2 * w, T * (0.56 - i * 0.075), (12 - i * 0.3) * w + belly * 0.5], 1.5, 0.9), { melt: 1.4 }); // the ribs show along the side
    s.add(B.spine, egg([2.4 * w, T * 0.26, 9.3 * w + belly * 0.5], [5, 9, 2.7 * m]), { melt: 2 });
  }
  s.add(B.chest, egg([-3, T * 0.58, 10.4 * w], [5.4 * m, 12, 4.6 * m], [0, 1, 0.25]), { melt: 4 });
  s.add(B.chest, cone([-2, T + 5, 2], [-1, T * 0.93, o.sw - 5], 3.6 * m, 4 * m));
  s.add(B.neck, cone([-1.2, T - 3, 0], [0.4, T + o.neck - 5, 0], (fem ? 4.6 : 6.4) * Math.sqrt(m), (fem ? 4.2 : 5.6) * Math.sqrt(m)), { both: false });
  s.add(B.neck, cone([4, T - 2, 1], [-1.5, T + o.neck - 5, 4.4], 1.3 * m, 1.6 * m), { melt: 2 });
  // Collarbones, and the cord of muscle from shoulder to neck
  s.add(B.chest, cone([6.4 * w, T * 0.93, 1.6], [2.2 * w, T * 0.96, o.sw - 3.5], 0.35, 0.3), { melt: 3 });
  // Arm
  const am = m * (fem ? 0.8 : 1);
  s.add(B.armR, egg([0, r.sh[1] - 1.5, o.sw + 0.6], [6.4 * am, 8.4 * am, 6.2 * am], [0, -a[1], -a[2]]), { melt: 1.4 });
  if (!fem) s.add(B.armR, egg(onArm(r.sh, 3, 3.3 * am), [3.3 * am, 7.4 * am, 4 * am], a), { melt: 0.9 }).add(B.armR, egg(onArm(r.sh, 3.5, -3.4 * am), [3.2 * am, 7 * am, 4 * am], a), { melt: 0.9 }); // the shoulder has three heads
  s.add(B.armR, cone(r.sh, r.el, 4.6 * am, 3.7 * am));
  s.add(B.armR, egg(onArm(r.sh, o.arm * 0.6, 2.7 * am), [3.7 * am, o.arm * 0.27, 3.7 * am], a), { melt: 0.8 });
  s.add(B.armR, egg(onArm(r.sh, o.arm * 0.52, -2.5 * am, 1.5 * am), [3.4 * am, o.arm * 0.33, 2.9 * am], a), { melt: 0.8 }).add(B.armR, egg(onArm(r.sh, o.arm * 0.46, -2.5 * am, -1.6 * am), [3.3 * am, o.arm * 0.3, 2.8 * am], a), { melt: 0.8 });
  s.add(B.foreR, cone(r.el, r.wr, 3.7 * am, 2.7 * Math.sqrt(am)));
  s.add(B.foreR, egg(onArm(r.el, o.fore * 0.2, 2 * am, 1.4), [2.9 * am, o.fore * 0.34, 3 * am], a), { melt: 1 });
  s.add(B.foreR, egg(onArm(r.el, o.fore * 0.3, -0.8, 1.2), [3.9 * am, o.fore * 0.31, 3.7 * am], a), { melt: 1 });
  s.add(B.foreR, cone(onArm(r.el, 2, -2.6 * am), onArm(r.el, o.fore * 0.8, -1.5), 1.7 * am, 0.8), { melt: 1 });
  s.add(B.foreR, cone(onArm(r.el, o.fore * 0.5, 1.6 * am, -0.6), onArm(r.el, o.fore, 1.5, -0.4), 0.9 * am, 0.5), { melt: 0.9 }); // a tendon to the wrist
  s.add(B.foreR, egg(onArm(r.el, 0, -3 * am), [1.7 * am, 2.4 * am, 1.9 * am], a), { melt: 1.2 }); // the point of the elbow
  // Leg
  const lm = Math.sqrt(m) * (fem ? 0.95 : 1), on = (p, t, x, z = 0) => add([p[0] + x, p[1], p[2] + z], l, t);
  s.add(B.thighR, cone(on(r.hip, 4, 0), r.kn, 8.6 * lm, 5 * lm));
  s.add(B.thighR, egg(on(r.hip, o.thigh * 0.5, 2.6, 1), [6.2 * lm, o.thigh * 0.42, 6.8 * lm], l), { melt: 3 });
  s.add(B.thighR, egg(on(r.hip, o.thigh * 0.52, -3), [5.2 * lm, o.thigh * 0.38, 5.6 * lm], l), { melt: 3 });
  s.add(B.shinR, egg(on(r.kn, 0, 2.4), [3.6 * lm, 4.6, 3.9 * lm]), { melt: 2 });
  s.add(B.shinR, cone(r.kn, r.an, 4.6 * lm, 2.9 * lm));
  s.add(B.shinR, egg(on(r.kn, o.shin * 0.3, -2.4), [4.2 * lm, o.shin * 0.28, 4.6 * lm], l), { melt: 3 });
  s.add(B.footR, cone(add(r.an, [-3, -3, 0], 1), add(r.an, [10, -5, 1], 1), 3.2, 2.5));
  return r;
}

// Handy measurements for placing clothes. t runs 0 at the shoulder or hip, 1 at the elbow or knee, 2 at the wrist or ankle.
function measure(o, r) {
  // Points too far from the limb's middle line belong to another part of the body.
  const t = (p, d, a, b, reach, elsewhere) => (x, y, z) => {
    const px = x - p[0], py = y - p[1], pz = Math.abs(z) - p[2], q = px * d[0] + py * d[1] + pz * d[2];
    if (hyp(px - d[0] * q, py - d[1] * q, pz - d[2] * q) > reach) return elsewhere;
    return q < a ? q / a : 1 + (q - a) / b;
  };
  return { arm: t(r.sh, r.armD, o.arm, o.fore, 9 * o.m + 5, 99), leg: t(r.hip, r.legD, o.thigh, o.shin, 13 * o.m + 6, -99) };
}

// ===== Building blocks for costumes ============================================

// Sharp creases, as heavy cloth makes when it is pulled: ridges where the noise crosses zero
const crease = (x, y, z) => { const r = 1 - Math.abs(noise3(x * 0.075 + y * 0.05, y * 0.085 - z * 0.04, z * 0.075)); return r ** 7; };

// A sole in the shape of a foot: narrow at the heel, wide across the ball
const sole = (n, k, half = 1.3) => (x, y, z) => {
  const u = Math.max(0, Math.min(1, (x - n[0] + 3.6 * k) / (14 * k))), out = hyp(x - (n[0] - 3.6 * k + 14 * k * u), z - n[2] - 0.7 - 0.7 * u) - (3.7 + 0.75 * u) * k, e = Math.abs(y - n[1] + 8.2 - Math.max(0, u - 0.8) * 2) - half;
  return Math.min(Math.max(out + 0.5, e + 0.5), 0) + hyp(Math.max(out + 0.5, 0), Math.max(e + 0.5, 0)) - 0.5;
};

const kit = {
  pants(c, o, r, m, wide = 3, end = 1.86) {
    const { leg } = measure(o, r), l = c.layer(m, 4);
    c.garment(m, 1.6, (x, y, z) => Math.max(leg(x, y, z) < -50 ? 9 : (leg(x, y, z) - end) * o.shin, y - 6));
    const fold = (f, s) => (x, y, z) => f(x, y, z) - noise3(x * 0.2 + s, y * 0.09, z * 0.2) * 0.9 - Math.max(0, noise3(x * 0.3, y * 0.28 + s, z * 0.3)) * 0.7 - crease(x + s * 7, y, z) * 0.9;
    const at = t => add(r.kn, r.legD, o.shin * t);
    l.add(B.pelvis, egg([-1, 0, 0], [11.4 * o.sw / 19 + (o.belly || 0) * 0.4, 9.5, 14.6 * o.sw / 19]), { both: false });
    l.add(B.thighR, fold(cone(add(r.hip, r.legD, 2), r.kn, 9.4 * Math.sqrt(o.m), 6 + wide), 1));
    l.add(B.shinR, fold(cone(r.kn, at(end - 1), 6 + wide, 4.6 + wide * 0.9), 5));
    l.cut((x, y, z) => (end - leg(x, y, z)) * o.shin, 1);
    return l;
  },
  boots(c, o, r, m, under, top = 1.42) {
    const { leg } = measure(o, r), n = r.an, k = Math.sqrt(o.m);
    c.garment(m, (x, y, z) => 1.5 + (leg(x, y, z) < top + 0.09 ? 0.9 : 0), (x, y, z) => (top - leg(x, y, z)) * o.shin);
    const f = c.layer(m, 3);
    f.add(B.footR, cone([n[0] - 2.5, n[1] - 2, n[2]], [n[0] + 8, n[1] - 4.4, n[2] + 1], 4.6 * k, 3.6 * k));
    f.add(B.footR, egg([n[0] + 9, n[1] - 5, n[2] + 1], [5, 3.2, 4]));
    f.cut((x, y) => y - n[1] + 7.6);
    c.layer(under, 0).add(B.footR, sole(n, k, 1.4));
  },
  sandals(c, o, r, m, wrap) {
    const { leg } = measure(o, r), n = r.an;
    c.garment(wrap, (x, y, z) => 0.8 + 0.45 * Math.abs(Math.sin(leg(x, y, z) * 17 + x * 0.12)), (x, y, z) => (1.5 - leg(x, y, z)) * o.shin);
    c.layer(m).add(B.footR, sole(n, 0.96, 1.2)).add(B.footR, cone([n[0] + 4, n[1] - 1, n[2] - 3.4], [n[0] + 7, n[1] - 5, n[2] + 4.6], 1));
  },
  wraps(c, o, r, m, from = 1.2, to = 2.1) {
    const { arm } = measure(o, r);
    c.garment(m, (x, y, z) => 0.7 + 0.45 * Math.abs(Math.sin(arm(x, y, z) * 19 + x * 0.15)), (x, y, z) => Math.max(from - arm(x, y, z), arm(x, y, z) - to) * o.fore);
  },
  bracers(c, o, r, m, trim, from = 1.2, to = 1.92) {
    const { arm } = measure(o, r);
    c.garment(m, 1.7, (x, y, z) => Math.max(from - arm(x, y, z), arm(x, y, z) - to) * o.fore);
    const ring = q => (x, y, z) => Math.abs(arm(x, y, z) - q) * o.fore - 1.5;
    c.garment(trim, 2.5, ring(from + 0.05)); c.garment(trim, 2.5, ring(to - 0.04));
  },
  vest(c, o, r, m, grow = 1.3, { low = 6, high = 0.94, open = 0, arm = 5 } = {}) {
    return c.garment(m, (x, y, z) => grow + (m.kind === 1 ? crease(x, y, z) * 0.6 : 0), (x, y, z) => {
      const az = Math.abs(z), v = open && x > 0 ? open * Math.max(0, (y - o.torso * 0.25) / o.torso) * 16 - az : -9;
      return Math.max(low - y, y - o.torso * high - (az > 6 ? 0 : 3), az - (o.sw - arm) - Math.max(0, (o.torso * 0.5 - y) * 0.1), v);
    });
  },
  belt(c, o, m, buckle, y = 7, half = 3) {
    const w = o.sw / 19, k = o.belly || 0;
    c.layer(m, 0).add(B.pelvis, hoop([k * 0.3, y, 0], 11 * w + k, 13.6 * w + k * 0.8, half, 0.8), { both: false });
    if (buckle) c.layer(buckle, 1).add(B.pelvis, egg([11 * w + k * 1.25, y, 0], [2, half + 1.6, half + 1.8]), { both: false });
  },
  pauldron(c, o, m, trim, size = 1, plates = 3) {
    const l = c.layer(m, 0, true), y = o.torso * 0.88, e = c.layer(trim, 0, true);
    for (let i = 0; i < plates; i++) {
      const cy = y + 3 - i * 4.6, cz = o.sw + 1.2 + i * 2.8, R = (10.4 - i * 0.7) * size * Math.sqrt(o.m);
      const shell = (x, yy, z) => Math.max(egg([0, cy, cz], [R, R * 0.82, R * 0.86])(x, yy, z), -egg([0, cy - 1.8, cz - 0.6], [R - 1.3, R * 0.82 - 1, R * 0.86 - 1])(x, yy, z), cy - 1.6 * size - yy);
      l.add(B.armR, shell);
      e.add(B.armR, (x, yy, z) => Math.max(Math.abs(egg([0, cy, cz], [R, R * 0.82, R * 0.86])(x, yy, z)) - 0.95, Math.abs(yy - cy + 1.4 * size) - 1));
    }
  },
};

// ===== Heads ==================================================================

const EYEBALL = mat("#b9aea4", "eye", 0.2);
/*
 * The shape of a face. Its colors (eyes, lips, lashes, paint) are drawn per pixel by the shader in
 * sculpt.js from the same options, which each fighter keeps under `face`.
 */
function face(c, skin, { fem = false, brows = mat("#1c1310", "fur", 0.95), jaw = 1, nose = 1, grin = 0, eyes = true } = {}) {
  const f = fem ? 0.9 : 1, s = c.layer(skin, 2.6);
  s.add(B.head, egg([-1.5, 3.6, 0], [10.2, 9, 7.9]), { both: false });
  s.add(B.head, egg([2.4, -2, 0], [6.8, 9, 6.5 * f]), { both: false });
  s.add(B.head, cone([-1, -5.2, 5.1 * f * jaw], [6.2, -9.3, 1.9 * jaw], 2.2 * jaw, 2));
  s.add(B.head, egg([7.2, -9.8, 0], [2.4, 2, 2.4 * jaw * f]), { both: false });
  s.add(B.head, egg([5.8, -1.9, 4.5], [2.4, 1.7, 2.2]));
  s.add(B.head, cone([8.3, 2.7, 1.2], [6.2, 3.1, 5], fem ? 0.6 : 1.45, fem ? 0.7 : 1.2), { melt: 1.8 });
  s.add(B.head, cone([8.8, 1.8, 0], [(fem ? 10.7 : 11.5) + 0.5 * nose, -2.7, 0], 0.85, (fem ? 0.85 : 1.25) * nose), { both: false, melt: 1.6 });
  s.add(B.head, egg([fem ? 9.7 : 10.2, -3.2, fem ? 0.9 : 1.3], [1.3, fem ? 0.75 : 1, (fem ? 0.75 : 0.95) * nose]), { melt: 0.9 });
  s.add(B.head, egg([-1.2, -0.6, 7.7], [2, 3.1, 1]), { melt: 0.8 });
  s.add(B.head, cone([9.6, -5.6 + grin * 0.2, 0], [7.8, -5.9 + grin * 1.5, 2.7 + grin], fem ? 1.25 : 0.8, 0.5), { melt: 0.8 });
  s.add(B.head, cone([9.3, -7.1, 0], [7.8, -6.7 + grin * 1.3, 2.4 + grin], fem ? 1.4 : 0.95, 0.5), { melt: 0.8 });
  s.add(B.neck, cone([-1.8, -17, 0], [-0.5, -5, 0], fem ? 4.3 : 5.9, fem ? 4.2 : 5.6), { both: false, melt: 2 });
  s.cut((x, y, z) => egg([9.6, 0.6, 3.4], [2, 1.5, 2.3])(x, y, z), 1.6);
  s.add(B.head, cone([8.9, 1.25, 1.6], [7.2, 0.85, 5.1], 0.85, 0.7), { melt: 0.7 });
  s.add(B.head, cone([8.5, -0.6, 1.9], [7.1, -0.35, 4.9], 0.6, 0.5), { melt: 0.8 });
  if (eyes) c.layer(EYEBALL).add(B.head, egg([6.75, 0.55, 3.25], [2, 1.7, 2]));
  c.layer(brows, 0.6).add(B.head, cone([8.9, 4, 1.4], [6.9, 4.9 - (fem ? 0 : 0.7), 5.4], fem ? 0.4 : 0.75, 0.35));
}
// Hair that covers the scalp behind a hairline
function scalp(c, m, { grow = 1.1, line = 5.5, sides = true } = {}) {
  c.layer(m).add(B.head, (x, y, z) => {
    const az = Math.abs(z), base = Math.max(egg([-1.6, 3.7, 0], [10.3 + grow, 9.1 + grow, 8 + grow])(x, y, z) - (noise3(x * 0.5, y * 0.16, z * 0.9) + 0.4) * 0.6);
    return Math.max(base, (x * 0.85 + (line > 90 ? -99 : 0)) - y + line - 4.6, sides ? -y - 4 - x * 0.4 : az - 3.4, x > 1 ? 2.5 - y + az * 0.2 : -9);
  }, { both: false });
}

const lathe = (points, m, seg = 28) => dress(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])).reverse(), seg), m);
function horn(points, r0, m, seg = 16) { // a tapered, curved tube
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, seg, r0, 9);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { const c = curve.getPointAt(i / seg), k = Math.max(0.04, 1 - (i / seg) ** 1.4); for (let j = 0; j <= 9; j++) { const q = i * 10 + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(k).add(c); p.setXYZ(q, v.x, v.y, v.z); } }
  g.computeVertexNormals();
  return dress(g, m);
}

// ===== The fighters ============================================================
/*
 * Each entry gives body sizes and up to four functions:
 *   body(clay, o, rest)  clothes and armor       head(clay)  its shape; `face` holds its colors
 *   props(add)           solid pieces: hats, horns   cloth    hanging fabric, hair, scarves
 */
const steel = mat("#7f8791", "metal", 0.36, 0.95), iron = mat("#4a4c52", "metal", 0.5, 0.9), gold = mat("#c08a35", "metal", 0.34, 1), dark = mat("#1b1718", "leather", 0.6), brown = mat("#4a2d1e", "leather", 0.62);

export const DESIGNS = [
  { // Cyber-Ronin: straw hat, half mask, one machine eye and a machine arm
    torso: 52, neck: 17, arm: 27, fore: 26, thigh: 41, shin: 41, sw: 19, hw: 8, m: 1.06, second: "#ff3a22",
    skin: mat("#b98564", "skin", 0.55), glow: "#ff5a45", weapon: "katana", face: { iris: "#8a2f1c", stubble: 0.5 },
    body(c, o, r) {
      const navy = mat("#232c40"), red = mat("#8e1c18");
      kit.pants(c, o, r, navy, 5.5, 1.9); kit.sandals(c, o, r, brown, mat("#8a7f70"));
      kit.vest(c, o, r, mat("#2c3448"), 1.7, { open: 1, arm: 3 });
      kit.belt(c, o, red, null, 8, 4.4); kit.belt(c, o, dark, steel, 4, 1.6);
      kit.pauldron(c, o, mat("#6d1a17", "metal", 0.42, 0.75), gold, 1, 3);
      kit.bracers(c, o, r, steel, mat("#ff3a22", "glow", 0.4, 0, 1.1), 1.1, 1.95);
    },
    head(c) {
      face(c, this.skin, this.face);
      const plate = mat("#59606b", "metal", 0.4, 0.9);
      c.garment(plate, 0.9, (x, y, z) => Math.max(y + 2.6 + (x > 9 ? 0.6 : 0), -y - 11.8, -x - 1, Math.abs(z) - 20));
      // A demon's jaw: tusks and a row of teeth
      const teeth = c.layer(mat("#c9b893", "bone", 0.55), 0);
      teeth.add(B.head, cone([10.2, -8.2, 3], [11.3, -3.9, 3.5], 0.85, 0.12));
      for (const z of [0.6, 1.75]) teeth.add(B.head, cone([11, -5.2, z], [11.3, -6.9, z], 0.55, 0.16)).add(B.head, cone([10.6, -8.6, z], [11.1, -7.1, z], 0.5, 0.16));
      scalp(c, mat("#15110f", "fur"), { grow: 0.4 });
    },
    props(add) {
      add("head", lathe([[0, 17], [7, 13.6], [16, 8.6], [26, 3.8], [31.5, 2], [31, 1.1], [16, 7], [6, 11.5], [0, 14]], mat("#8a744c", "straw", 0.9)), { x: -1, y: 1.6, rz: 0.08 });
      add("pelvis", dress(new THREE.CapsuleGeometry(1.7, 58, 4, 10), mat("#2a0d0d", "metal", 0.3, 0.5)), { x: -16, y: 2, z: -14, rz: 1.15 });
    },
    cloth: [
      { at: "neck", x: -5, y: 0, z: 4, n: 11, step: 7.5, wide: 6.5, color: mat("#8e1c18"), float: 1 },
      { at: "pelvis", x: 9, y: 4, z: 0, n: 7, step: 7, wide: 9, color: mat("#2c3448"), side: 1 },
      { at: "pelvis", x: -9, y: 4, z: 0, n: 7, step: 7, wide: 11, color: mat("#2c3448"), side: -1 },
    ],
  },
  { // Shadow Alchemist: hooded sorceress in ritual robes
    torso: 53, neck: 17, arm: 27, fore: 27, thigh: 42, shin: 42, sw: 16.5, hw: 8, m: 0.92, fem: true, second: "#5fe39a",
    skin: mat("#a3988c", "skin", 0.5), glow: "#5fe39a", weapon: "scythe",
    face: { fem: true, iris: "#3f9468", lips: "#33403a", ink: "#14241d", paint: "float w=1.-smoothstep(.0,1.,(-p.y-.9)/6.2); if(p.x>4.) ink=max(line(az-3.2,.12+.5*w)*step(p.y,-.7)*step(-7.2,p.y),line(p.z,.36)*max(smoothstep(4.4,4.9,p.y),smoothstep(-8.,-8.4,p.y)));" },
    body(c, o, r) {
      const robe = mat("#17342a"), inner = mat("#0d1714");
      kit.pants(c, o, r, inner, 1.5, 1.9); kit.boots(c, o, r, dark, dark);
      kit.vest(c, o, r, robe, 2.2, { low: 2, arm: 1, high: 1.02 });
      const { arm } = measure(o, r);
      c.garment(robe, (x, y, z) => 1.8 + Math.max(0, arm(x, y, z) - 0.9) * 3.4, (x, y, z) => Math.max(-0.15 - arm(x, y, z), arm(x, y, z) - 1.62) * 27);
      kit.bracers(c, o, r, gold, gold, 1.68, 1.95);
      kit.belt(c, o, brown, gold, 7, 3);
      c.garment(gold, 3, (x, y, z) => hyp(Math.abs(z) - 4.5, (y - 42) * 0.8 + x * 0.1) - 3.4 + (x < 3 ? 9 : 0));
      const vial = c.layer(mat("#58e09a", "glow", 0.1, 0, 0.5), 0, true);
      vial.add(B.pelvis, cone([9.5, 3, 7], [10, -4, 7.6], 1.8)).add(B.pelvis, cone([5.5, 3, 11.4], [5.8, -3, 12], 1.7));
      kit.pauldron(c, o, mat("#1f4537", "leather", 0.5), gold, 0.95, 2);
    },
    head(c) {
      face(c, this.skin, this.face);
      const hood = c.layer(mat("#17342a"), 0);
      hood.add(B.head, (x, y, z) => {
        const o1 = egg([-3, 2, 0], [16.6, 17, 14.6])(x, y, z) - noise3(x * 0.22, y * 0.2, z * 0.22) * 1.1, i1 = egg([-1.4, 0.6, 0], [15.2, 15.4, 13])(x, y, z);
        return Math.max(smooth(o1, egg([-13, 9, 0], [7, 7, 5])(x, y, z), 6), -i1, x - 8 + Math.abs(y) * 0.2, -15 - y);
      }, { both: false });
      hood.add(B.neck, (x, y, z) => Math.max(egg([-2, -17, 0], [12, 8, 15])(x, y, z), -egg([-1, -13, 0], [7.4, 9, 8])(x, y, z)), { both: false });
    },
    cloth: [
      { at: "pelvis", x: 8, y: 4, z: 0, n: 11, step: 7.4, wide: 10, color: mat("#17342a"), side: 1, trim: gold },
      { at: "pelvis", x: -8, y: 5, z: 0, n: 12, step: 7.4, wide: 17, color: mat("#17342a"), side: -1 },
      { at: "pelvis", x: -1, y: 5, z: 11, n: 11, step: 7.2, wide: 8, color: mat("#122a22"), side: 0, turn: 1 },
      { at: "pelvis", x: -1, y: 5, z: -11, n: 11, step: 7.2, wide: 8, color: mat("#122a22"), side: 0, turn: 1 },
    ],
  },
  { // Lava Golem: a mountain with a pulse
    torso: 64, neck: 14, arm: 38, fore: 40, thigh: 39, shin: 37, sw: 32, hw: 14, m: 1.72, lava: true, second: "#ff5a12", handSize: 2.7,
    skin: mat("#4b3f3a", "lava", 0.92), glow: "#ff8a35", weapon: "maul",
    body(c, o, r) {
      const rock = mat("#3a312e", "lava", 0.95), s = c.layer(rock, 1, true);
      const y = o.torso * 0.88;
      s.add(B.armR, egg([-1, y + 5, o.sw + 2], [15, 11, 13])).add(B.armR, egg([-6, y + 12, o.sw - 1], [6, 9, 6], [-0.4, 1, 0.3])).add(B.armR, egg([4, y + 11, o.sw + 6], [5, 8, 5], [0.3, 1, 0.5]));
      s.add(B.foreR, egg(add(r.el, r.armD, o.fore * 0.55), [12.5, o.fore * 0.5, 12], r.armD));
      s.add(B.shinR, egg(add(r.kn, r.legD, o.shin * 0.45), [11, o.shin * 0.5, 10.5], r.legD)).add(B.shinR, egg([r.kn[0] + 6, r.kn[1], r.kn[2]], [6, 7, 7]));
      s.add(B.footR, block([r.an[0] + 3, r.an[1] - 4, r.an[2]], [14, 6, 10], 3));
      const spikes = c.layer(rock, 1.5, true);
      for (const [a, h, z] of [[0.98, 17, 5], [0.78, 21, 9], [0.56, 16, 5], [0.36, 11, 8]]) spikes.add(B.chest, cone([-9, o.torso * a, z], [-13 - h, o.torso * a + h * 0.8, z * 1.5], 6, 0.6));
      kit.belt(c, o, iron, iron, 4, 3.4);
    },
    head(c) {
      const s = c.layer(this.skin, 1.6);
      s.add(B.head, egg([-1, 2, 0], [12, 10.5, 10.5]), { both: false }).add(B.head, block([5, -8, 0], [8.5, 5.4, 9], 2.4), { both: false });
      s.add(B.head, cone([10, 4.6, 0], [5.5, 5.6, 8.6], 3.2, 2.6)).add(B.head, egg([11, -1, 0], [2.6, 3.4, 2.6]), { both: false });
      s.add(B.neck, cone([-3, -16, 0], [-1, -5, 0], 13, 10), { both: false });
      s.cut((x, y, z, w) => egg([11.5, 1.2, 4.2], [3.4, 1.9, 2.9])(x, y, Math.abs(z)), 1);
      s.cut((x, y, z) => block([14, -6.2, 0], [5, 0.7, 6.2], 0.5)(x, y, z), 0.8);
      c.layer(mat("#ff9a3a", "glow", 0.3, 0, 1.8)).add(B.head, egg([8.4, 1.2, 4.2], [2, 1.4, 2.1])).add(B.head, block([9.4, -6.2, 0], [2, 0.8, 5.6], 0.4), { both: false });
      const j = c.layer(mat("#2c2523", "lava", 0.95), 0.8);
      for (const [x, z, h] of [[-2, 5, 11], [-6, 2, 14], [4, 7, 7]]) j.add(B.head, cone([x, 8, z], [x - 7, 9 + h, z * 1.7], 3.6, 0.5));
      return null;
    },
    cloth: [{ at: "pelvis", x: 11, y: 2, z: 0, n: 6, step: 7, wide: 13, color: mat("#33221c", "leather"), side: 1 }, { at: "pelvis", x: -11, y: 2, z: 0, n: 6, step: 7, wide: 15, color: mat("#33221c", "leather"), side: -1 }],
  },
  { // Void Acrobat: fox-masked, wrapped for climbing
    torso: 47, neck: 17, arm: 25, fore: 25, thigh: 43, shin: 43, sw: 15.5, hw: 7.6, m: 0.94, fem: true, second: "#b98cff",
    skin: mat("#c79a7c", "skin", 0.5), glow: "#b98cff", weapon: "crescents",
    face: { fem: true, eyes: false, lips: "#96504a", ink: "#8e1c18", inkOn: 9, paint: "ink=max(max(line(p.z,.7)*step(3.5,p.y),line(p.y-4.4-az*.35,.5)*step(1.8,az)*step(az,5.6)*step(p.y,9.)),max(line(az-5.8-(p.y-11.)*.15,1.)*step(11.,p.y)*step(1.,p.x),max(max(line(p.y+1.6,.24),line(p.y+.3,.2))*step(3.,az),smoothstep(14.4,14.8,p.x))));" },
    body(c, o, r) {
      const suit = mat("#2b2140", "leather", 0.55), wrap = mat("#a79a87");
      const { leg, arm } = measure(o, r);
      c.garment(suit, 0.9, (x, y, z) => Math.max(y - o.torso * 0.98, (leg(x, y, z) - 1.35) * 43, arm(x, y, z) > 0.12 && arm(x, y, z) < 50 && Math.abs(z) > o.sw - 1 ? (arm(x, y, z) - 0.12) * 25 : -9));
      kit.vest(c, o, r, mat("#3f2f5e", "leather", 0.5), 2, { low: 16, high: 0.86, arm: 3 });
      kit.wraps(c, o, r, wrap, 0.95, 2.1); kit.sandals(c, o, r, dark, wrap);
      kit.belt(c, o, mat("#6d43a8"), null, 8, 3.6); kit.belt(c, o, dark, steel, 4.4, 1.5);
      c.garment(mat("#6d43a8"), 2, (x, y, z) => Math.abs((leg(x, y, z) - 0.5) * 43) - 1.8);
      kit.pauldron(c, o, iron, mat("#6d43a8", "metal", 0.4, 0.7), 0.8, 2);
    },
    head(c) {
      const white = mat("#cfc5b4", "bone", 0.55), slit = mat("#b48ae6", "glow", 0.2, 0, 0.9);
      face(c, this.skin, this.face);
      const f = c.layer(white, 2);
      f.add(B.head, (x, y, z) => Math.max(egg([2.6, 1.6, 0], [9.4, 9, 8.2])(x, y, z), -egg([0.5, 0.5, 0], [9.2, 9.6, 7.8])(x, y, z), 1.6 - x, -4.6 - y + Math.abs(z) * 0.4), { both: false });
      f.add(B.head, cone([10, -1, 0], [15, -3.4, 0], 3, 1.1), { both: false, melt: 3 });
      f.add(B.head, cone([3.6, 8.4, 5], [1.6, 20, 7.6], 3.4, 0.5), { melt: 1.2 });
      f.cut((x, y, z) => egg([11, 1.8, 4.2], [3.4, 0.95, 2.5], [0, 1, -0.35])(x, y, Math.abs(z)), 0.4);
      c.layer(slit).add(B.head, egg([8.4, 1.8, 4], [1.2, 1.1, 2.4]));
      scalp(c, mat("#17111c", "fur"), { grow: 1.4 });
    },
    cloth: [
      { at: "head", x: -10, y: 5, z: 0, n: 14, step: 6.6, wide: 3.6, thick: 3, color: mat("#1d1523", "fur"), float: 0.35, taper: 0.7 },
      { at: "pelvis", x: -8, y: 7, z: 6, n: 9, step: 6.5, wide: 4.5, color: mat("#6d43a8"), float: 0.5 },
      { at: "pelvis", x: 8, y: 5, z: 0, n: 6, step: 6.5, wide: 6, color: mat("#3f2f5e"), side: 1 },
    ],
  },
  { // Frost Huntress: antler crown, fur mantle, ice glaive
    torso: 53, neck: 17, arm: 28, fore: 27, thigh: 43, shin: 43, sw: 17.5, hw: 8.2, m: 1.06, fem: true, second: "#9fdcff",
    skin: mat("#c9b2a6", "skin", 0.45), glow: "#9be4ff", weapon: "ice",
    face: { fem: true, iris: "#6fa3bd", lips: "#97605c", brows: mat("#a39c90", "fur", 0.95), ink: "#2f6486", paint: "if(p.x>3.) ink=line(p.y+1.5+az*.06,.62-.05*az)*smoothstep(1.5,1.8,az)*smoothstep(7.4,6.4,az)*.9;" },
    body(c, o, r) {
      const hide = mat("#6b5a4c", "leather", 0.75), bone = mat("#b9ab93", "bone", 0.6), white = mat("#c2bfb8", "fur", 0.95);
      kit.pants(c, o, r, mat("#4a4039", "leather"), 1, 1.6); kit.boots(c, o, r, hide, dark, 1.3);
      const { leg } = measure(o, r);
      c.garment(white, (x, y, z) => 3.6 + noise3(x * 0.8, y * 0.3, z * 0.8) * 1.1, (x, y, z) => Math.abs((leg(x, y, z) - 1.32) * o.shin) - 3.4);
      kit.vest(c, o, r, hide, 1.8, { low: 4, high: 0.9, arm: 3 });
      const rib = c.layer(bone, 0.6);
      for (let i = 0; i < 4; i++) rib.add(B.chest, cone([11.5 - i * 0.6, 37 - i * 5.6, 1], [5, 40 - i * 5.8, 12 - i * 0.7], 1.25, 0.6));
      kit.bracers(c, o, r, hide, bone); kit.belt(c, o, dark, bone, 6, 3);
      c.layer(white, 4).add(B.chest, (x, y, z) => egg([-2, 48, 9], [11, 7, 14], [0, 1, 0.35])(x, y, z) - noise3(x * 0.7, y * 0.28, z * 0.7) * 1.7);
    },
    head(c) {
      face(c, this.skin, this.face);
      scalp(c, mat("#cbc6bb", "fur"), { grow: 1.5 });
      c.layer(mat("#a88f5e", "metal", 0.35, 0.9)).add(B.head, (x, y, z) => Math.max(Math.abs(egg([-1.5, 3.6, 0], [12.2, 11, 9.9])(x, y, z)) - 0.5, Math.abs(y - 7 + x * 0.12) - 1.1), { both: false });
    },
    props(add) {
      const ice = mat("#a9dcf2", "ice", 0.12, 0.1, 0.25);
      for (const s of [1, -1]) {
        add("head", horn([[0, 8, 7 * s], [-4, 17, 13 * s], [-5, 27, 14 * s], [1, 38, 17 * s]], 1.9, ice));
        add("head", horn([[-4, 17, 13 * s], [4, 22, 18 * s], [9, 29, 19 * s]], 1.3, ice));
        add("head", horn([[-5, 26, 14 * s], [-13, 32, 17 * s], [-16, 40, 16 * s]], 1.2, ice));
      }
    },
    cloth: [
      { at: "head", x: -8, y: -1, z: 5, n: 9, step: 6, wide: 2.8, thick: 2.4, color: mat("#cbc6bb", "fur"), taper: 0.5 },
      { at: "head", x: -8, y: -1, z: -5, n: 9, step: 6, wide: 2.8, thick: 2.4, color: mat("#cbc6bb", "fur"), taper: 0.5 },
      { at: "pelvis", x: 9, y: 3, z: 0, n: 8, step: 7, wide: 9, color: mat("#6b5a4c", "leather"), side: 1 },
      { at: "chest", x: -9, y: 18, z: 0, n: 12, step: 7.4, wide: 16, thick: 1.4, color: mat("#8f8a82", "fur"), side: -1 },
    ],
  },
  { // Gallows Jester: a hangman's fool in mustard and teal
    torso: 51, neck: 17, arm: 28, fore: 28, thigh: 43, shin: 43, sw: 17, hw: 7.4, m: 0.86, second: "#b98a26",
    skin: mat("#d8d0c2", "skin", 0.6), glow: "#ffc94a", weapon: "marotte",
    face: { iris: "#a8802c", lips: "#7d1a1d", grin: 0.75, nose: 1.35, jaw: 0.86, brows: mat("#171013", "fur", 0.95), ink: "#1b1316", paint: "if(p.x>3.) ink=1.-smoothstep(.94,1.02,abs(az-3.3)/1.45+abs(p.y-.4)/5.4); blush=smoothstep(10.9,11.6,p.x)*step(p.y,-1.)*step(-4.4,p.y);" },
    body(c, o, r) {
      const suit = mat("#14504f", "motley", 0.75), must = mat("#a87a20");
      const { leg, arm } = measure(o, r);
      c.garment(suit, (x, y, z) => 1.5 + noise3(x * 0.2, y * 0.16, z * 0.2) * 0.8, (x, y, z) => Math.max((leg(x, y, z) - 1.7) * 43, y - o.torso * 0.98, Math.abs(z) > o.sw && arm(x, y, z) < 50 ? (arm(x, y, z) - 1.8) * 28 : -9));
      kit.boots(c, o, r, mat("#3a1c1c", "leather", 0.5), dark, 1.6);
      const curl = c.layer(mat("#3a1c1c", "leather", 0.5), 2);
      curl.add(B.footR, cone([r.an[0] + 11, r.an[1] - 5, r.an[2] + 1], [r.an[0] + 18, r.an[1] - 1, r.an[2] + 1], 3, 1.6)).add(B.footR, cone([r.an[0] + 18, r.an[1] - 1, r.an[2] + 1], [r.an[0] + 16.5, r.an[1] + 4, r.an[2] + 1], 1.6, 1.1));
      c.layer(gold).add(B.footR, egg([r.an[0] + 16.3, r.an[1] + 6, r.an[2] + 1], [2, 2, 2])).add(B.chest, egg([10.6, 20, 0], [1.5, 1.5, 1.5]), { both: false }).add(B.chest, egg([12, 28, 0], [1.5, 1.5, 1.5]), { both: false }).add(B.chest, egg([12, 36, 0], [1.5, 1.5, 1.5]), { both: false });
      const ruff = (y, R, cx, k) => (x, yy, z) => { const a = Math.atan2(z, x - cx), d = hyp(x - cx, z); return Math.max(Math.abs(yy - y - Math.sin(a * 14) * 1.5) - 1, d - R - Math.sin(a * 14 + 1) * 0.8); };
      c.layer(mat("#cfc4ae")).add(B.neck, ruff(52, 14.5, 0), { both: false }).add(B.neck, ruff(55, 11.5, 0), { both: false });
      kit.belt(c, o, must, gold, 7, 2.6); kit.wraps(c, o, r, mat("#3a1c1c", "leather", 0.5), 1.72, 2.1);
    },
    head(c) {
      face(c, this.skin, this.face);
      c.layer(mat("#14504f", "cloth", 0.7), 3).add(B.head, (x, y, z) => Math.max(egg([-1.8, 4, 0], [12, 10.8, 9.6])(x, y, z), x * 0.75 - y + 1.2, -y - 7), { both: false });
    },
    props(add) {
      const teal = mat("#14504f", "cloth", 0.7), must = mat("#a87a20", "cloth", 0.7), bell = () => dress(new THREE.SphereGeometry(2.7, 14, 10), gold);
      const arms = [[[[-2, 12, 5], [-3, 23, 14], [2, 24, 24], [5, 15, 29]], must], [[[-2, 12, -5], [-3, 23, -14], [2, 24, -24], [5, 15, -29]], teal], [[[-6, 13, 0], [-15, 22, 0], [-25, 20, 0], [-29, 9, 0]], must]];
      for (const [pts, m] of arms) { add("head", horn(pts, 5.6, m, 22)); add("head", bell(), { x: pts[3][0], y: pts[3][1] - 1.6, z: pts[3][2] }); }
    },
    cloth: [
      { at: "pelvis", x: -8, y: 6, z: 5, n: 9, step: 7.6, wide: 7, color: mat("#14504f"), side: -1, trim: gold },
      { at: "pelvis", x: -8, y: 6, z: -5, n: 9, step: 7.6, wide: 7, color: mat("#a87a20"), side: -1, trim: gold },
    ],
  },
  { // Storm Drummer: bare-chested, gold collar, living tattoos
    torso: 54, neck: 17, arm: 29, fore: 28, thigh: 43, shin: 42, sw: 21.5, hw: 8.6, m: 1.24, second: "#8fd0ff",
    skin: mat("#5a3826", "skin", 0.42), glow: "#a9c8ff", weapon: "beaters",
    face: { iris: "#5d7f9e", lips: "#5e332a", nose: 1.3, jaw: 1.08, ink: "#8fc4ff", inkGlow: 0.6, paint: "if(p.x>2.) ink=max(line(p.z,.32)*step(4.8,p.y),line(p.y+2.+az*.3,.26)*step(4.6,az));" },
    paint(x, y, z, m, o, r) {
      if (m !== this.skin) return m;
      const lit = mat("#8fc4ff", "glow", 0.4, 0, 0.7), az = Math.abs(z), { arm } = measure(o, r), t = arm(x, y, z);
      if (az > o.sw - 1 && t > 0.05 && t < 1.05 && Math.abs(((t * 4 + Math.abs(x) * 0.07) % 1) - 0.5) < 0.12) return lit;
      if (x > 3 && y > 26 && y < 46 && az < 15 && Math.abs(hyp(y - 37, az) - 7 - Math.sin(Math.atan2(y - 37, az) * 6) * 1.4) < 1) return lit;
      return m;
    },
    body(c, o, r) {
      const indigo = mat("#2b2f63"), cloth = mat("#7a5a24");
      kit.pants(c, o, r, indigo, 5, 1.7); kit.sandals(c, o, r, brown, mat("#8d7a5a"));
      kit.belt(c, o, cloth, gold, 7, 5); kit.belt(c, o, gold, null, 12.6, 0.9); kit.belt(c, o, gold, null, 1.8, 0.9);
      kit.bracers(c, o, r, gold, mat("#8fc4ff", "glow", 0.4, 0, 0.7), 1.35, 1.95);
      c.garment(gold, (x, y, z) => 1.4 + 0.7 * Math.abs(Math.sin(hyp(z, (y - 52)) * 1.2)), (x, y, z) => Math.max(hyp(z, y - 53, x * 0.5) - 13, 39 - y, y - 50.5 - Math.abs(z) * 0.12));
      const { arm } = measure(o, r);
      c.garment(gold, 1.5, (x, y, z) => Math.abs(z) < o.sw ? 9 : Math.abs(arm(x, y, z) - 0.62) * 29 - 1.8);
    },
    head(c) {
      face(c, this.skin, this.face);
      scalp(c, mat("#120d0b", "fur"), { grow: 1.2, sides: false });
      c.layer(gold).add(B.head, hoop([-1.2, -4.6, 8.4], 1.7, 0.8, 1.6, 0.4));
    },
    cloth: [
      ...[0, 5, -5].map((z, i) => ({ at: "head", x: -9 + (i ? 1 : 0), y: 8 - i, z, n: 10, step: 6, wide: 1.9, thick: 1.9, color: mat("#17100d", "fur"), float: 0.2, taper: 0.3, trim: gold })),
      { at: "pelvis", x: 10, y: 3, z: 0, n: 8, step: 7, wide: 9, color: mat("#7a5a24"), side: 1, trim: gold },
      { at: "pelvis", x: -10, y: 3, z: 0, n: 8, step: 7, wide: 11, color: mat("#2b2f63"), side: -1 },
    ],
  },
  { // Iron Ox: horned wrestler, all belly and plate
    torso: 60, neck: 14, arm: 33, fore: 32, thigh: 41, shin: 39, sw: 26, hw: 11.5, m: 1.52, belly: 7, second: "#d2542a", handSize: 1.45,
    skin: mat("#8f5f48", "skin", 0.5), glow: "#ff7a50", weapon: "axe", face: { iris: "#8a4a24", jaw: 1.3, nose: 1.4, stubble: 0.7 },
    body(c, o, r) {
      const rust = mat("#6b3a28", "metal", 0.62, 0.8);
      kit.pants(c, o, r, mat("#3b2c22", "leather", 0.8), 3, 1.7); kit.boots(c, o, r, dark, iron, 1.35);
      const { leg } = measure(o, r);
      c.garment(rust, 3.2, (x, y, z) => Math.max(Math.abs((leg(x, y, z) - 1.55) * o.shin) - 11, -x));
      kit.belt(c, o, brown, gold, 7, 6);
      kit.pauldron(c, o, rust, iron, 1.22, 3);
      const sp = c.layer(iron, 0, true), y = o.torso * 0.88;
      for (const [x, z] of [[0, 4], [7, 1], [-7, 1]]) sp.add(B.armR, cone([x, y + 9, o.sw + z], [x * 1.9, y + 24, o.sw + z + 6], 3, 0.3));
      kit.bracers(c, o, r, rust, iron, 1.1, 1.95);
      // Harness across the belly
      c.garment(brown, 1.6, (x, y, z) => Math.min(Math.abs(y - 27 - z * 0.85), Math.abs(y - 27 + z * 0.85)) - 2.4 + (y > 52 || y < 8 ? 9 : 0));
      c.layer(iron, 0.5).add(B.chest, (x, yy, z) => Math.abs(hyp(yy - 27, z) - 5) - 1.5 + Math.max(0, Math.abs(x - 17.5) - 2.4), { both: false });
    },
    head(c) {
      const rust = mat("#6b3a28", "metal", 0.55, 0.85);
      face(c, this.skin, this.face);
      c.garment(rust, 1.5, (x, y, z) => Math.max(-0.2 - y + (Math.abs(z) > 5.2 ? -8 : 0) - (Math.abs(z) < 1.3 ? 3.4 : 0), egg([10, 0.8, 3.4], [6, 1.7, 2.7])(x, y, Math.abs(z)) * -1));
      c.layer(iron, 1).add(B.head, cone([10, 5, 0], [-10, 12.6, 0], 1.6), { both: false }).add(B.head, hoop([12.6, -5.2, 0], 1.6, 2.4, 0.5, 0.4), { both: false });
      c.layer(mat("#2a1710", "fur", 0.95), 2).add(B.head, (x, y, z) => egg([6, -13, 0], [5.4, 7.4, 6.4])(x, y, z) - noise3(x * 0.8, y * 0.25, z * 0.8) * 1.4, { both: false });
    },
    props(add) {
      const h = mat("#a89a80", "bone", 0.5);
      for (const s of [1, -1]) add("head", horn([[0, 7, 8 * s], [0, 9, 22 * s], [6, 20, 31 * s], [12, 33, 27 * s]], 4.8, h, 20));
    },
    cloth: [{ at: "pelvis", x: 15, y: 1, z: 0, n: 7, step: 7, wide: 12, color: mat("#4e2c1c", "leather"), side: 1, trim: iron }, { at: "pelvis", x: -11, y: 1, z: 0, n: 7, step: 7, wide: 15, color: mat("#4e2c1c", "leather"), side: -1 }],
  },
  { // Plague Doctor: beak, brass goggles, long coat, needle cane
    torso: 53, neck: 17, arm: 28, fore: 28, thigh: 43, shin: 43, sw: 18, hw: 7.8, m: 0.95, second: "#b8d24a",
    skin: mat("#1b1718", "leather", 0.6), glow: "#c4e05a", weapon: "cane",
    body(c, o, r) {
      const coat = mat("#2a2321", "leather", 0.55), waist = mat("#5a1f22");
      const { arm } = measure(o, r);
      kit.pants(c, o, r, mat("#211d1f"), 1.4, 1.8); kit.boots(c, o, r, dark, dark, 1.25);
      kit.vest(c, o, r, waist, 1.4, { low: 3 });
      kit.vest(c, o, r, coat, 2.9, { low: 1, high: 1.04, open: 0.62, arm: 0 });
      c.garment(coat, 2.1, (x, y, z) => Math.max(-0.2 - arm(x, y, z), arm(x, y, z) - 1.72) * 28);
      c.garment(brown, 3.2, (x, y, z) => Math.abs(z) < o.sw ? 9 : Math.abs(arm(x, y, z) - 1.62) * 28 - 3);
      c.garment(brown, 3.6, (x, y, z) => Math.abs(y - 26 - z * 0.95) - 1.9 + (y > 46 || y < 4 ? 9 : 0));
      kit.belt(c, o, brown, gold, 6, 2.6);
      const v = c.layer(mat("#b8d24a", "glow", 0.12, 0, 0.35), 0);
      for (const [y, z] of [[17, -9.6], [23.5, -3], [30, 4]]) v.add(B.chest, cone([13.2, y + 2, z], [13.4, y - 4, z + 0.6], 1.5), { both: false });
      c.layer(mat("#3a302d", "leather", 0.7), 3).add(B.neck, (x, y, z) => Math.max(egg([-2, 52, 0], [13.6, 7, 17])(x, y, z), -egg([1, 57, 0], [9, 9, 10])(x, y, z)), { both: false });
    },
    head(c) {
      const leather = mat("#3a2a20", "leather", 0.5), s = c.layer(leather, 3);
      s.add(B.head, egg([-1, 2, 0], [10.6, 11, 8.8]), { both: false }).add(B.neck, cone([-1.5, -16, 0], [-0.5, -4, 0], 6.4, 7), { both: false });
      s.add(B.head, cone([6, -1, 0], [20, -7, 0], 6, 3), { both: false }).add(B.head, cone([20, -7, 0], [31, -15, 0], 3, 0.7), { both: false });
      c.layer(gold).add(B.head, (x, y, z) => { const d = hyp(y - 2.4, z - 4.6 + (x - 8) * 0.55); return Math.max(d - 3.7, 2.6 - d, Math.abs(x - 8.4 + (z - 4.6) * 0.5) - 2); });
      c.layer(mat("#a9bd55", "glow", 0.1, 0, 0.7)).add(B.head, egg([7.8, 2.4, 4.6], [1.9, 2.8, 2.8]));
      c.layer(dark, 0).add(B.head, (x, y, z) => Math.max(Math.abs(y + 3 - x * 0.05) - 0.9, egg([-1, 2, 0], [11.4, 11.8, 9.6])(x, y, z)), { both: false });
      const stitch = c.layer(gold); for (let i = 0; i < 4; i++) stitch.add(B.head, egg([13 + i * 3.6, -2.2 - i * 2.2, 2.6 - i * 0.4], [0.6, 0.6, 0.6]));
      return null;
    },
    props(add) {
      add("head", lathe([[0, 25], [8.4, 24.6], [9.2, 23], [9.4, 11], [24, 9.4], [25, 8.4], [24, 7.8], [9.8, 9], [0, 9]], mat("#191416", "leather", 0.6)), { x: -1.5, rz: 0.06 });
      add("head", lathe([[9.6, 14], [9.9, 14], [9.9, 11], [9.6, 11]], mat("#5a1f22")), { x: -1.5, rz: 0.06 });
    },
    cloth: [
      { at: "pelvis", x: -9, y: 5, z: 6, n: 11, step: 7.4, wide: 10, color: mat("#2a2321", "leather", 0.55), side: -1, trim: brown },
      { at: "pelvis", x: -9, y: 5, z: -6, n: 11, step: 7.4, wide: 10, color: mat("#2a2321", "leather", 0.55), side: -1, trim: brown },
      { at: "pelvis", x: 1, y: 5, z: 12.5, n: 10, step: 7.4, wide: 9, color: mat("#2a2321", "leather", 0.55), side: 0, turn: 1, trim: brown },
      { at: "pelvis", x: 1, y: 5, z: -12.5, n: 10, step: 7.4, wide: 9, color: mat("#2a2321", "leather", 0.55), side: 0, turn: 1, trim: brown },
    ],
  },
  { // Flame Dancer: silk, gold and burning hands
    torso: 50, neck: 17, arm: 26, fore: 26, thigh: 44, shin: 43, sw: 16, hw: 8, m: 1, fem: true, second: "#ffb03a",
    skin: mat("#8a5638", "skin", 0.45), glow: "#ffa23a", weapon: "glaive",
    face: { fem: true, iris: "#a5682a", lips: "#8a2f26", ink: "#1a0d0a", dot: "#ff9a2a", paint: "float wing=max(0.,az-4.2); if(p.x>3.) ink=line(p.y-.75-wing*.42,max(.05,.95-wing*.34))*smoothstep(1.3,1.7,az)*smoothstep(7.4,6.8,az)*.92; blush=step(8.,p.x)*(1.-smoothstep(.5,.62,length(p.yz-vec2(5.6,0.))));" },
    body(c, o, r) {
      const red = mat("#8c2413", "cloth", 0.6), deep = mat("#4d140f", "cloth", 0.7);
      const { arm } = measure(o, r);
      kit.pants(c, o, r, red, 5.6, 1.86); kit.sandals(c, o, r, brown, gold);
      kit.vest(c, o, r, deep, 1.4, { low: 5, high: 0.98, arm: 2 });
      kit.vest(c, o, r, red, 2.2, { low: 21, high: 0.84, open: 0.3 });
      c.garment(gold, 2.9, (x, y, z) => Math.max(Math.abs(y - 21.5 + Math.abs(z) * 0.25) - 1.5, Math.abs(z) - 13));
      c.garment(gold, 1.6, (x, y, z) => Math.max(hyp(z, y - 50, x * 0.4) - 9, 42 - y, y - 48));
      c.garment(gold, 1.5, (x, y, z) => Math.abs(z) < o.sw ? 9 : Math.min(Math.abs(arm(x, y, z) - 0.55), Math.abs(arm(x, y, z) - 0.7)) * 26 - 1.1);
      kit.bracers(c, o, r, gold, mat("#8c2413", "metal", 0.4, 0.6), 1.3, 1.9);
      kit.belt(c, o, gold, mat("#ff7a1a", "glow", 0.2, 0, 2), 7, 2.6); kit.belt(c, o, deep, null, 2.6, 2);
      kit.pauldron(c, o, gold, mat("#8c2413", "metal", 0.4, 0.6), 0.86, 2);
    },
    head(c) {
      const hair = mat("#1a0f0c", "fur", 0.85);
      face(c, this.skin, this.face);
      scalp(c, hair, { grow: 1.5 });
      c.layer(hair, 2).add(B.head, (x, y, z) => egg([-7, 15, 0], [6.4, 6, 6.4])(x, y, z) - noise3(x * 0.3, y, z * 0.3) * 0.5, { both: false });
      c.layer(gold, 0.6).add(B.head, (x, y, z) => Math.max(Math.abs(egg([-1.5, 3.6, 0], [12.4, 11.2, 10])(x, y, z)) - 0.5, Math.abs(y - 7.4 + x * 0.1) - 0.9), { both: false }).add(B.head, cone([10.4, 7, 0], [9.8, 14, 0], 1.7, 0.5), { both: false }).add(B.head, cone([9.6, 7, 3], [8.6, 12, 5], 1.2, 0.4)).add(B.head, hoop([-1.2, -5, 8.4], 1.5, 0.7, 2.2, 0.4)).add(B.head, hoop([-7, 11, 0], 6, 6, 1, 0.4), { both: false });
    },
    cloth: [
      { at: "pelvis", x: 8, y: 4, z: 0, n: 9, step: 7.4, wide: 8, color: mat("#8c2413", "cloth", 0.6), side: 1, trim: gold },
      { at: "pelvis", x: -8, y: 4, z: 0, n: 10, step: 7.4, wide: 12, color: mat("#8c2413", "cloth", 0.6), side: -1, trim: gold },
      { at: "chest", x: -7, y: 18, z: 10, n: 11, step: 7, wide: 5, color: mat("#c9641c", "cloth", 0.6), float: 0.8 },
      { at: "chest", x: -7, y: 18, z: -10, n: 11, step: 7, wide: 5, color: mat("#c9641c", "cloth", 0.6), float: 0.8 },
    ],
  },
  { // God of Thunder: bare arms, a wolf's pelt and a braided copper beard
    torso: 57, neck: 14, arm: 31, fore: 30, thigh: 44, shin: 43, sw: 23.5, hw: 10, m: 1.4, second: "#6fd0ff",
    skin: mat("#a9775a", "skin", 0.48), glow: "#8fdcff", weapon: "stormaxe",
    face: { iris: "#7fd8ff", brows: mat("#6b2f16", "fur", 0.95), jaw: 1.15, nose: 1.25, ink: "#7fd6ff", inkGlow: 0.7, paint: "if(p.x>2.) ink=max(line(p.z-3.4-(p.y)*.12,.3)*step(-4.,p.y)*step(p.y,-.8),line(p.z-3.4-(p.y)*.12,.3)*step(4.6,p.y)*step(p.y,8.4));" },
    paint(x, y, z, m, o, r) { // knotwork and lightning cut into both arms
      if (m !== this.skin) return m;
      const lit = mat("#7fd6ff", "glow", 0.4, 0, 0.8), az = Math.abs(z), t = measure(o, r).arm(x, y, z);
      if (az < o.sw - 1 || t < 0.3 || t > 1.1) return m;
      const s = (t * 5) % 1, bolt = Math.abs(x - (s < 0.5 ? s * 9 - 2 : (1 - s) * 9 - 2)); // a zigzag down the outside
      return bolt < 0.62 || Math.abs(t - 0.36) < 0.022 || Math.abs(t - 0.98) < 0.022 ? lit : m;
    },
    body(c, o, r) {
      const hide = mat("#3a2a20", "leather", 0.75), blue = mat("#1d2a44", "cloth", 0.8), pelt = mat("#5d5650", "fur", 0.95), ring = mat("#8b7a58", "metal", 0.4, 0.8);
      const { leg } = measure(o, r);
      kit.pants(c, o, r, blue, 3.4, 1.3); kit.boots(c, o, r, hide, dark, 1.34);
      c.garment(pelt, (x, y, z) => 6.4 + noise3(x * 0.7, y * 0.25, z * 0.7) * 2, (x, y, z) => Math.abs(leg(x, y, z) - 1.3) * o.shin - 4.6);
      c.garment(ring, 2.4, (x, y, z) => Math.min(Math.abs(leg(x, y, z) - 1.52), Math.abs(leg(x, y, z) - 1.72)) * o.shin - 1.2); // fur at the boot tops
      kit.vest(c, o, r, hide, 1.6, { low: 3, high: 0.9, open: 0.5, arm: 3 });
      c.garment(ring, 2.3, (x, y, z) => Math.max(Math.abs(z) - 13, Math.min(...[16, 24, 32].map(q => Math.abs(y - q - Math.abs(z) * 0.18))) - 1, 2 - x)); // bronze ribs across the leather
      kit.belt(c, o, hide, ring, 7, 5); kit.belt(c, o, ring, null, 12.4, 0.9); kit.belt(c, o, ring, null, 1.6, 0.9);
      kit.bracers(c, o, r, hide, ring, 1.24, 1.94);
      c.garment(ring, 1.8, (x, y, z) => Math.abs(z) < o.sw ? 9 : Math.abs(measure(o, r).arm(x, y, z) - 0.24) * o.arm - 1.6);
      const f = c.layer(pelt, 4), T = o.torso, shag = g => (x, y, z) => g(x, y, z) - noise3(x * 0.55, y * 0.18, z * 0.55) * 2.6; // the wolf over his shoulders
      f.add(B.chest, shag(egg([-3, T * 0.97, 15], [12.5, 9.5, 15.5], [0, 0.4, 1])));
      f.add(B.chest, shag(egg([-10, T * 0.76, 0], [8, 19, 18])), { both: false });
      f.add(B.chest, shag(cone([6, T * 0.98, 14], [14.5, T * 0.66, 9], 6, 3.4)));
    },
    head(c) {
      const hair = mat("#8a3f1c", "fur", 0.9), hb = mat("#9a4a22", "fur", 0.95);
      face(c, this.skin, this.face);
      scalp(c, hair, { grow: 1.8, line: 5.2 });
      const b = c.layer(hb, 2.4), wild = g => (x, y, z) => g(x, y, z) - noise3(x * 0.8, y * 0.22, z * 0.9) * 1.3;
      b.add(B.head, wild(egg([5.4, -11.4, 0], [5, 5.8, 5.6])), { both: false }).add(B.head, wild(cone([1.2, -4, 6.6], [4.6, -10, 4.4], 1.5, 2.6)));
      b.add(B.head, cone([10, -4.7, 0.5], [7.6, -8.4, 4.8], 1.25, 0.8), { melt: 1 }); // moustache
      b.add(B.head, wild(cone([7, -14, 0], [7.4, -22, 0], 3.6, 1.7)), { both: false });
      c.layer(gold).add(B.head, hoop([7.4, -20.4, 0], 2.3, 2.3, 1.2, 0.5), { both: false });
      const iron2 = mat("#8d9aa8", "metal", 0.35, 0.85);
      c.layer(iron2, 0.6).add(B.head, (x, y, z) => Math.max(Math.abs(egg([-1.5, 3.6, 0], [12.3, 11.4, 10.2])(x, y, z)) - 0.55, Math.abs(y - 7 + x * 0.08) - 1.3), { both: false }).add(B.head, cone([10.6, 5.6, 0], [10.2, 11.6, 0], 1.9, 0.9), { both: false });
      c.layer(mat("#7fd6ff", "glow", 0.3, 0, 1.1)).add(B.head, egg([11.8, 8, 0], [0.9, 1.7, 1.2]), { both: false });
    },
    cloth: [
      ...[6.4, -6.4].map(z => ({ at: "head", x: 1, y: -2, z, n: 7, step: 5, wide: 1.9, thick: 1.9, color: mat("#8a3f1c", "fur"), float: 0.1, taper: 0.4, trim: gold })), // braids in front of the ears
      ...[0, 4.6, -4.6].map((z, i) => ({ at: "head", x: -9.5, y: 3 - i, z, n: 8, step: 5, wide: 4, thick: 2.4, color: mat("#8a3f1c", "fur"), float: 0.12, taper: 0.4 })),
      { at: "pelvis", x: 12, y: 3, z: 0, n: 7, step: 7.4, wide: 9, color: mat("#1d2a44"), side: 1, trim: gold },
      { at: "pelvis", x: -11, y: 4, z: 0, n: 8, step: 7.4, wide: 15, color: mat("#5d5650", "fur"), side: -1 },
    ],
  },
  { // Keeper of the Gate: a gate guard's plate in winter blue and bright steel, white fur at the neck, and a helm that has turned a few blades
    torso: 55, neck: 16, arm: 29, fore: 28, thigh: 44, shin: 43, sw: 21.5, hw: 9.2, m: 1.2, second: "#8cc4ff",
    skin: mat("#a87d62", "skin", 0.5), glow: "#74b4ff", weapon: "thunderhammer",
    face: { iris: "#5f8fc4", brows: mat("#4a3a2a", "fur", 0.95), jaw: 1.2, nose: 1.05, stubble: 0.8, ink: "#6b3a30", paint: "if(p.x>3.) ink=line(p.z-2.6-(p.y+1.)*.3,.24)*step(-5.,p.y)*step(p.y,-1.)*.8;" },
    body(c, o, r) {
      const cloth = mat("#1b3468", "cloth", 0.8), plate = mat("#2c5cae", "metal", 0.5, 0.65), steel = mat("#b9c6d6", "metal", 0.36, 0.85), strap = mat("#20242e", "leather", 0.65);
      const { leg, arm } = measure(o, r), T = o.torso;
      kit.pants(c, o, r, cloth, 2.4, 1.14); kit.boots(c, o, r, strap, dark, 1.22);
      c.garment(plate, (x, y, z) => 3.6 + Math.max(0, x) * 0.12, (x, y, z) => Math.max(Math.abs((leg(x, y, z) - 1.46) * o.shin) - 14, -x - 2)); c.garment(steel, 5.4, (x, y, z) => Math.max(Math.min(Math.abs(leg(x, y, z) - 1.14), Math.abs(leg(x, y, z) - 1.77)) * o.shin - 1.2, -x - 2)); c.garment(plate, 6.6, (x, y, z) => Math.max(Math.abs(leg(x, y, z) - 1.0) * 43 - 5, 2 - x)); // greaves
      c.garment(cloth, 1.3, (x, y, z) => Math.max(-0.2 - arm(x, y, z), arm(x, y, z) - 1.2) * 28); // quilted sleeves
      kit.vest(c, o, r, cloth, 1.4, { low: 2, arm: 0 });
      c.garment(plate, (x, y, z) => 3.1 + Math.max(0, 1.4 - Math.abs(z) * 0.22) * (x > 0 ? 1 : 0), (x, y, z) => Math.max(T * 0.42 - y - Math.max(0, 5 - Math.abs(z)) * 0.7, y - T * 0.93, Math.abs(z) - o.sw + 4.5)); // breastplate with a keel
      c.garment(steel, 3.7, (x, y, z) => Math.max(Math.abs(y - T * 0.43 + Math.max(0, 5 - Math.abs(z)) * 0.7) - 1.1, Math.abs(z) - o.sw + 5));
      for (const q of [13, 18.5]) c.garment(plate, 2.6 - (q > 14 ? 0.3 : 0), (x, y, z) => Math.abs(y - q) - 2.1); // belly lames
      c.garment(strap, 4.3, (x, y, z) => Math.abs(y - T * 0.62 - z * 0.75) - 1.9 + (y > T * 0.94 || y < 12 ? 9 : 0)); // the strap the shield hangs from
      kit.belt(c, o, strap, steel, 6, 3.4); kit.pauldron(c, o, plate, steel, 1.12, 3); kit.bracers(c, o, r, plate, steel, 1.16, 1.94);
      c.layer(plate, 2).add(B.neck, (x, y, z) => Math.max(egg([-0.5, T, 0], [9.4, 5.5, 10.4])(x, y, z), -egg([1, T + 4, 0], [7.4, 7, 7.6])(x, y, z)), { both: false });
      c.layer(mat("#cfd8e2", "fur", 0.95), 3).add(B.neck, (x, y, z) => Math.max(egg([-3, T - 1.5, 0], [12.5, 5.6, 17])(x, y, z), -egg([2, T + 3, 0], [8, 9, 8.4])(x, y, z), x - 5), { both: false }); // wolf's fur over the shoulders
    },
    head(c) {
      const plate = mat("#2c5cae", "metal", 0.45, 0.7), steel = mat("#b9c6d6", "metal", 0.34, 0.85);
      face(c, this.skin, this.face); scalp(c, mat("#3a2c20", "fur", 0.95), { grow: 0.7 });
      const shell = (x, y, z) => egg([-1.6, 3.8, 0], [12, 11, 9.8])(x, y, z), inside = (x, y, z) => -egg([-1.6, 3.4, 0], [10.9, 10, 8.7])(x, y, z), brow = (x, y) => 5.2 - y - Math.min(0, x) * 0.2;
      c.layer(plate, 0.5).add(B.head, (x, y, z) => Math.max(shell(x, y, z), inside(x, y, z), x > 0 ? brow(x, y) : -7 - y), { both: false })
        .add(B.head, (x, y, z) => Math.max(egg([1.6, -3.2, 7.4], [4.4, 7.4, 1.3])(x, y, z), 0.6 - x * 0.2 - 2), { melt: 1 }); // cheek plates
      const trim = c.layer(steel, 0.4);
      trim.add(B.head, (x, y, z) => Math.max(egg([-1.6, 3.8, 0], [12.8, 11.8, 10.6])(x, y, z), inside(x, y, z), Math.abs(y - 5.8 + x * 0.02) - 0.95, -x), { both: false });
      trim.add(B.head, (x, y, z) => Math.max(egg([-1.6, 3.8, 0], [13.8, 13.2, 10])(x, y, z), inside(x, y, z), Math.abs(z) - 1.1, 5 - y), { both: false }); // low ridge from brow to neck
    },
    cloth: [
      { at: "pelvis", x: 11, y: 3, z: 0, n: 7, step: 7.2, wide: 8, color: mat("#1f3f80"), side: 1, trim: mat("#b9c6d6", "metal", 0.36, 0.85) }, { at: "pelvis", x: -10.5, y: 3, z: 0, n: 8, step: 7.2, wide: 13, color: mat("#1b3468"), side: -1 },
      { at: "neck", x: -5, y: -4, z: -4, n: 9, step: 6.4, wide: 5.4, color: mat("#d5dfea"), float: 0.7 }, // a white scarf
    ],
  },
  { // The Empty Crown: a king nobody remembers. Black all through, no face, only a crack with light behind it
    torso: 57, neck: 17, arm: 30, fore: 30, thigh: 45, shin: 45, sw: 19.5, hw: 8.6, m: 1.02, second: "#e8ecff",
    skin: mat("#15151c", "leather", 0.42), glow: "#e8ecff", weapon: "shatter",
    body(c, o, r) {
      const black = mat("#1b1b24", "metal", 0.36, 0.55), deep = mat("#0e0e14", "leather", 0.5), light = mat("#eef0ff", "glow", 0.3, 0, 1.5);
      const { leg, arm } = measure(o, r), T = o.torso;
      kit.boots(c, o, r, deep, deep, 1.5);
      c.garment(black, (x, y, z) => 2.4 + Math.max(0, x) * 0.14, (x, y, z) => Math.max(Math.abs((leg(x, y, z) - 1.46) * o.shin) - 15, -x - 1)); // long greaves
      c.garment(black, 3.4, (x, y, z) => Math.max(Math.abs(leg(x, y, z) - 1) * 43 - 5, 3 - x));
      for (const [q, g] of [[10, 2], [15.5, 1.8], [21, 1.6]]) c.garment(black, g, (x, y, z) => Math.abs(y - q - Math.abs(z) * 0.25) - 2.2); // ribs of plate
      c.garment(black, 2.4, (x, y, z) => Math.max(T * 0.44 - y + Math.abs(z) * 0.3, y - T * 0.95, Math.abs(z) - o.sw + 4, 7.6 - hyp(y - T * 0.68, z) + (x < 0 ? -20 : 0))); // breastplate with a round hole in it
      c.garment(light, 3, (x, y, z) => Math.max(Math.abs(hyp(y - T * 0.68, z) - 7.6) - 0.75, 2 - x)); // the ring of light around the hole
      c.garment(light, 0.7, (x, y, z) => Math.max(Math.abs(z - Math.sin(y * 0.7) * 1.3) - 0.42, T * 0.68 - 26 - y, y - T * 0.68 + 9, 2 - x)); // a crack running down from it
      c.garment(light, 0.6, (x, y, z) => Math.max(Math.abs(x - 1 - Math.sin(arm(x, y, z) * 21) * 1.1) - 0.45, 1.12 - arm(x, y, z), arm(x, y, z) - 1.8, Math.abs(z) < o.sw ? 9 : -9)); // and along the forearms
      kit.bracers(c, o, r, black, deep, 1.5, 1.95); kit.belt(c, o, deep, black, 6, 3.2); kit.pauldron(c, o, black, deep, 1.02, 3);
      const spikes = c.layer(black, 1.2, true);
      for (const [x, z, h] of [[-2, 3, 17], [-6, 7, 12]]) spikes.add(B.armR, cone([x, T * 0.88 + 7, o.sw + z - 1], [x - 6, T * 0.88 + 9 + h, o.sw + z + 6], 3.2, 0.3)); // shards standing up from the shoulders
    },
    head(c) {
      const mask = mat("#1b1b24", "metal", 0.3, 0.6), s = c.layer(this.skin, 2);
      s.add(B.head, egg([-1.6, 3, 0], [10.4, 10, 8.4]), { both: false }).add(B.neck, cone([-1.8, -17, 0], [-0.6, -5, 0], 5.6, 5.2), { both: false });
      const m = c.layer(mask, 1.4);
      m.add(B.head, egg([1.4, 0.4, 0], [9.6, 11.4, 7.6]), { both: false }).add(B.head, cone([7.6, -6, 0], [6.6, -13.6, 0], 3.4, 0.9), { both: false }); // narrow, and pointed at the chin
      m.add(B.head, cone([10, 4.6, 0], [4, 6.6, 7], 1.1, 0.7), { melt: 1.4 }); // a hard brow over nothing
      m.cut((x, y, z) => Math.max(Math.abs(z + Math.sin(y * 0.55) * 1.2 + (y > 2 ? (y - 2) * 0.16 : 0)) - 0.5, 4 - x, -11 - y, y - 9.5), 0.3);
      m.cut((x, y, z) => Math.max(Math.abs(y - 1.4 - (z + 0.6) * 0.42) - 0.42, 4 - x, z - 5.6, -0.6 - z), 0.3); // it branches once, on one side only
      c.layer(mat("#eef0ff", "glow", 0.3, 0, 1.9)).add(B.head, egg([1.2, 0.2, 0], [8.8, 10.4, 6.8]), { both: false });
    },
    props(add) { // a broken crown that does not touch the head
      const shard = mat("#22222c", "metal", 0.3, 0.7);
      for (const [a, h, lean] of [[0.05, 15, 0.1], [0.95, 11, 0.34], [-0.85, 13, 0.3], [1.9, 9, 0.44], [-1.8, 12, 0.4], [2.8, 14, 0.2], [-2.7, 7, 0.5]]) {
        const x = Math.cos(a) * 9.4 - 1.6, z = Math.sin(a) * 8.6, k = 1 + lean * 0.6; add("head", horn([[x, 13.4, z], [x * k - 0.6, 13.4 + h * 0.5, z * k], [x * k - 2.4, 13.4 + h, z * k]], 2.1, shard, 10));
      }
    },
    cloth: [
      ...[-9, -3, 3, 9].map((z, i) => ({ at: "neck", x: -8, y: -5, z, n: 13 + (i * 5) % 4, step: 7, wide: 7.4, color: mat(i % 2 ? "#101017" : "#17171f"), float: 0.42, taper: 0.75, side: -1 })), // a cloak torn to ribbons
      { at: "pelvis", x: 10, y: 3, z: 0, n: 10, step: 7.2, wide: 7, color: mat("#14141b"), side: 1, taper: 0.8 }, { at: "pelvis", x: -9, y: 3, z: 0, n: 11, step: 7.2, wide: 14, color: mat("#101017"), side: -1, taper: 0.6 },
    ],
  },
  { // Mage from Beyond: tall, thin and calm, from a sky with other stars in it. Deep green robes with pearl, bright green skin, and green light
    torso: 56, neck: 21, arm: 30, fore: 31, thigh: 45, shin: 46, sw: 16.4, hw: 7.8, m: 0.84, second: "#3dff8c", toon: true,
    skin: mat("#4fd04a", "skin", 0.42), glow: "#4dff92", weapon: "orrery",
    body(c, o, r) {
      const pearl = mat("#2a6a45"), plum = mat("#10291b"), shell = mat("#efe8da", "metal", 0.32, 0.35), light = mat("#4dff92", "glow", 0.35, 0, 1.4);
      const { arm, leg } = measure(o, r), T = o.torso;
      kit.pants(c, o, r, plum, 1.5, 1.86); kit.boots(c, o, r, mat("#0d1f15", "leather", 0.5), gold, 1.5);
      kit.vest(c, o, r, pearl, 2, { low: 2, arm: 1, high: 1.02 });
      c.garment(pearl, (x, y, z) => 1.8 + Math.max(0, arm(x, y, z) - 0.8) * 4.6, (x, y, z) => Math.max(-0.15 - arm(x, y, z), arm(x, y, z) - 1.5) * 27); // wide sleeves
      kit.bracers(c, o, r, gold, gold, 1.62, 1.9); kit.belt(c, o, plum, gold, 6, 4);
      c.garment(plum, 2.7, (x, y, z) => Math.max(Math.abs(z) - 5.4 + (T - y) * 0.05, 1 - x, y - T * 1.02)); // a dark panel down the front
      c.garment(gold, 3.2, (x, y, z) => Math.max(Math.abs(Math.abs(z) - 5.6 + (T - y) * 0.05) - 0.6, 1 - x, y - T * 1.02));
      c.garment(gold, 3.6, (x, y, z) => Math.max(Math.abs(hyp(y - T * 0.7, z) - 5.2) - 0.8, 2 - x)); c.garment(light, 3.8, (x, y, z) => Math.max(hyp(y - T * 0.7, z) - 3.2, 2 - x)); // the star he keeps on his chest
      for (const q of [0.24, 0.4]) c.garment(light, 3.1, (x, y, z) => Math.max(Math.abs(y - T * q) + Math.abs(z) - 2.2, 2 - x));
      kit.pauldron(c, o, shell, gold, 0.92, 2);
    },
    head(c) {
      const s = c.layer(this.skin, 3), one = { both: false };
      s.add(B.head, egg([-3.6, 5.4, 0], [13, 10.4, 9], [0.9, 0.42, 0]), one).add(B.head, egg([-12, 12.4, 0], [9.4, 6.6, 6.8], [0.8, -0.6, 0]), one); // a long skull, drawn up and back
      s.add(B.head, cone([2.6, 0, 0], [5.4, -9.6, 0], 7, 2.6), one).add(B.neck, cone([-2, -20, 0], [-1, -4, 0], 4.6, 4.4), one);
      s.add(B.head, cone([7, 6.6, 2], [3, 9, 8], 1.5, 0.9), { melt: 2 }).add(B.head, cone([4, -1.6, 5.4], [-1, 1.6, 8], 1.6, 1), { melt: 2 }); // brow and cheekbone
      s.cut(egg([9, 2, 4.6], [3.6, 3.8, 4.4], [0.3, 0.5, 1]), 1.2); s.cut((x, y, z) => Math.max(Math.abs(y + 6.4 + Math.abs(z) * 0.18) - 0.24, Math.abs(z) - 2.6, 4 - x), 0.3);
      c.layer(mat("#fff0b0", "glow", 0.2, 0, 0.85)).add(B.head, egg([6.8, 2, 4.5], [3.2, 3.3, 4.2], [0.3, 0.5, 1])); // two big round eyes, as in a cartoon
      c.layer(mat("#06140b", "leather", 0.3)).add(B.head, egg([9.7, 2, 5], [0.9, 1.9, 1.2], [0.3, 0.5, 1]));
      c.layer(mat("#1d7038", "skin", 0.4)).add(B.head, cone([10.4, 3.5, 1.2], [6.6, 7, 9], 1.5, 1.2)); // and a heavy brow, because he means it
      c.layer(gold, 0.6).add(B.head, cone([9, 7.6, 0], [2, 15, 0], 0.9, 0.7), one).add(B.head, hoop([-3, 10, 0], 12.4, 9.6, 0.7, 0.4), one);
      c.layer(mat("#4dff92", "glow", 0.3, 0, 1.6)).add(B.head, egg([9.4, 9, 0], [1.4, 2.4, 1.6]), one); // and a stone between them
    },
    props(add) { // crests that sweep back from the skull, and a ring of small worlds behind the shoulders
      const crest = mat("#1d7038", "skin", 0.4), hot = mat("#4dff92", "glow", 0.35, 0, 1.3);
      for (const [y, z, long, lift] of [[9, 7.4, 25, 5], [3, 8.4, 19, -3]]) for (const s of [-1, 1]) add("head", horn([[-3, y, z * s], [-13, y + lift * 0.4 + 2, (z + 5) * s], [-3 - long, y + lift * 2.4, (z + 3.4) * s]], 2.5, crest, 14));
      const ring = new THREE.TorusGeometry(20, 0.75, 8, 40); ring.rotateY(Math.PI / 2); ring.translate(-16, 6, 0); add("neck", dress(ring, gold));
      for (const [a, r, m] of [[0.5, 2.6, hot], [1.5, 1.7, mat("#cfd6e6", "metal", 0.3, 0.5)], [2.5, 3.1, mat("#d08a3c", "metal", 0.4, 0.4)], [3.7, 1.9, hot], [5.7, 2.2, mat("#43b24a", "metal", 0.4, 0.3)]]) { const g = new THREE.SphereGeometry(r, 12, 10); g.translate(-16, 6 + Math.sin(a) * 20, Math.cos(a) * 20); add("neck", dress(g, m)); }
    },
    cloth: [
      { at: "pelvis", x: 8.6, y: 4, z: 0, n: 12, step: 7.6, wide: 9, color: mat("#10291b"), side: 1, trim: gold },
      { at: "pelvis", x: -8, y: 5, z: 0, n: 13, step: 7.6, wide: 17, color: mat("#2a6a45"), side: -1, trim: gold },
      { at: "pelvis", x: -1, y: 5, z: 10.6, n: 12, step: 7.4, wide: 8.4, color: mat("#235a3a"), side: 0, turn: 1 }, { at: "pelvis", x: -1, y: 5, z: -10.6, n: 12, step: 7.4, wide: 8.4, color: mat("#235a3a"), side: 0, turn: 1 },
    ],
  },
];
function smooth(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0); return Math.min(a, b) - h * h / (4 * k); }

// ===== Sculpting, once per fighter ===============================================

const HAND = {}, sculpted = [], clays = [];
export const sculptClay = char => (sculpt(char), clays[char]);

function hand(material) { // a closed fist, wrist at the origin, knuckles towards -y
  const key = material.color + material.kind;
  if (HAND[key]) return HAND[key];
  const c = new Clay(), l = c.layer(material, 0.9);
  l.add(B.handR, block([0, -4.4, 0], [2.6, 3.6, 3.7], 1.6), { both: false }).add(B.handR, cone([0, 1.5, 0], [0, -2, 0], 2.7, 2.8), { both: false });
  for (let i = 0; i < 4; i++) {
    const z = 3 - i * 2, q = i === 3 ? -0.5 : 0;
    l.add(B.handR, cone([-1.2, -5.5, z], [-0.4, -8.6 - q, z], 1.15, 1.2), { both: false }).add(B.handR, cone([-0.4, -8.6 - q, z], [3.6, -8 - q, z], 1.2, 1.08), { both: false }).add(B.handR, cone([3.6, -8 - q, z], [3.2, -5, z], 1.08, 1), { both: false });
  }
  l.add(B.handR, cone([0.6, -2.4, 3.6], [4.4, -4.6, 3.6], 1.4, 1.2), { both: false }).add(B.handR, cone([4.4, -4.6, 3.6], [5, -6.2, 0.2], 1.2, 1), { both: false });
  return (HAND[key] = c.mesh([-5, -12, -7], [8, 4, 7], 0.55));
}

// Shapes made in a background worker arrive as plain arrays and are put back together here.
export function pack(char) {
  const s = sculpt(char), flat = g => ({ index: new Uint32Array(g.index.array), ...Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, [a.array, a.itemSize]])) });
  return { body: flat(s.body), head: flat(s.head), hand: flat(s.hand) };
}
export function unpack(char, data) {
  const geo = ({ index, ...attributes }) => {
    const g = new THREE.BufferGeometry();
    for (const k in attributes) g.setAttribute(k, new THREE.BufferAttribute(...attributes[k]));
    return g.setIndex(new THREE.BufferAttribute(index, 1));
  };
  sculpted[char] = { body: geo(data.body), head: geo(data.head), hand: geo(data.hand), props: propsOf(DESIGNS[char]), rest: restPose(DESIGNS[char]) };
}
export const isSculpted = char => !!sculpted[char];
function propsOf(d) {
  const props = [];
  if (d.props) d.props((bone, g, at = {}) => props.push({ bone: B[bone], g, at }));
  return props;
}

export function sculpt(char) {
  if (sculpted[char]) return sculpted[char];
  const d = DESIGNS[char], c = new Clay(), r = flesh(c, d, d.skin);
  d.body(c, d, r);
  const w = d.sw + Math.sin(SPLAY) * (d.arm + d.fore) + 13 * d.m, deep = (d.lava ? 42 : 24) + (d.belly || 0);
  const body = c.mesh([-deep, r.an[1] - 11, -w], [deep - (d.lava ? 10 : 0), d.torso + (d.lava ? 24 : 14), w], d.lava ? 1.3 : 0.72, d.paint && ((x, y, z, m) => d.paint(x, y, z, m, d, r)));
  const h = new Clay(); d.head(h);
  const head = h.mesh([-22, -20, -18], [d.weapon === "cane" ? 34 : 20, 26, 18], 0.36);
  clays[char] = { body: c, head: h };
  // The hand wears whatever covers the wrist
  const p = add(r.el, r.armD, d.fore * 0.985);
  const top = c.layers.slice().reverse().find(l => l.skin && l.material.kind !== 3 && l.material.kind !== 10 && c.distLayer(l, p[0], p[1], p[2]) < 1.5);
  return (sculpted[char] = { body, head, props: propsOf(d), hand: hand(top ? top.material : d.skin), rest: r });
}

// ===== Posing ====================================================================

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DEG = Math.PI / 180, X = V(), Y = V(), Z = V(), M = new THREE.Matrix4();
const basis = (out, x, y, z, p) => out.makeBasis(x, y, z).setPosition(p);

export function restMatrices(o, r) {
  const list = BONES.map(() => new THREE.Matrix4()), limb = (i, p, d, side) => {
    Y.set(-d[0], -d[1], -d[2] * side); X.set(1, 0, 0); Z.crossVectors(X, Y); basis(list[i], X, Y, Z, V(p[0], p[1], p[2] * side));
  };
  const T = o.torso;
  list[B.spine].setPosition(0, T * 0.2, 0); list[B.chest].setPosition(0, T * 0.5, 0); list[B.neck].setPosition(0, T, 0); list[B.head].setPosition(0, T + o.neck, 0);
  for (const [s, k] of [[1, 0], [-1, 3]]) {
    limb(5 + k, r.sh, r.armD, s); limb(6 + k, r.el, r.armD, s); limb(7 + k, r.wr, r.armD, s);
    limb(11 + k, r.hip, r.legD, s); limb(12 + k, r.kn, r.legD, s);
    list[13 + k].setPosition(r.an[0], r.an[1], r.an[2] * s);
  }
  return list;
}

/*
 * The game describes poses flat, seen from the side. This turns one into 17 bone positions
 * in 3D: shoulders and hips twist towards or away from the camera and limbs spread sideways.
 */
export function solve(pose, o, out) {
  const turn = pose[11], yaw = pose[12] * DEG, spread = pose[13] * DEG, P = out.p, R = out.m;
  const torso = (i, lean, twist, pos) => {
    const a = (lean + turn) * DEG; Y.set(Math.sin(a), Math.cos(a), 0);
    X.set(Math.cos(a), -Math.sin(a), 0).multiplyScalar(Math.cos(twist)); X.z = Math.sin(twist); Z.crossVectors(X, Y);
    basis(R[i], X, Y, Z, pos); P[i].copy(pos);
  };
  const T = o.torso, tip = (i, x, y, z, v) => v.set(x, y, z).applyMatrix4(R[i]);
  torso(0, pose[0] * 0.3, yaw * 0.55, V());
  torso(1, pose[0] * 0.7, yaw * 0.8, tip(0, 0, T * 0.2, 0, V()));
  torso(2, pose[0] * 1.15, yaw, tip(1, 0, T * 0.3, 0, V()));
  torso(3, pose[0] + pose[1] * 0.5, yaw * 0.7, tip(2, 0, T * 0.5, 0, V()));
  torso(4, pose[0] + pose[1], Math.max(-0.2, Math.min(0.62, yaw * 0.6 + 0.12)), tip(3, 0, o.neck, 0, V()));
  const limb = (i, from, a1, a2, l1, l2, side, out1, out2, hinge) => {
    let p = from;
    for (const [k, ang, len, s] of [[i, a1, l1, out1], [i + 1, a2, l2, out2]]) {
      const a = (ang - turn) * DEG, c = Math.cos(s);
      const dir = V(Math.sin(a) * c, -Math.cos(a) * c, Math.sin(s) * side);
      Y.copy(dir).negate(); X.crossVectors(hinge, dir).normalize(); Z.crossVectors(X, Y);
      basis(R[k], X, Y, Z, p); P[k].copy(p);
      p = p.clone().addScaledVector(dir, len);
      if (k === i + 1) { basis(R[k + 1], X, Y, Z, p); P[k + 1].copy(p); }
    }
  };
  const hC = V(-Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5)), hP = V(-Math.sin(yaw * 0.3), 0, Math.cos(yaw * 0.3));
  const sh = s => tip(2, 0, T * 0.38, o.sw * s, V()), hp = s => tip(0, 0, -2, o.hw * s, V());
  limb(5, sh(1), pose[2], pose[3], o.arm, o.fore, 1, spread, spread * 0.1, hC);
  limb(8, sh(-1), pose[4], pose[5], o.arm, o.fore, -1, spread, spread * 0.1, hC);
  limb(11, hp(1), pose[6], pose[7], o.thigh, o.shin, 1, 9 * DEG, 5 * DEG, hP);
  limb(14, hp(-1), pose[8], pose[9], o.thigh, o.shin, -1, 9 * DEG, 5 * DEG, hP);
  // Feet: flat on the ground when low, otherwise pointed along the shin
  let low = Math.min(P[13].y, P[16].y) - 9.5;
  for (const i of [12, 15]) low = Math.min(low, P[i].y - 6 * o.m);
  low = Math.min(low, P[0].y - 10 * o.sw / 19, P[2].y - 11 * o.sw / 19, P[4].y - 10);
  const lying = Math.abs(turn) > 45;
  for (const [i, k] of [[13, 12], [16, 15]]) {
    const near = lying ? 0 : 1 - Math.min(1, Math.max(0, (P[i].y - 9.5 - low) / 14)), q = out.q.setFromRotationMatrix(R[k]);
    M.makeBasis(X.set(0.94, 0, 0.34), Y.set(0, 1, 0), Z.set(-0.34, 0, 0.94)); q.slerp(out.q2.setFromRotationMatrix(M), near);
    R[i].makeRotationFromQuaternion(q).setPosition(P[i]);
  }
  for (let i = 0; i < 17; i++) { P[i].y -= low; R[i].elements[13] -= low; }
}

// ===== One fighter on stage ==========================================================

/*
 * The weapons. Each is built standing up: the fist closes around it at 0, it points along +y, and +x is the side that cuts.
 * WEAPONS says how the game may handle them:
 *   long   from the fist to the tip            hold   a heavy one: where along the shaft the other hand may take hold
 *   off    what is strapped to the other arm: a shield
 *   pair   one in each hand                    carry  no angle of its own in a pose: it follows the forearm, as a carried weight does
 */
export const WEAPONS = {
  katana: { long: 92 }, ice: { long: 82 }, cane: { long: 88 },
  scythe: { long: 88, carry: true, hold: [-34, 32] }, maul: { long: 80, carry: true, hold: [-24, 34] }, axe: { long: 82, carry: true, hold: [-26, 30] }, glaive: { long: 96, carry: true, hold: [-36, 34], butt: 54 },
  crescents: { long: 58, carry: true, pair: true }, beaters: { long: 52, carry: true, pair: true }, marotte: { long: 68, carry: true },
  orrery: { long: 94, carry: true, hold: [-34, 32], butt: 50 }, shatter: { long: 100, carry: true }, stormaxe: { long: 92, carry: true, hold: [-34, 32] }, thunderhammer: { long: 68, carry: true, off: "towershield" },
};
export function weaponMesh(kind, material) {
  const g = new THREE.Group(), put = (geo, m, y = 0, r, x = 0, z = 0) => { const k = new THREE.Mesh(dress(geo, m), material); k.position.set(x, y, z); if (r) k.rotation.set(...r); k.castShadow = true; g.add(k); return k; };
  const rod = (r0, r1, from, to, m, seg = 10) => put(new THREE.CylinderGeometry(r1, r0, to - from, seg, 4), m, (from + to) / 2), ring = (r, y, m, thick = 1.1) => put(new THREE.TorusGeometry(r, thick, 8, 18), m, y, [Math.PI / 2, 0, 0]);
  const sheet = (draw, m, { depth = 0.8, bevel = 1.1, y = 0, flip = false } = {}) => { const s = new THREE.Shape(); draw(s); const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 16 }); geo.translate(0, 0, -depth / 2); if (flip) geo.rotateY(Math.PI); return put(geo, m, y); };
  const bright = mat("#e4e9ee", "metal", 0.2, 0.7), wood = mat("#3a2318", "leather", 0.45), grip = mat("#24100f", "cloth");
  if (kind === "cane") {
    put(new THREE.CylinderGeometry(1.1, 0.25, 84, 8), mat("#2a1a14", "leather", 0.35), 34); put(new THREE.CylinderGeometry(1.25, 1.25, 5, 8), gold, 4);
    put(new THREE.CylinderGeometry(0.15, 0.7, 14, 6), steel, 83); put(new THREE.SphereGeometry(3.2, 14, 12), gold, -10);
  } else if (kind === "scythe") { // Morwen: a reaper's blade on a crooked black shaft
    const dead = mat("#14201a", "leather", 0.5), curse = mat("#5fe39a", "glow", 0.4, 0, 1.2);
    rod(1.5, 1.7, -46, 78, dead); for (const y of [-44, -20, 40]) ring(1.9, y, gold, 0.8);
    put(new THREE.SphereGeometry(3, 12, 10), gold, -48); put(new THREE.OctahedronGeometry(4.2), curse, 79);
    sheet(s => { s.moveTo(-7, 82); s.quadraticCurveTo(38, 96, 64, 44); s.quadraticCurveTo(34, 76, 2, 68); s.lineTo(-4, 72); }, mat("#aeb9b2", "metal", 0.26, 0.85), { bevel: 1.2 });
    sheet(s => { s.moveTo(4, 77.5); s.quadraticCurveTo(36, 85, 56, 55); s.quadraticCurveTo(35, 81, 4, 75.6); }, curse, { depth: 3.4, bevel: 0.2 });
    put(new THREE.ConeGeometry(2.4, 15, 8), steel, 77, [0, 0, Math.PI / 2], -12);
  } else if (kind === "maul") { // Magnarr: a boulder still hot from the mountain
    const rock = new THREE.BoxGeometry(44, 28, 28, 7, 5, 5), q = rock.attributes.position, v = new THREE.Vector3(), lava = mat("#3a2a24", "lava", 0.9, 0, 1);
    for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const n = noise3(v.x * 0.11 + 3, v.y * 0.13, v.z * 0.13), r = 1 - 0.1 * Math.max(0, hyp(v.x / 22, v.y / 14, v.z / 14) - 1.05) * 3; v.multiplyScalar(r + n * 0.12); q.setXYZ(i, v.x, v.y, v.z); }
    rock.computeVertexNormals(); rod(2.6, 3, -34, 70, mat("#241a18", "leather", 0.7)); put(rock, lava, 68);
    for (const x of [-11, 11]) put(new THREE.BoxGeometry(5, 32, 32), iron, 68, null, x); for (const y of [-32, -6, 48]) ring(3.4, y, iron, 1.2);
  } else if (kind === "axe") { // Brakka: two moons of iron on a shaft as thick as a wrist
    rod(2.2, 2.4, -36, 78, wood); for (const y of [-34, 40]) ring(3, y, iron, 1.3);
    for (const flip of [false, true]) sheet(s => { s.moveTo(1, 48); s.lineTo(12, 46); s.quadraticCurveTo(20, 42, 26, 28); s.quadraticCurveTo(46, 54, 26, 82); s.quadraticCurveTo(20, 68, 12, 64); s.lineTo(1, 62); }, mat("#b9bfc7", "metal", 0.34, 0.6), { depth: 1.4, bevel: 1.5, flip });
    for (const flip of [false, true]) sheet(s => { s.moveTo(27, 30); s.quadraticCurveTo(46.5, 54, 27, 80); s.quadraticCurveTo(37, 54, 27, 30); }, bright, { depth: 3.6, bevel: 0.5, flip });
    put(new THREE.CylinderGeometry(4.4, 4.4, 20, 12), iron, 55); put(new THREE.ConeGeometry(3.4, 14, 8), steel, 82); rod(2.7, 2.7, -14, 14, dark);
  } else if (kind === "glaive") { // Suri: burns at both ends (the flames are drawn by the game)
    rod(1.5, 1.5, -48, 60, mat("#7a1a14", "metal", 0.4, 0.4)); for (const y of [-40, -16, 18, 44]) ring(1.9, y, gold, 0.8);
    put(new THREE.CylinderGeometry(3.4, 2, 7, 12), gold, 60); put(new THREE.ConeGeometry(3.6, 13, 8), gold, -53, [Math.PI, 0, 0]);
    sheet(s => { s.moveTo(-3, 62); s.quadraticCurveTo(-5, 82, 8, 100); s.quadraticCurveTo(17, 84, 10, 73); s.lineTo(14, 68); s.lineTo(4, 62); }, mat("#f0c890", "metal", 0.22, 0.85), { bevel: 1 });
    sheet(s => { s.moveTo(0, 66); s.quadraticCurveTo(-1, 82, 7, 93); s.quadraticCurveTo(3, 80, 2, 66); }, mat("#ff8a2a", "glow", 0.4, 0, 1.3), { depth: 2.6, bevel: 0.2 });
  } else if (kind === "crescents") { // Nyx, one in each hand: a claw of the moon with a bow over the knuckles
    const night = mat("#c9bdf0", "metal", 0.2, 0.75), hot = mat("#a35cff", "glow", 0.4, 0, 1.2);
    rod(1.5, 1.5, -10, 11, grip); ring(2.1, 10, gold, 0.8); put(new THREE.SphereGeometry(2.2, 10, 8), gold, -11);
    sheet(s => { s.moveTo(-3, 11); s.quadraticCurveTo(26, 26, 5, 62); s.quadraticCurveTo(12, 32, -4, 20); }, night, { bevel: 1 });
    sheet(s => { s.moveTo(4, 17.5); s.quadraticCurveTo(19, 30, 8, 52); s.quadraticCurveTo(15, 30, 4, 19.5); }, hot, { depth: 2.4, bevel: 0.2 });
    put(new THREE.TorusGeometry(10.5, 1.1, 8, 20, Math.PI), night, 0, [0, 0, -Math.PI / 2], 0.5);
  } else if (kind === "beaters") { // Adisa, one in each hand: war drum beaters shod with iron
    rod(1.5, 2, -13, 34, wood); ring(2.4, -11, gold, 0.9); ring(2.6, 12, gold, 0.9); rod(2.1, 2.1, -6, 6, dark);
    put(new THREE.SphereGeometry(8.6, 18, 14), iron, 43); ring(8.7, 43, gold, 1.2); put(new THREE.TorusGeometry(8.4, 0.8, 8, 20), mat("#a9c8ff", "glow", 0.4, 0, 1.2), 43); put(new THREE.SphereGeometry(2.6, 10, 8), gold, 52);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; put(new THREE.ConeGeometry(1.7, 4.4, 6), steel, 43 + 4.6, [Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1], Math.sin(a) * 7.4, Math.cos(a) * 7.4); }
  } else if (kind === "marotte") { // Motley: a fool's scepter with a little iron-toothed twin of himself on top
    const red = mat("#a8261d", "leather", 0.5), green = mat("#4f7a2a", "leather", 0.5);
    for (let i = 0; i < 8; i++) rod(1.9, 1.9, -18 + i * 8, -10 + i * 8, i % 2 ? mat("#e6d3a0", "leather", 0.5) : red); ring(3, -18, gold, 1.2); put(new THREE.SphereGeometry(3, 12, 10), gold, -21);
    put(new THREE.CylinderGeometry(8, 3, 6, 12), gold, 47); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; put(new THREE.ConeGeometry(1.6, 7, 6), steel, 47, [Math.cos(a) * 1.57, 0, -Math.sin(a) * 1.57], Math.sin(a) * 9, Math.cos(a) * 9); }
    put(new THREE.SphereGeometry(9, 18, 14), mat("#efe6d2", "bone", 0.4), 57); for (const z of [-3.2, 3.2]) put(new THREE.SphereGeometry(1.9, 10, 8), mat("#ff4a26", "glow", 0.4, 0, 1.2), 59, null, 7.6, z);
    put(new THREE.TorusGeometry(4.2, 0.8, 6, 14, Math.PI), mat("#1b1718", "leather"), 56, [Math.PI, Math.PI / 2, 0], 7.6);
    for (const [pts, m] of [[[[0, 62, 0], [14, 72, 0], [20, 62, 0]], red], [[[0, 62, 3], [-6, 74, 12], [-8, 64, 19]], green], [[[0, 62, -3], [-6, 74, -12], [-8, 64, -19]], green]]) { put(horn(pts, 5.2, m, 16), m); put(new THREE.SphereGeometry(2.6, 10, 8), gold, pts[2][1] - 2, null, pts[2][0], pts[2][2]); }
  } else if (kind === "stormaxe") { // Thor: one great bearded blade of blue steel, split by a vein of lightning
    const steelB = mat("#7288a6", "metal", 0.3, 0.7), edge = mat("#dbe8f4", "metal", 0.18, 0.75), volt = mat("#8fe0ff", "glow", 0.35, 0, 1.5), ash = mat("#4b3524", "leather", 0.55);
    rod(2, 2.2, -38, 84, ash); for (const y of [-36, -12, 12, 36]) ring(2.7, y, gold, 1); rod(2.6, 2.6, -11, 11, dark); put(new THREE.OctahedronGeometry(4), volt, -41);
    sheet(s => { s.moveTo(1, 74); s.lineTo(14, 78); s.quadraticCurveTo(24, 86, 33, 96); s.quadraticCurveTo(48, 66, 34, 26); s.quadraticCurveTo(28, 40, 20, 46); s.quadraticCurveTo(12, 51, 1, 52); }, steelB, { depth: 2.2, bevel: 1.5 });
    sheet(s => { s.moveTo(34, 94); s.quadraticCurveTo(49.5, 66, 35, 28); s.quadraticCurveTo(41, 62, 34, 94); }, edge, { depth: 4.2, bevel: 0.5 });
    sheet(s => { for (const [n, [x, y]] of [[5, 64], [14, 69], [17, 61.5], [27, 69], [28.5, 60], [38, 66], [30, 54], [26.5, 62.5], [18, 55], [14, 63], [5, 59.5]].entries()) n ? s.lineTo(x, y) : s.moveTo(x, y); }, volt, { depth: 5.4, bevel: 0.15 }); // the vein
    for (const z of [-1, 1]) put(horn([[-2, 66, 0], [-13, 70, z * 5], [-20, 80, z * 7]], 3, steelB, 14), steelB); // two spikes at the back, like a stag beetle's jaws
    put(new THREE.CylinderGeometry(4.8, 4.8, 28, 8), gold, 63); put(new THREE.ConeGeometry(3.4, 13, 8), steelB, 90);
  } else if (kind === "thunderhammer") { // Captain Winter: a siege hammer with a storm shut inside its cage
    const steel = mat("#b9c6d6", "metal", 0.34, 0.85), storm = mat("#8cc4ff", "glow", 0.35, 0, 1.7), dull = mat("#3a4660", "metal", 0.5, 0.75);
    rod(1.8, 2, -18, 54, wood); rod(2.5, 2.5, -13, 8, dark); for (const y of [-15, 10, 34]) ring(2.7, y, steel, 1); put(new THREE.SphereGeometry(3.4, 12, 10), steel, -20);
    const turn = [0, 0, Math.PI / 2]; put(new THREE.CylinderGeometry(6.4, 6.4, 16, 8), storm, 58, turn);
    for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(s > 0 ? 11.5 : 9.6, s > 0 ? 9.6 : 11.5, 10, 8), dull, 58, turn, s * 13); put(new THREE.TorusGeometry(10.4, 1.2, 6, 8), steel, 58, [0, Math.PI / 2, 0], s * 8.4); put(new THREE.TorusGeometry(11.3, 1.1, 6, 8), steel, 58, [0, Math.PI / 2, 0], s * 17.6); put(new THREE.ConeGeometry(7, 5, 4), dull, 58, [0, 0, -s * Math.PI / 2], s * 20); }
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; put(new THREE.BoxGeometry(17, 2.2, 2.2), steel, 58 + Math.cos(a) * 8.6, null, 0, Math.sin(a) * 8.6); }
    put(new THREE.CylinderGeometry(4, 3, 6, 8), steel, 47); put(new THREE.ConeGeometry(2.8, 9, 6), steel, 73);
  } else if (kind === "orrery") { // Star X: a staff with a captured star, and the rings of its little sky turning round it
    const pale = mat("#e6dfd0", "metal", 0.3, 0.45), star = mat("#5cff9c", "glow", 0.25, 0, 1.7), plum = mat("#10291b", "leather", 0.5);
    rod(1.5, 1.7, -46, 64, pale); rod(2.2, 2.2, -10, 10, plum); for (const y of [-44, -22, 14, 34, 60]) ring(2.1, y, gold, 0.8); put(new THREE.OctahedronGeometry(3.6), star, -50);
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5, x = Math.cos(a), z = Math.sin(a); put(horn([[0, 60, 0], [x * 11, 68, z * 11], [x * 12, 82, z * 12], [x * 4, 95, z * 4]], 2, pale, 16), pale); } // three claws that never touch it
    put(new THREE.IcosahedronGeometry(6.6, 1), star, 79); put(new THREE.TorusGeometry(17, 0.8, 8, 40), gold, 79, [1.1, 0.3, 0]); put(new THREE.TorusGeometry(14.4, 0.6, 8, 36), gold, 79, [1.9, -0.5, 0]);
    put(new THREE.SphereGeometry(2.3, 10, 8), star, 79 - 6.6, null, 15.4, 4); put(new THREE.SphereGeometry(1.8, 10, 8), pale, 79 + 7, null, -13, -6);
  } else if (kind === "shatter") { // Void: a great black sword in five pieces. Nothing holds them together but the light between them
    const black = mat("#20202a", "metal", 0.28, 0.75), light = mat("#eef0ff", "glow", 0.3, 0, 1.6), wrap = mat("#0e0e14", "leather", 0.6);
    rod(1.7, 1.9, -24, 8, wrap); put(new THREE.OctahedronGeometry(3.6), black, -26); put(horn([[0, 9, 0], [9, 10, 0], [17, 17, 0]], 2.6, black, 12), black); put(horn([[0, 9, 0], [-8, 8, 0], [-13, 13, 0]], 2.6, black, 12), black);
    const pieces = [[[-6, 13], [6, 12], [7, 27], [-1, 31], [-7, 26]], [[-7, 30], [-1, 35], [7, 31], [6.4, 46], [-2, 43], [-6, 47]], [[-6, 51], [-2, 47], [7, 50], [8, 60], [1, 66], [-7, 62]], [[-6, 66], [1, 70], [7.6, 64.5], [6, 79], [-1, 77], [-5, 80]], [[-4.6, 84], [-1, 81], [6, 83], [3, 93], [0.4, 103]]];
    for (const [i, pts] of pieces.entries()) sheet(s => { pts.forEach(([x, y], n) => (n ? s.lineTo(x + (i % 2 ? 0.9 : -0.6), y) : s.moveTo(x + (i % 2 ? 0.9 : -0.6), y))); s.closePath(); }, black, { depth: 1.8, bevel: 1.1 });
    sheet(s => { for (const [n, [x, y]] of [[-1.6, 12], [1.4, 12], [2.6, 32], [0.4, 48], [2.8, 64], [1, 82], [0.6, 94], [-0.8, 82], [0.4, 64], [-1.8, 48], [0.2, 32]].entries()) n ? s.lineTo(x, y) : s.moveTo(x, y); s.closePath(); }, light, { depth: 0.6, bevel: 0.3 }); // seen through the gaps
  } else if (kind === "towershield") { // Captain Winter's other arm. Its face looks along +x: a long six-sided shield with a gate tower on it
    const field = mat("#23509f", "metal", 0.5, 0.6), steel = mat("#b9c6d6", "metal", 0.34, 0.85), back = mat("#20242e", "metal", 0.6, 0.5);
    const face = (draw, m, x, depth, bevel = 0.6) => { const s = new THREE.Shape(); draw(s); const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }); const q = geo.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) - (q.getX(i) / 25) ** 2 * 4.5); geo.computeVertexNormals(); geo.rotateY(Math.PI / 2); return put(geo, m, 0, null, x); };
    const six = (s, w, h, t) => { s.moveTo(0, h); s.lineTo(w * 0.5, h * 0.97); s.lineTo(w, t); s.lineTo(w * 0.86, -h * 0.3); s.lineTo(w * 0.4, -h * 0.78); s.lineTo(0, -h); s.lineTo(-w * 0.4, -h * 0.78); s.lineTo(-w * 0.86, -h * 0.3); s.lineTo(-w, t); s.lineTo(-w * 0.5, h * 0.97); s.closePath(); };
    face(s => six(s, 25, 36, 20), steel, -2, 1.6, 1.1); face(s => six(s, 21.6, 32, 17.5), field, 0.4, 1.2);
    face(s => { s.moveTo(0, -27); s.lineTo(8, -17); s.lineTo(0, -21); s.lineTo(-8, -17); s.closePath(); }, steel, 1.6, 1);
    face(s => { s.moveTo(-8, -12); s.lineTo(8, -12); s.lineTo(6.6, 8); s.lineTo(9, 11); s.lineTo(9, 20); s.lineTo(5, 20); s.lineTo(5, 16); s.lineTo(2, 16); s.lineTo(2, 20); s.lineTo(-2, 20); s.lineTo(-2, 16); s.lineTo(-5, 16); s.lineTo(-5, 20); s.lineTo(-9, 20); s.lineTo(-9, 11); s.lineTo(-6.6, 8); s.closePath(); }, steel, 1.6, 1.4); // the tower
    face(s => { s.moveTo(-3, -11); s.lineTo(3, -11); s.lineTo(3, -3); s.quadraticCurveTo(0, 2, -3, -3); s.closePath(); }, mat("#8cc4ff", "glow", 0.4, 0, 1), 2.8, 1); // light in its gate
    for (const [y, z] of [[29, 9], [29, -9], [15, 20], [15, -20], [-8, 18.6], [-8, -18.6], [-23, 9.4], [-23, -9.4]]) put(new THREE.SphereGeometry(1.7, 8, 6), steel, y, null, 1.8 - (z / 25) ** 2 * 4.5, z);
    put(new THREE.BoxGeometry(3, 5, 16), back, 0, null, -5);
  } else {
    const ice = kind === "ice", s = new THREE.Shape(), L = ice ? 74 : 84, w = ice ? 5 : 1.7;
    s.moveTo(-w * 0.8, 0);
    if (ice) { s.lineTo(-5, 18); s.lineTo(-3, 26); s.lineTo(-7, 44); s.lineTo(1, L); s.lineTo(5, 50); s.lineTo(3.4, 34); s.lineTo(6.4, 22); s.lineTo(w * 0.6, 0); }
    else { s.quadraticCurveTo(-w * 2.4, L * 0.5, 1.5, L); s.lineTo(2.5, L - 5); s.quadraticCurveTo(-w * 0.6, L * 0.5, w * 0.7, 0); }
    put(new THREE.ExtrudeGeometry(s, { depth: ice ? 1.6 : 0.5, bevelEnabled: true, bevelSize: ice ? 1.2 : 0.7, bevelThickness: ice ? 1.6 : 0.5, bevelSegments: 1, curveSegments: 18 }), ice ? mat("#b4e2f5", "ice", 0.08, 0.1, 0.35) : bright, 9).position.z = -0.4;
    put(new THREE.CylinderGeometry(1.5, 1.6, ice ? 40 : 21, 10), ice ? mat("#5a4636", "leather") : grip, ice ? -11 : -3);
    if (!ice) put(new THREE.CylinderGeometry(4.6, 4.6, 1.1, 18), gold, 8);
  }
  return g;
}

export class Fighter3D {
  constructor(char, alt) {
    const d = (this.d = DESIGNS[char]), s = sculpt(char);
    this.char = char;
    this.root = new THREE.Group();
    this.material = makeMaterial({ roughness: 1 });
    this.clothMaterial = makeMaterial({ side: THREE.DoubleSide });
    this.materials = [this.material, this.clothMaterial];
    if (d.face) { this.faceMaterial = makeMaterial({ roughness: 1 }, { skin: d.skin.color, ...d.face }); this.materials.push(this.faceMaterial); }
    for (const m of this.materials) m.uniforms2.second.value.set(alt && d.lava ? "#2aa8ff" : alt ? "#e8e0d0" : d.second);
    if (alt) for (const m of this.materials) m.color.set("#8fb0e8").lerp(new THREE.Color("#fff"), 0.15);

    // Body: one smooth skin moved by 17 bones
    this.rest = restMatrices(d, s.rest);
    this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.root.add(b); return b; });
    const skeleton = new THREE.Skeleton(this.bones, this.rest.map(m => m.clone().invert()));
    const mesh = (this.body = new THREE.SkinnedMesh(s.body, this.material));
    mesh.bindMode = "attached"; mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    const solid = (bone, g, at = {}) => {
      const k = new THREE.Mesh(g, this.material); k.castShadow = k.receiveShadow = true; k.frustumCulled = false;
      k.position.set(at.x || 0, at.y || 0, at.z || 0); k.rotation.set(at.rx || 0, at.ry || 0, at.rz || 0); k.scale.setScalar(at.s || 1);
      this.bones[bone].add(k); return k;
    };
    solid(B.head, s.head).material = this.faceMaterial || this.material;
    const size = d.handSize || (d.fem ? 0.86 : 1.02 * Math.sqrt(d.m));
    solid(B.handR, s.hand, { s: size }); solid(B.handL, (s.handL ??= mirrored(s.hand)), { s: size });
    for (const p of s.props) solid(p.bone, p.g, p.at);
    if (d.weapon) { this.weapon = weaponMesh(d.weapon, this.material); this.root.add(this.weapon); }
    this.pose3 = { p: BONES.map(() => V()), m: BONES.map(() => new THREE.Matrix4()), q: new THREE.Quaternion(), q2: new THREE.Quaternion() };
    this.strips = (d.cloth || []).map(c => new Strip(c, this.clothMaterial, this.root));
  }

  // move: how far the fighter travelled since last time, in facing direction
  // shift: hips leaning over the feet; breath: -1 to 1
  setPose(pose, clock, move, shift = 0, breath = 0) {
    solve(pose, this.d, this.pose3);
    for (let i = 0; i < 17; i++) { this.pose3.p[i].x += shift; this.pose3.m[i].elements[12] += shift; }
    this.bones.forEach((b, i) => b.matrix.copy(this.pose3.m[i]));
    this.bones[B.chest].matrix.scale(V(1 + 0.022 * breath, 1 + 0.006 * breath, 1 + 0.014 * breath));
    if (this.weapon) {
      const h = this.pose3.p[7], a = pose[10] - pose[11];
      M.copy(this.pose3.m[7]).multiply(new THREE.Matrix4().makeTranslation(1.4, -5.5 * (this.d.fem ? 0.86 : 1), 0));
      this.weapon.position.setFromMatrixPosition(M);
      this.weapon.rotation.set(0, 0, a * DEG - Math.PI);
      this.weapon.rotation.order = "YXZ"; this.weapon.rotation.y = 0.12;
    }
    for (const s of this.strips) s.update(this.pose3, clock, move, this.d);
    for (const m of this.materials) m.uniforms2.clock.value = clock / 60;
  }

  // Soft dark patches where the body meets the floor. They stay on the ground when the fighter leaves it.
  groundShadows(texture) {
    const m = o => new THREE.MeshBasicMaterial({ map: texture, color: "#000", transparent: true, depthWrite: false, opacity: o, side: THREE.DoubleSide, fog: false });
    this.contact = [1, 1, 0.85].map((o, i) => { const k = new THREE.Mesh(new THREE.PlaneGeometry(i < 2 ? 74 : 230, i < 2 ? 40 : 96).rotateX(-Math.PI / 2), m(o)); k.renderOrder = 1; k.userData.strong = o; this.root.add(k); return k; });
  }
  updateShadows() {
    const { p } = this.pose3, size = this.root.scale.y, air = this.root.position.y / size;
    this.contact.forEach((k, i) => {
      const at = p[[13, 16, 0][i]], high = i < 2 ? air + at.y - 9.5 : air;
      k.position.set(at.x + (i < 2 ? 4 : 0), 0.7 + i * 0.1 - air, at.z); k.visible = air >= 0;
      k.material.opacity = k.userData.strong * Math.max(0, 1 - Math.max(0, high) / (i < 2 ? 34 : 260)); const s = 1 + Math.max(0, high) / 160; k.scale.set(s, 1, s);
    });
  }

  effect(flash, tint, amount) {
    for (const m of this.materials) { m.uniforms2.flash.value = flash; m.uniforms2.tintAmount.value = amount; if (tint) m.uniforms2.tint.value.set(tint); }
  }
  dispose() { this.materials.forEach(m => m.dispose()); this.strips.forEach(s => s.geometry.dispose()); this.root.removeFromParent(); }
}

// A hanging strip of cloth or a braid: a chain of points that swings, with a cross-section swept along it.
const ROUND = 10;
class Strip {
  constructor(c, material, root) {
    this.c = c; this.pts = null; this.bone = B[c.at];
    const rings = c.n, g = (this.geometry = new THREE.BufferGeometry()), idx = [];
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((rings * ROUND) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((rings * ROUND) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < ROUND; j++) { const a = i * ROUND + j, b = i * ROUND + (j + 1) % ROUND; idx.push(a, a + ROUND, b, b, a + ROUND, b + ROUND); }
    g.setIndex(idx); dress(g, c.color);
    if (c.trim) { // last two rings in the trim color
      const t = new THREE.Color(c.trim.color), col = g.attributes.color, su = g.attributes.surf;
      for (let i = (rings - 2) * ROUND; i < rings * ROUND; i++) { col.setXYZ(i, t.r, t.g, t.b); su.setXYZW(i, c.trim.rough, c.trim.metal, 0, c.trim.kind); }
    }
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    root.add(this.mesh);
  }
  update(P, clock, move, o) {
    const { c } = this, R = P.m[this.bone], a = V(c.x, c.y, c.z).applyMatrix4(R), n = c.n, float = c.float || 0;
    const wide = V(0, 0, 1).transformDirection(R); if (c.turn) wide.set(1, 0, 0).transformDirection(R).setY(0).normalize();
    if (!this.pts) this.pts = Array.from({ length: n }, (_, i) => ({ x: a.x - i * float * 4, y: a.y - i * c.step, z: a.z, vx: 0, vy: 0, vz: 0 }));
    const pts = this.pts; pts[0].x = a.x; pts[0].y = a.y; pts[0].z = a.z;
    for (let i = 1; i < n; i++) {
      const p = pts[i], q = pts[i - 1], ox = p.x, oy = p.y, oz = p.z, w = Math.sin(clock * 0.055 + i * 0.6 + c.z) * 0.16 * (1 + float);
      p.x += p.vx - move + w - float * 0.42; p.y += p.vy - (0.55 - float * 0.22); p.z += p.vz + w * 0.25 + (a.z + (c.z > 0 ? 1 : c.z < 0 ? -1 : 0) * i * 0.7 - p.z) * 0.12;
      // Hanging panels rest against the legs
      if (c.side !== undefined && c.side !== 0) for (const k of [11, 14]) {
        const h = P.p[k], kn = P.p[k + 1], an = P.p[k + 2], [t, b] = p.y > kn.y ? [h, kn] : [kn, an], f = Math.min(1, Math.max(0, (t.y - p.y) / (t.y - b.y || 1)));
        if (Math.abs(kn.y - h.y) < 9) continue;
        const lx = t.x + (b.x - t.x) * f + c.side * (p.y > kn.y ? 10 : 8) * Math.sqrt(o.m);
        if (c.side > 0 ? p.x < lx : p.x > lx) p.x += (lx - p.x) * 0.6;
      }
      const dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, d = hyp(dx, dy, dz) || 1, k = c.step / d;
      p.x = q.x + dx * k; p.y = Math.max(2.5, q.y + dy * k); p.z = q.z + dz * k;
      p.vx = Math.max(-9, Math.min(9, (p.x - ox + move) * 0.82)); p.vy = Math.max(-9, Math.min(9, (p.y - oy) * 0.82)); p.vz = (p.z - oz) * 0.6;
    }
    const pos = this.geometry.attributes.position, nor = this.geometry.attributes.normal, t = V(), f = V(), s = V(), thick = c.thick || 0.75;
    for (let i = 0; i < n; i++) {
      const p = pts[i], A = pts[Math.max(0, i - 1)], C = pts[Math.min(n - 1, i + 1)], u = i / (n - 1);
      t.set(C.x - A.x, C.y - A.y, C.z - A.z).normalize(); f.crossVectors(wide, t).normalize(); s.crossVectors(t, f).normalize();
      const ends = i === n - 1 ? 0.55 : 1, taper = c.taper ? 1 - (1 - c.taper) * u : 1 + 0.22 * u, W = c.wide * taper * ends, H = thick * (c.thick ? taper : 1) * ends;
      for (let j = 0; j < ROUND; j++) {
        const q = j / ROUND * Math.PI * 2, ca = Math.cos(q), sa = Math.sin(q), curl = c.thick ? 0 : Math.sin(ca * 5 + i * 0.35 + clock * 0.03) * 0.9 * u + ca * ca * -1.6;
        const k = i * ROUND + j;
        pos.setXYZ(k, p.x + s.x * W * ca + f.x * (H * sa + curl), p.y + s.y * W * ca + f.y * (H * sa + curl), p.z + s.z * W * ca + f.z * (H * sa + curl));
        const slope = c.thick ? 0 : Math.cos(ca * 5 + i * 0.35 + clock * 0.03) * 0.5 * u;
        nor.setXYZ(k, f.x * sa / H + s.x * (ca / W - slope * sa), f.y * sa / H + s.y * (ca / W - slope * sa), f.z * sa / H + s.z * (ca / W - slope * sa));
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
}
