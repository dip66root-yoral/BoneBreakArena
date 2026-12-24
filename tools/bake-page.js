/*
 * bake-page.js: runs in a browser page opened by bake.mjs and does the slow work once, so players never have to:
 *   fighter(i)  sculpts a fighter, joins every solid piece into one mesh, thins it out and measures its soft shadows
 *   face(i)     paints eyes, lips and face paint onto a picture
 *   arena()     draws the lit courtyard into a floor picture and a few flat layers
 */
import * as THREE from "/vendor/three.module.js";
import { MeshoptSimplifier } from "/meshopt/meshopt_simplifier.js";
import { DESIGNS, WEAPONS, sculpt, sculptClay, restMatrices, weaponMesh, Fighter3D } from "/tools/fighters.js";
import { makeMaterial, mirrored, B } from "/tools/sculpt.js";
import { Stage } from "/tools/stage.js";
import { PLACES } from "/tools/places.js";

const FACE = { z: [-16, 16], y: [-16, 22] };               // the part of the head the face picture covers
const TRIANGLES = { body: 25000, head: 10000, hand: 1400 };
const b64 = buffer => { const a = new Uint8Array(buffer); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };

// ---- Fighters ---------------------------------------------------------------

function thin(g, target) {
  const n = g.attributes.position.count, idx = new Uint32Array(g.index.array), pos = new Float32Array(g.attributes.position.array);
  if (idx.length / 3 <= target) return g;
  const extra = new Float32Array(n * 7), c = g.attributes.color, s = g.attributes.surf, no = g.attributes.normal;
  for (let i = 0; i < n; i++) extra.set([no.getX(i), no.getY(i), no.getZ(i), Math.sqrt(c.getX(i)), Math.sqrt(c.getY(i)), Math.sqrt(c.getZ(i)), s.getW(i) / 4], i * 7);
  const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, extra, 7, [0.5, 0.5, 0.5, 1.2, 1.2, 1.2, 0.8], null, target * 3, 1, []);
  g = g.clone(); g.setIndex(new THREE.BufferAttribute(out, 1));
  return g;
}

