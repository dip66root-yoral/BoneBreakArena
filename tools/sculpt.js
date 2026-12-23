/*
 * sculpt.js: turns simple shapes into smooth 3D bodies.
 *
 * A body is described as a "distance field": a function that says how far any point
 * is from the surface. Muscles are ellipsoids that melt into each other, clothes are
 * the same surface pushed outwards inside a region. We then walk a grid and stretch a
 * skin of triangles over the places where the distance is zero.
 *
 * Model space: x is forward, y is up, z is the fighter's right-hand side.
 */
import * as THREE from "/vendor/three.module.js";

export const BONES = ["pelvis", "spine", "chest", "neck", "head", "armR", "foreR", "handR", "armL", "foreL", "handL", "thighR", "shinR", "footR", "thighL", "shinL", "footL"];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const LEFT = { 5: 8, 6: 9, 7: 10, 11: 14, 12: 15, 13: 16 };
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];

// Surface kinds understood by the shader below.
export const KIND = { skin: 0, cloth: 1, leather: 2, metal: 3, lava: 4, ice: 5, motley: 6, fur: 7, straw: 8, bone: 9, glow: 10, eye: 11 };

// ---- Shapes ------------------------------------------------------------------

const hyp = Math.hypot;
export const cone = (a, b, ra, rb = ra) => {
  const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az, l = bx * bx + by * by + bz * bz || 1e-6;
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az;
    let h = (px * bx + py * by + pz * bz) / l; h = h < 0 ? 0 : h > 1 ? 1 : h;
    return hyp(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  };
};
// An ellipsoid. `axis` tilts its long (y) side along a direction.
export const egg = (c, r, axis) => {
  const [cx, cy, cz] = c, [rx, ry, rz] = r;
  const m = axis ? frame(axis) : null;
  return (x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    if (m) { const a = px * m[0] + py * m[1] + pz * m[2], b = px * m[3] + py * m[4] + pz * m[5], d = px * m[6] + py * m[7] + pz * m[8]; px = a; py = b; pz = d; }
    const k0 = hyp(px / rx, py / ry, pz / rz), k1 = hyp(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
};
export const block = (c, h, round, axis) => {
  const [cx, cy, cz] = c, m = axis ? frame(axis) : null, hx = h[0] - round, hy = h[1] - round, hz = h[2] - round;
  return (x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    if (m) { const a = px * m[0] + py * m[1] + pz * m[2], b = px * m[3] + py * m[4] + pz * m[5], d = px * m[6] + py * m[7] + pz * m[8]; px = a; py = b; pz = d; }
    const qx = Math.abs(px) - hx, qy = Math.abs(py) - hy, qz = Math.abs(pz) - hz;
    return hyp(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
  };
};
// Flat elliptical band around the waist, wrist or neck.
export const hoop = (c, rx, rz, half, round = 0.6) => (x, y, z) => {
  const d = (hyp((x - c[0]) / rx, (z - c[2]) / rz) - 1) * Math.min(rx, rz), e = Math.abs(y - c[1]) - half;
  return Math.min(Math.max(d, e), 0) + hyp(Math.max(d + round, 0), Math.max(e + round, 0)) - round;
};
function frame(axis) { // rows: x, y (along the axis), z
  const l = hyp(...axis), y = axis.map(v => v / l);
  let x = [1 - y[0] * y[0], -y[0] * y[1], -y[0] * y[2]];
  const lx = hyp(...x) || 1; x = lx < 1e-3 ? [0, 1, 0] : x.map(v => v / lx);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return [...x, ...y, ...z];
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0); return Math.min(a, b) - h * h / (4 * k || 1); };

export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = t => t * t * (3 - 2 * t);
  const h = (a, b, c) => { let n = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const u = f(x - xi), v = f(y - yi), w = f(z - zi), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), u), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
           L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
}

// ---- Clay: a pile of shapes in layers -------------------------------------------

/*
 * Each layer has one material. Shapes inside a layer melt together by `melt`.
 * Shapes are given for the right side only; `both` mirrors them to the left.
 */
export class Clay {
  constructor() { this.layers = []; this.bones = []; }

  layer(material, melt = 0, rigid = false) {
    const l = { material, melt, rigid, parts: [], cuts: [], skin: null };
    this.layers.push(l);
    const api = {
      add: (bone, fn, opt = {}) => { l.parts.push({ bone, fn, both: opt.both !== false, melt: opt.melt }); return api; },
      cut: (fn, soft = 0.5) => { l.cuts.push({ fn, soft }); return api; },
      raw: l,
    };
    return api;
  }