export async function fighter(i) {
  await MeshoptSimplifier.ready;
  const d = DESIGNS[i], s = sculpt(i), clay = sculptClay(i), rest = restMatrices(d, s.rest), size = d.handSize || (d.fem ? 0.86 : 1.02 * Math.sqrt(d.m));
  const V = [], I = [], v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3();
  const put = (g, bone, matrix, field, isHead) => {
    const a = g.attributes, map = new Map(), index = g.index ? g.index.array : Array.from({ length: a.position.count }, (_, k) => k);
    nm.getNormalMatrix(matrix);
    for (const k of index) {
      if (!map.has(k)) {
        v.fromBufferAttribute(a.position, k); nn.fromBufferAttribute(a.normal, k).normalize();
        // How open this spot is to the sky: step away from the skin and see how much closer it stays than expected
        let ao = 1; if (field) { let sum = 0; for (const [h, w] of [[1, 0.3], [2.5, 0.22], [5, 0.12], [9, 0.05]]) sum += w * Math.max(0, h - field.dist(v.x + nn.x * h, v.y + nn.y * h, v.z + nn.z * h)); ao = Math.max(0.12, 1 - sum * 0.62); }
        // How much the surface sticks out here (above 0.5) or folds in (below): edges wear, folds gather dirt
        let bend = 0; if (field) { const t = new THREE.Vector3(Math.abs(nn.y) < 0.9 ? 0 : 1, Math.abs(nn.y) < 0.9 ? 1 : 0, 0).cross(nn).normalize(), u = nn.clone().cross(t);
          for (const h of [0.9, 2.2]) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bend += field.dist(v.x + (t.x * p + u.x * q) * h, v.y + (t.y * p + u.y * q) * h, v.z + (t.z * p + u.z * q) * h) / h / 8; }
        const kind = a.surf.getW(k), painted = isHead && d.face && (kind === 0 || kind === 11 || kind === (d.face.inkOn || 0)), face = painted ? [(v.z - FACE.z[0]) / 32, (v.y - FACE.y[0]) / 38, THREE.MathUtils.smoothstep(v.x, 0, 3)] : [0, 0, 0]; face[3] = 0.5 + Math.max(-0.5, Math.min(0.5, bend * 1.6));
        v.applyMatrix4(matrix); nn.applyMatrix3(nm).normalize();
        map.set(k, V.length);
        V.push({ p: v.toArray(), n: nn.toArray(), c: [a.color.getX(k), a.color.getY(k), a.color.getZ(k)], ao, s: [a.surf.getX(k), a.surf.getY(k), a.surf.getZ(k), kind], face,
          b: bone < 0 ? [0, 1, 2, 3].map(q => a.skinIndex.array[k * 4 + q]) : [bone, 0, 0, 0], w: bone < 0 ? [0, 1, 2, 3].map(q => a.skinWeight.array[k * 4 + q]) : [1, 0, 0, 0] });
      }
      I.push(map.get(k));
    }
  };
  put(thin(s.body, d.lava ? 18000 : TRIANGLES.body), -1, new THREE.Matrix4(), clay.body);
  put(thin(s.head, TRIANGLES.head), B.head, rest[B.head], clay.head, true);
  const scaled = m => m.clone().scale(new THREE.Vector3(size, size, size)), fist = thin(s.hand, TRIANGLES.hand);
  put(fist, B.handR, scaled(rest[B.handR])); put(mirrored(fist), B.handL, scaled(rest[B.handL]));
  for (const p of s.props) {
    const o = new THREE.Object3D(); o.position.set(p.at.x || 0, p.at.y || 0, p.at.z || 0); o.rotation.set(p.at.rx || 0, p.at.ry || 0, p.at.rz || 0); o.scale.setScalar(p.at.s || 1); o.updateMatrix();
    put(p.g, p.bone, rest[p.bone].clone().multiply(o.matrix));
  }
  if (d.weapon) {
    const held = WEAPONS[d.weapon], arm = (kind, bone) => { const g = weaponMesh(kind, new THREE.MeshBasicMaterial()); g.updateMatrixWorld(true); g.traverse(o => o.isMesh && put(o.geometry, bone, o.matrixWorld)); };
    arm(d.weapon, 17); if (held.pair) arm(d.weapon, 18); if (held.off) arm(held.off, 18);
  }

  // A simpler set of triangles over the same points, for computers that draw without a graphics chip
  const flatten = (k, size) => Float32Array.from(V.flatMap(q => (k === "x" ? [...q.n, ...q.c.map(Math.sqrt), q.s[3] / 4] : q.p).slice(0, size)));
  const [few] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), flatten("p", 3), 3, flatten("x", 7), 7, [0.5, 0.5, 0.5, 1.2, 1.2, 1.2, 0.8], null, 13000 * 3, 1, []), full = I.length;
  for (const k of few) I.push(k);

  const n = V.length, out = new ArrayBuffer(12 + n * 40 + I.length * (n < 65536 ? 2 : 4)), view = new DataView(out); let at = 12;
  view.setUint32(0, n, true); view.setUint32(4, full, true); view.setUint32(8, few.length, true);
  const each = (key, len, bytes, f) => { for (const q of V) for (let k = 0; k < len; k++) { f(at, q[key][k] ?? 0); at += bytes; } };
  const u8 = (o, x) => view.setUint8(o, Math.max(0, Math.min(255, Math.round(x)))), u16 = (o, x) => view.setUint16(o, Math.max(0, Math.min(65535, Math.round(x * 65535))), true);
  for (const q of V) { q.col = [...q.c.map(x => Math.sqrt(x) * 255), q.ao * 255]; q.sur = [q.s[0] * 255, q.s[1] * 255, q.s[2] * 40, q.s[3]]; q.w8 = q.w.map(x => Math.round(x * 255)); q.w8[0] += 255 - q.w8.reduce((a, b) => a + b, 0); }
  each("p", 3, 4, (o, x) => view.setFloat32(o, x, true));
  each("face", 4, 2, u16);
  each("n", 4, 1, (o, x) => view.setInt8(o, Math.round(x * 127)));
  each("col", 4, 1, u8); each("sur", 4, 1, u8); each("b", 4, 1, u8); each("w8", 4, 1, u8);
  for (const k of I) { if (n < 65536) { view.setUint16(at, k, true); at += 2; } else { view.setUint32(at, k, true); at += 4; } }
  return { data: b64(out), vertices: n, triangles: full / 3, simple: few.length / 3 };
}

// Everything about a fighter that is not a shape
export function details() {
  return DESIGNS.map(d => {
    const { torso, neck, arm, fore, thigh, shin, sw, hw, m, second } = d;
    return { torso, neck, arm, fore, thigh, shin, sw, hw, m, second, fem: !!d.fem, ...(d.toon && { toon: true }), lava: !!d.lava, weapon: d.weapon ? { kind: d.weapon, ...WEAPONS[d.weapon] } : null, face: !!d.face, cloth: d.cloth || [] };
  });
}

export function face(i) {
  const d = DESIGNS[i]; if (!d.face) return null;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1024, 1216, false);
  const m = makeMaterial({ roughness: 1 }, { skin: d.skin.color, ...d.face }), patch = m.onBeforeCompile;
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = s => { patch(s); s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", "gl_FragColor=linearToOutputTexel(vec4(diffuseColor.rgb,1.));"); };
  const g = sculpt(i).head, keep = [], kind = k => g.attributes.surf.getW(k), ok = k => [0, 11, d.face.inkOn || 0].includes(kind(k)), ix = g.index.array;
  for (let k = 0; k < ix.length; k += 3) if (ok(ix[k]) && ok(ix[k + 1]) && ok(ix[k + 2])) keep.push(ix[k], ix[k + 1], ix[k + 2]);
  const h = g.clone(); h.setIndex(keep);
  const s = new THREE.Scene(); s.background = new THREE.Color(d.skin.color); s.add(new THREE.Mesh(h, m), new THREE.AmbientLight());
  // Looking at the face from the front. z runs left to right, so the picture is not mirrored on the model.
  const c = new THREE.OrthographicCamera(-FACE.z[1], -FACE.z[0], FACE.y[1], FACE.y[0], 1, 80); c.position.set(50, 0, 0); c.lookAt(0, 0, 0);
  r.render(s, c);
  const flip = document.createElement("canvas"); flip.width = 1024; flip.height = 1216; const q = flip.getContext("2d"); q.translate(1024, 0); q.scale(-1, 1); q.drawImage(r.domElement, 0, 0);
  r.dispose(); return flip.toDataURL("image/webp", 0.88);
}

// ---- The courtyard ------------------------------------------------------------