  // Clothing that follows the body: the base layer pushed out by `grow` wherever inside(p) is below zero.
  garment(material, grow, inside) {
    const base = this.layers[0];
    const l = { material, melt: 0, rigid: false, parts: [], cuts: [], skin: { base, grow, inside } };
    this.layers.push(l);
    return l;
  }

  distLayer(l, x, y, z) {
    if (l.skin) {
      const out = l.skin.inside(x, y, z);
      if (out > 6) return out;
      const g = typeof l.skin.grow === "function" ? l.skin.grow(x, y, z) : l.skin.grow;
      return Math.max(this.distLayer(l.skin.base, x, y, z) - g, out);
    }
    if (l.cx === x && l.cy === y && l.cz === z) return l.cd;
    let d = 1e9;
    const az = Math.abs(z);
    for (const p of l.parts) { const e = p.fn(x, y, p.both ? az : z); const k = p.melt ?? l.melt; d = k ? smin(d, e, k) : Math.min(d, e); }
    for (const c of l.cuts) d = -smin(-d, c.fn(x, y, az, z), c.soft);
    l.cx = x; l.cy = y; l.cz = z; l.cd = d;
    return d;
  }

  dist(x, y, z) {
    let d = 1e9;
    for (const l of this.layers) { const e = this.distLayer(l, x, y, z); if (e < d) { d = e; this.hit = l; } }
    return d;
  }

  // Which bones move this point, and how strongly.
  weights(x, y, z, layer) {
    const az = Math.abs(z), near = {};
    const src = layer.rigid ? layer.parts : this.layers[0].parts.concat(layer.skin || layer === this.layers[0] ? [] : layer.parts);
    for (const p of src) {
      const b = z < 0 && p.both && LEFT[p.bone] ? LEFT[p.bone] : p.bone, d = p.fn(x, y, p.both ? az : z);
      if (!(near[b] < d)) near[b] = d;
    }
    const list = Object.entries(near).map(([b, d]) => [+b, d]).sort((a, b) => a[1] - b[1]);
    const [main, best] = list[0];
    if (layer.rigid) return [[main, 1]];
    const soft = 5.5, out = [];
    for (const [b, d] of list) {
      if (b !== main && PARENT[b] !== main && PARENT[main] !== b) continue;
      const w = 1 - (d - best) / soft;
      if (w > 0) out.push([b, w * w]);
      if (out.length === 4) break;
    }
    const sum = out.reduce((s, o) => s + o[1], 0);
    return out.map(([b, w]) => [b, w / sum]);
  }