// Where a picture has something on it, as a few boxes from 0 to 1, so the game never draws the empty parts
function filled(cv, across = 32, down = 16) {
  const c = document.createElement("canvas"); c.width = across * 8; c.height = down * 8; const g = c.getContext("2d"); g.drawImage(cv, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, open = new Map(), out = [];
  for (let r = 0; r <= down; r++) { const runs = new Set(); let from = -1;
    for (let q = 0; q <= across; q++) { let on = false; if (r < down && q < across) for (let i = 0; i < 64 && !on; i++) on = d[((r * 8 + (i >> 3)) * c.width + q * 8 + (i & 7)) * 4 + 3] > 2; if (on && from < 0) from = q; if (!on && from >= 0) { runs.add(`${from},${q}`); from = -1; } }
    for (const [k, top] of open) if (!runs.has(k)) { const [a, b] = k.split(","); out.push([a / across, top / down, b / across, r / down]); open.delete(k); } for (const k of runs) if (!open.has(k)) open.set(k, r); }
  return out;
}
export async function arena(LAYERS, FLOOR, place) {
  if (place) ({ layers: LAYERS, floor: FLOOR } = PLACES[place]);
  const cv = document.createElement("canvas"), st = new Stage(cv, place), eye = { x: 800, y: 200, z: 1005 }, out = {};
  if (place) { if (st.statues) { await st.ready(st.statues.char); st.addGuards(st.statues); } } else { await st.ready(7); st.startWorkers = () => {}; if (st.arena.children.every(o => !o.isGroup)) st.addStatues(); }
  const r = st.renderer; r.setPixelRatio(1); st.sky.intensity = place ? PLACES[place].light.fill : 0.62; st.shade.visible = false; st.flash.intensity = 0; st.sky3 = null;
  for (const [l, x, y, z] of [[st.key, -330, 620, 560], [st.rim, 260, 330, -620], [st.cold, 700, 240, 120]]) { l.target.position.set(800, 60, 0); l.position.set(800 + x, y, z); l.target.updateMatrixWorld(); }
  Object.assign(st.key.shadow.camera, { left: -1500, right: 1500, top: 1000, bottom: -500, far: 2400 }); st.key.shadow.camera.updateProjectionMatrix();
  st.lights.forEach(l => (l.intensity = place ? 26000 : 52000 * 0.9));
  st.scene.updateMatrixWorld(true);
  const all = st.arena.children.filter(o => !o.isLight), box = new THREE.Box3(), was = new Map(all.map(o => [o, o.material]));
  const show = pick => { let n = 0; for (const o of all) { const on = pick(o); n += on; o.traverse(k => k.isMesh && k.layers.set(on ? 0 : 5)); } return n; };
  const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = true; cam.position.set(eye.x, eye.y, eye.z); cam.updateMatrixWorld();
  st.key.shadow.camera.layers.enableAll();
  const bg = st.scene.background;
  for (const [name, L] of Object.entries(LAYERS)) {
    const n = show(o => { if (o === st.floorMesh || o.userData.live || o.userData.back) return false; if (L.only) return o.userData.tag === L.only; if (o.userData.tag) return false; box.setFromObject(o); const z = o.isInstancedMesh ? o.userData.at ?? -400 : (box.min.z + box.max.z) / 2; return z >= L.from && z < L.to; });
    const W = L.x[1] - L.x[0], H = L.y[1] - L.y[0]; r.setSize(L.w, Math.round(L.w * H / W), false);
    const near = 20, k = near / (eye.z - L.z);
    cam.projectionMatrix.makePerspective((L.x[0] - eye.x) * k, (L.x[1] - eye.x) * k, (L.y[1] - eye.y) * k, (L.y[0] - eye.y) * k, near, 6000); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    r.clippingPlanes = L.clip ? [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)] : []; // nothing below the floor it stands on
    st.scene.background = null; r.setClearColor(0, 0); r.render(st.scene, cam); out[name] = { url: cv.toDataURL("image/webp", 0.9), pieces: n, ...(place && { cut: { z: L.z, x: L.x, y: L.y, parts: filled(cv) } }) };
  }
  // The floor, unrolled: lit as seen from the usual camera, but drawn flat from above
  r.clippingPlanes = []; const f = st.floorMesh.material, X = FLOOR.x, Z = FLOOR.z;
  show(o => o === st.floorMesh);
  f.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
    { vec3 at=(modelMatrix*vec4(transformed,1.)).xyz; gl_Position=vec4((at.x-(${X[0]}.))/${X[1] - X[0]}.*2.-1.,1.-(at.z-(${Z[0]}.))/${Z[1] - Z[0]}.*2.,0.,1.); }`); };
  f.side = THREE.DoubleSide; f.needsUpdate = true; r.setSize(FLOOR.w, FLOOR.h, false); st.scene.background = bg; r.render(st.scene, cam); out.floor = { url: cv.toDataURL("image/webp", 0.9), pieces: 1 };
  // Moving things keep a plain picture of their own
  const img = (m, w, h, q = 0.9) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(m.image, 0, 0, w, h); return c.toDataURL("image/webp", q); };
  out.sky = { url: img(st.skyMesh.material.map, 2048, 1024), pieces: 1 }; if (!place) { out.banner = { url: img(st.banners[0].material.map, 256, 640), pieces: 1 }; out.mist = { url: img(st.mist[0].material.map, 256, 128), pieces: 1 }; } // the others borrow the mist
  return out;
}