  /*
   * Surface nets: one vertex in every grid cell the surface passes through, joined into quads.
   * paint(x, y, z, material) can recolor a point, for lips, tattoos and face paint.
   */
  mesh(min, max, step, paint) {
    const n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / step) + 1), [nx, ny, nz] = n;
    const grid = new Float32Array(nx * ny * nz).fill(99), at = (i, j, k) => i + nx * (j + ny * k);
    // Look at a coarse grid first and only fill in the blocks near the surface.
    const S = 4;
    for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
      const c = this.dist(min[0] + (i + S / 2) * step, min[1] + (j + S / 2) * step, min[2] + (k + S / 2) * step);
      const skip = Math.abs(c) > S * step * 1.5;
      for (let c2 = k; c2 < Math.min(k + S, nz); c2++) for (let b = j; b < Math.min(j + S, ny); b++) for (let a = i; a < Math.min(i + S, nx); a++)
        grid[at(a, b, c2)] = skip ? c : this.dist(min[0] + a * step, min[1] + b * step, min[2] + c2 * step);
    }
    const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const v = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { v[c] = grid[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])]; if (v[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (const [a, b] of edges) {
        if ((v[a] < 0) === (v[b] < 0)) continue;
        const t = v[a] / (v[a] - v[b]), A = corners[a], C = corners[b];
        x += A[0] + (C[0] - A[0]) * t; y += A[1] + (C[1] - A[1]) * t; z += A[2] + (C[2] - A[2]) * t; m++;
      }
      cell[at(i, j, k)] = pos.length / 3;
      pos.push(min[0] + (i + x / m) * step, min[1] + (j + y / m) * step, min[2] + (k + z / m) * step);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = grid[at(i, j, k)] < 0;
      if (o !== grid[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !o);
      if (o !== grid[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !o);
      if (o !== grid[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !o);
    }
    const count = pos.length / 3, normal = new Float32Array(count * 3), color = new Float32Array(count * 3), surf = new Float32Array(count * 4);
    const si = new Uint16Array(count * 4), sw = new Float32Array(count * 4), e = step * 0.35, tmp = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      let gx = this.dist(x + e, y, z) - this.dist(x - e, y, z), gy = this.dist(x, y + e, z) - this.dist(x, y - e, z), gz = this.dist(x, y, z + e) - this.dist(x, y, z - e);
      const l = hyp(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      normal.set([gx, gy, gz], i * 3);
      const d = Math.max(-step, Math.min(step, this.dist(x, y, z))), L = this.hit;
      pos[i * 3] -= gx * d; pos[i * 3 + 1] -= gy * d; pos[i * 3 + 2] -= gz * d;
      let mat = L.material;
      if (paint) mat = paint(x, y, z, mat) || mat;
      tmp.set(mat.color); color.set([tmp.r, tmp.g, tmp.b], i * 3);
      surf.set([mat.rough, mat.metal, mat.glow, mat.kind], i * 4);
      this.weights(x, y, z, L).forEach(([b, w], q) => { si[i * 4 + q] = b; sw[i * 4 + q] = w; });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    g.setAttribute("color", new THREE.BufferAttribute(color, 3));
    g.setAttribute("surf", new THREE.BufferAttribute(surf, 4));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    g.setIndex(idx);
    return g;
  }
}

export const mat = (color, kind = "cloth", rough = 0.8, metal = 0, glow = 0) => ({ color, kind: KIND[kind], rough, metal, glow });

// Gives an ordinary three.js shape the same surface data as sculpted parts.
export function dress(geometry, m) {
  const n = geometry.attributes.position.count, c = new THREE.Color(m.color), color = new Float32Array(n * 3), surf = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { color.set([c.r, c.g, c.b], i * 3); surf.set([m.rough, m.metal, m.glow, m.kind], i * 4); }
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("surf", new THREE.BufferAttribute(surf, 4));
  return geometry;
}

// The left-hand copy of a right-hand part.
export function mirrored(g) {
  const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, ix = m.index.array;
  for (let i = 0; i < p.count; i++) { p.setZ(i, -p.getZ(i)); n.setZ(i, -n.getZ(i)); }
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  return m;
}

// ---- One material for every surface ------------------------------------------------

const NOISE = `
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17; }
// Distance to the nearest crack between cells of rock
float crack(vec3 p){ vec3 i=floor(p),f=fract(p); float a=9.,b=9.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 o=vec3(x,y,z); vec3 c=o+vec3(h31(i+o),h31(i+o+17.),h31(i+o+43.))-f; float d=dot(c,c); if(d<a){b=a;a=d;}else if(d<b)b=d; }
  return sqrt(b)-sqrt(a); }
float bump(vec3 p,int k,float fine){
  if(k==0) return fb(p*.5)*.12+vn(p*2.8)*.05*fine+vn(p*5.5)*.03*fine;
  if(k==1||k==6) return fb(p*vec3(.32,.13,.32))*1.5+(sin(p.x*5.)+sin(p.y*5.)+sin(p.z*5.))*.012*fine;
  if(k==2) return fb(p*.3)*.42+(vn(p*2.2)*.16+crack(p*.95)*.13)*fine;
  if(k==3) return fb(p*.22)*.2+vn(p*vec3(3.,.4,3.))*.07*fine;
  if(k==4) return smoothstep(0.,.28,crack(p*.082))*3.2+fb(p*.3)*1.6;
  if(k==5) return crack(p*.16)*1.6;
  if(k==7) return vn(p*vec3(1.5,.35,1.5))*1.6;
  if(k==8) return sin(atan(p.z,p.x)*70.)*.25*fine+vn(p*1.4)*.3;
  if(k==9) return fb(p*.6)*.4;
  return 0.; }
`;

/*
 * Faces are drawn in the head's own space: p.x forward, p.y up, az sideways from the nose.
 * f holds the fighter's `face` options.
 */
const v3 = c => { const k = new THREE.Color(c); return `vec3(${[k.r, k.g, k.b].map(n => n.toFixed(4)).join()})`; };
const facePixels = f => `
  float eyeWet=0., paintGlow=0.;
  { vec3 p=vRest; float az=abs(p.z), px=max(length(fwidth(p.yz)),.02);
    #define line(d,w) (1.-smoothstep((w)-px,(w)+px,abs(d)))
    float ink=0., blush=0.; vec3 skin=${v3(f.skin)}*(.84+.3*fb(p*.22));
    if(kind==0){
      // Blood under the skin: nose, cheeks, ears and lids run warmer, the brow and jaw cooler
      float warm=smoothstep(9.6,11.6,p.x)*.5+(1.-smoothstep(1.,4.4,length(vec2(p.y+2.2,az-5.))))*.45+smoothstep(7.4,8.6,az)*.5;
      skin*=mix(vec3(1.),vec3(1.12,.84,.78),clamp(warm,0.,1.));
      ${f.stubble ? `skin*=mix(vec3(1.),vec3(.66,.67,.72),${f.stubble.toFixed(2)}*smoothstep(-3.6,-5.8,p.y+az*.25)*smoothstep(-16.,-11.,p.y)*(.6+.8*vn(p*5.)));` : ""}
      ${f.eyes === false ? "" : `float hollow=1.-smoothstep(.35,1.25,length(vec2((p.y-.7)/2.9,(az-3.3)/3.1))); if(p.x>4.) skin*=mix(vec3(1.),vec3(.6,.5,.5),hollow*.8);`}
      // Lips
      float g=${(f.grin || 0).toFixed(2)}, mouth=p.y+6.3-g*az*.42, wide=${f.fem ? "2.5" : "2.8"}+g*1.3, bow=clamp(1.-az/wide,0.,1.);
      if(p.x>6.){ float lip=smoothstep(-px,px,(mouth>0.?${f.fem ? "1.15" : ".8"}:${f.fem ? "1.35" : "1."})*sqrt(bow)-abs(mouth))*step(az,wide);
        skin=mix(skin,${v3(f.lips || "#7a4a3e")}*(.85+.3*vn(p*vec3(1.,1.,5.))),lip*${f.lips ? ".85" : ".6"}); skin*=1.-.8*line(mouth,.1)*step(az,wide+.2); roughness_=mix(roughness_,.5,lip); }
    }
    ${f.paint ? `if(kind==${f.inkOn || 0}){ ${f.paint} }` : ""}
    vec3 col=kind==0?skin:diffuseColor.rgb;
    float worn=ink*(.8+.2*smoothstep(.2,.5,fb(p*.9))); col=mix(col,${v3(f.ink || "#000")},worn); paintGlow=worn*${(f.inkGlow || 0).toFixed(2)};
    ${f.dot ? `col=mix(col,${v3(f.dot)},blush); paintGlow=max(paintGlow,blush);` : `col=mix(col,vec3(.2,.012,.014),blush*.85);`}
    ${f.eyes === false ? "" : `// Eyes: an almond opening, a wet white that darkens under the lid, a ringed iris
    if((kind==0||kind==11)&&p.x>4.6){
      float u=(az-3.32)/1.92, arch=max(0.,1.-u*u), mid=.5+u*.16, top=mid+${f.fem ? ".9" : ".7"}*pow(arch,.62), low=mid-.62*pow(arch,.8);
      float open=smoothstep(-px,px,min(top-p.y,p.y-low))*step(abs(u),1.);
      float r=length(vec2(p.y-.56,az-3.2))*.92; float a=atan(p.y-.58,az-3.2);
      vec3 white=mix(vec3(.46,.41,.38),vec3(.3,.15,.13),smoothstep(.45,1.,abs(u))*.8);
      vec3 iris=${v3(f.iris || "#5b3a22")}*(.55+.9*vn(vec3(a*7.,r*2.,1.)))*mix(1.5,.75,smoothstep(.3,.85,r));
      vec3 ball=mix(white,iris,1.-smoothstep(.8-px,.8+px,r)); ball=mix(ball,vec3(.012),line(r-.82,.1)*.75); ball=mix(ball,vec3(.006),1.-smoothstep(.34-px,.34+px,r));
      ball*=mix(.32,1.,smoothstep(0.,.62,top-p.y));
      ball+=vec3(.85)*(1.-smoothstep(.1,.1+px,length(vec2(p.y-.86,p.z-sign(p.z)*3.2+.26)))); // the light it catches
      float lash=line(p.y-top-.06,${f.fem ? ".26" : ".17"})*step(abs(u),${f.fem ? "1.12" : "1."}), rimLow=line(p.y-low,.09)*step(abs(u),1.), fold=line(p.y-top-.62,.1)*step(abs(u),1.05);
      if(kind==11) col=skin*vec3(.5,.4,.4);
      col*=1.-.4*fold; col=mix(col,vec3(.16,.06,.05),rimLow*.6); col=mix(col,ball,open); col=mix(col,vec3(.014,.01,.01),lash*.92);
      eyeWet=open*(1.-lash);
    }`}
    diffuseColor.rgb=col; }`;

export function makeMaterial(extra = {}, face = null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...extra });
  m.uniforms2 = { flash: { value: 0 }, tint: { value: new THREE.Color(0, 0, 0) }, tintAmount: { value: 0 }, clock: { value: 0 }, rim: { value: 1 }, second: { value: new THREE.Color("#c99a2e") } };
  m.customProgramCacheKey = () => face ? JSON.stringify(face) : "body";
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.uniforms2);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 surf; varying vec3 vSurf; flat varying float vKind; varying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf=surf.xyz; vKind=surf.w; vRest=position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSurf; flat varying float vKind; varying vec3 vRest; uniform float flash,tintAmount,clock,rim; uniform vec3 tint,second;\n" + NOISE)
      .replace("#include <color_fragment>", `#include <color_fragment>
        int kind=int(vKind+.5); float grime=fb(vRest*.16); float lava=0.; float roughness_=vSurf.x;
        if(kind==0) diffuseColor.rgb*=mix(vec3(.8,.74,.72),vec3(1.1,1.06,1.03),fb(vRest*.13))*(.92+.16*vn(vRest*.9));
        else if(kind==4){ lava=1.-smoothstep(.0,.085,crack(vRest*.082)+vn(vRest*.35)*.05); diffuseColor.rgb*=.55+.9*grime; }
        else if(kind==5) diffuseColor.rgb*=.75+.6*crack(vRest*.16);
        else if(kind==6){ vec2 q=vec2(atan(vRest.z,vRest.x)*4.4+vRest.z*.12,vRest.y*.115); float a=fract(q.x*.5+q.y),b=fract(q.x*.5-q.y); if((a<.5)!=(b<.5)) diffuseColor.rgb=second; diffuseColor.rgb*=.6+.6*grime; }
        else if(kind==3) diffuseColor.rgb*=.5+.75*grime;
        else if(kind<10) diffuseColor.rgb*=.55+.85*grime;` + (face ? facePixels(face) : ""))
      .replace("#include <roughnessmap_fragment>", `// Worn, not polished: only wet eyes and ice keep a sharp shine
        float roughnessFactor=kind==5?vSurf.x:clamp(roughness_+(grime-.5)*.3+(kind==0?.14:kind==2?.2:kind==3?.13:kind==7?.22:.08),.3,1.);
        ${face ? "roughnessFactor=mix(roughnessFactor,.16,eyeWet);" : ""}`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=vSurf.y;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 px=dFdx(vRest),py=dFdy(vRest); float w=max(length(px),length(py)),fine=1.-smoothstep(.12,.32,w),e=max(.12,w*.5),b0=bump(vRest,kind,fine);
          // Slope of the bumps, measured on the resting body so it never shimmers
          vec3 slope=vec3(bump(vRest+vec3(e,0,0),kind,fine),bump(vRest+vec3(0,e,0),kind,fine),bump(vRest+vec3(0,0,e),kind,fine)); slope=(slope-b0)/e; vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1);
          vec3 gr=sign(det)*(dot(slope,px)*r1+dot(slope,py)*r2); normal=normalize(abs(det)*normal-gr*.9); }`)
      .replace("#include <emissivemap_fragment>", `
        totalEmissiveRadiance+=diffuseColor.rgb*vSurf.z;
        totalEmissiveRadiance+=lava*second*(1.5+.5*sin(clock*2.+vRest.y*.09));
        if(kind==5) totalEmissiveRadiance+=diffuseColor.rgb*.16;
        ${face ? "totalEmissiveRadiance+=diffuseColor.rgb*(paintGlow+eyeWet*.1);" : ""}`)
      .replace("#include <opaque_fragment>", `
        { float facing=abs(dot(normalize(vViewPosition),normal)), edge=pow(1.-facing,2.5);
          // Moonlight from behind: red along the top and right, cold along the left
          float lit=pow(1.-facing,3.)*smoothstep(-.55,.35,normal.y+abs(normal.x)*.6);
          outgoingLight+=rim*lit*mix(vec3(.3,.48,.95),vec3(1.5,.42,.2),smoothstep(-.35,.25,normal.x+normal.y*.35))*(.35+diffuseColor.rgb*1.6);
          if(kind==0) outgoingLight+=diffuseColor.rgb*vec3(.10,.022,.012)*(1.-facing); // light bleeding through skin
          outgoingLight=mix(outgoingLight,tint*(.5+1.6*edge)+outgoingLight*.35,tintAmount); outgoingLight=mix(outgoingLight,vec3(1.,.8,.62),flash); }
        #include <opaque_fragment>`);
  };
  return m;
}
