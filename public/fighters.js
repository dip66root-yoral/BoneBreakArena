/*
 * fighters.js: loads the finished fighter models, colors them, and moves them.
 *
 * The models in models/ were sculpted ahead of time by the scripts in tools/, so the browser only
 * has to draw them. Each fighter is one mesh with 18 bones (the last one holds the weapon), plus one
 * mesh for all hanging cloth and hair.
 */
import * as THREE from "./vendor/three.module.js";

export const BONES = ["pelvis", "spine", "chest", "neck", "head", "armR", "foreR", "handR", "armL", "foreL", "handL", "thighR", "shinR", "footR", "thighL", "shinL", "footL", "weapon"];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const SPLAY = 38 * Math.PI / 180, LEG = 7 * Math.PI / 180, hyp = Math.hypot;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DEG = Math.PI / 180, X = V(), Y = V(), Z = V(), M = new THREE.Matrix4();
const basis = (out, x, y, z, p) => out.makeBasis(x, y, z).setPosition(p);

// ===== Loading =================================================================

const models = [];
let DETAILS = null;
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; };
// Fetched as data first, so it also works inside a sandboxed page
export const image = async url => { const at = URL.createObjectURL(await (await get(url)).blob()); try { return await new THREE.ImageLoader().loadAsync(at); } finally { URL.revokeObjectURL(at); } };
const picture = async url => { const t = new THREE.Texture(await image(url)); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

export const isLoaded = char => !!models[char];
export async function load(char, id) {
  DETAILS ??= get("models/fighters.json").then(r => r.json());
  const d = (await DETAILS)[char], [data, face] = await Promise.all([get(`models/${id}.bin`).then(r => r.arrayBuffer()), d.face ? picture(`models/${id}.webp`) : null]);
  const [n, m, few] = new Uint32Array(data, 0, 3), g = new THREE.BufferGeometry(); let at = 12;
  const part = (name, Type, size, unit) => { g.setAttribute(name, new THREE.BufferAttribute(new Type(data, at, n * size), size, unit)); at += n * size * Type.BYTES_PER_ELEMENT; };
  part("position", Float32Array, 3); part("face", Uint16Array, 4, true); part("normal", Int8Array, 4, true); part("tone", Uint8Array, 4, true);
  part("surf", Uint8Array, 4); part("skinIndex", Uint8Array, 4); part("skinWeight", Uint8Array, 4, true);
  const Type = n < 65536 ? Uint16Array : Uint32Array; // two sets of triangles: the full one, then a simpler one
  g.setIndex(new THREE.BufferAttribute(options.lite ? new Type(data, at + m * Type.BYTES_PER_ELEMENT, few) : new Type(data, at, m), 1));
  models[char] = { d, body: g, face, rest: restMatrices(d) };
}

// Where every bone sits in the unposed model
function restMatrices(o) {
  const list = BONES.map(() => new THREE.Matrix4()), step = (p, d, t) => p.map((v, i) => v + d[i] * t);
  const armD = [0, -Math.cos(SPLAY), Math.sin(SPLAY)], legD = [0, -Math.cos(LEG), Math.sin(LEG)], T = o.torso;
  const sh = [0, T * 0.88, o.sw], el = step(sh, armD, o.arm), wr = step(el, armD, o.fore), hip = [0, -2, o.hw], kn = step(hip, legD, o.thigh), an = step(kn, legD, o.shin);
  const limb = (i, p, d, side) => { Y.set(-d[0], -d[1], -d[2] * side); X.set(1, 0, 0); Z.crossVectors(X, Y); basis(list[i], X, Y, Z, V(p[0], p[1], p[2] * side)); };
  list[B.spine].setPosition(0, T * 0.2, 0); list[B.chest].setPosition(0, T * 0.5, 0); list[B.neck].setPosition(0, T, 0); list[B.head].setPosition(0, T + o.neck, 0);
  for (const [s, k] of [[1, 0], [-1, 3]]) {
    limb(5 + k, sh, armD, s); limb(6 + k, el, armD, s); limb(7 + k, wr, armD, s);
    limb(11 + k, hip, legD, s); limb(12 + k, kn, legD, s);
    list[13 + k].setPosition(an[0], an[1], an[2] * s);
  }
  return list;
}

// ===== Colors and light ===========================================================

// Darker towards the corners of the screen. Every material adds this itself, which costs almost nothing.
export const shared = { screen: { value: new THREE.Vector2(1280, 720) }, flashAt: { value: V() }, flashColor: { value: new THREE.Color(0, 0, 0) }, fill: { value: 1 }, noise: { value: null } };
export const options = { lite: false }; // true when there is no graphics chip to use: leaves out the finest detail
export const VIGNETTE = `uniform vec2 screen; vec3 corners(vec3 c){ vec2 q=(gl_FragCoord.xy/screen-vec2(.5,.48))*vec2(1.,.62); return c*(1.-.8*smoothstep(.2,.66,length(q))); }`;

// A small block of repeating noise: smooth, fine, and cracks. Looking it up is far cheaper than working it out per pixel.
function noiseBlock(size = 32) {
  const hash = (x, y, z, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
  const value = (x, y, z, P, s) => { x *= P; y *= P; z *= P; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(x - i), v = ease(y - j), w = ease(z - k), h = (a, b, c) => hash((i + a) % P, (j + b) % P, (k + c) % P, s);
    return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w); };
  const crack = (x, y, z, P) => { x *= P; y *= P; z *= P; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9;
    for (let c = -1; c < 2; c++) for (let e = -1; e < 2; e++) for (let f = -1; f < 2; f++) { const q = (i + c + P) % P, r = (j + e + P) % P, s = (k + f + P) % P, d = (i + c + hash(q, r, s, 7) - x) ** 2 + (j + e + hash(q, r, s, 8) - y) ** 2 + (k + f + hash(q, r, s, 9) - z) ** 2; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    return Math.sqrt(b) - Math.sqrt(a); };
  const out = new Uint8Array(size ** 3 * 4); let o = 0;
  for (let k = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / size, y = j / size, z = k / size;
    out[o++] = 255 * (value(x, y, z, 4, 1) * 0.55 + value(x, y, z, 8, 2) * 0.3 + value(x, y, z, 16, 3) * 0.15); out[o++] = 255 * value(x, y, z, 16, 4); out[o++] = 255 * Math.min(1, crack(x, y, z, 4)); out[o++] = 255 * value(x, y, z, 8, 5);
  }
  const t = new THREE.Data3DTexture(out, size, size, size); t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/*
 * One small shader for every fighter. Light comes from fixed directions (the camera never turns), so
 * there are no shadow maps: how much light reaches each fold was measured when the model was made.
 * Surface kinds: 0 skin, 1 cloth, 2 leather, 3 metal, 4 lava, 5 ice, 6 motley, 7 fur, 8 straw, 9 bone, 10 glow, 11 eye.
 */
const VERTEX = `
attribute vec4 tone, surf; varying float vBend; varying vec4 vTone; varying vec3 vSurf, vRest, vNorm, vEye; flat varying float vKind; varying vec3 vFace;
#ifdef CLOTH
  varying mat3 vTurn;
#else
  attribute vec4 face; varying mat3 vTurn;
  #include <skinning_pars_vertex>
#endif
void main(){
  vTone=tone; vSurf=vec3(surf.xy/255.,surf.z/40.); vKind=surf.w; vRest=position; vNorm=normal; vFace=vec3(0.); vBend=0.;
  vec4 p=vec4(position,1.);
  #ifdef CLOTH
    vTurn=mat3(modelViewMatrix); vRest=vec3(uv*vec2(30.,60.),0.);
  #else
    vFace=face.xyz; vBend=face.w*2.-1.;
    #include <skinbase_vertex>
    mat4 bones=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix;
    p=bones*p; vTurn=mat3(modelViewMatrix)*mat3(bones);
  #endif
  vec4 e=modelViewMatrix*vec4(p.xyz,1.); vEye=e.xyz; gl_Position=projectionMatrix*e;
}`;
const FRAGMENT = `
precision highp sampler3D;
varying float vBend; varying vec4 vTone; varying vec3 vSurf, vRest, vNorm, vEye, vFace; flat varying float vKind; varying mat3 vTurn;
uniform sampler3D noise; uniform sampler2D faceMap; uniform vec3 second, alt, tint, flashAt, flashColor; uniform float tintAmount, flash, clock, fill;
${VIGNETTE}
const vec3 KEY=vec3(-.367,.690,.623), COLD=vec3(.935,.32,.16), RIM=vec3(.347,.441,-.828);
void main(){
  int kind=int(vKind+.5);
  vec4 big=texture(noise,vRest*.021), small=texture(noise,vRest*.083);
  #ifdef LITE
    vec4 tiny=small;
  #else
    vec4 tiny=texture(noise,vRest*.27);
  #endif
 
  float grime=big.r*.65+small.r*.35, height=small.r*.6+small.g*.4, deep=.5, lava=0., fold=max(-vBend,0.), edge=max(vBend,0.), shadeIn=.6;
  vec3 col=vTone.rgb*vTone.rgb; float rough=vSurf.x, metal=vSurf.y, shine=.5;
  if(kind==0){ // skin: blotches, pores, a film of sweat
    col*=mix(vec3(.74,.64,.61),vec3(1.12,1.08,1.05),smoothstep(.25,.75,big.r))*(.86+.28*tiny.r); col*=mix(vec3(1.),vec3(.62,.36,.31),fold*.9);
    height=height*.5+tiny.g*.35; rough+=.06+.18*(small.a-.5); deep=.13; shadeIn=.35; }
  else if(kind==4){ float c=texture(noise,vRest*.0205).b; lava=1.-smoothstep(.02,.12,c+small.g*.03); col*=.55+.9*grime; height=min(c*2.,.8); deep=.8; }
  else if(kind==5){ height=big.b; col*=.75+.6*big.b; deep=1.1; rough-=.05; }
  else if(kind==6){ vec2 q=vec2(atan(vRest.z,vRest.x)*4.4+vRest.z*.12,vRest.y*.115); float a=fract(q.x*.5+q.y),b=fract(q.x*.5-q.y); if((a<.5)!=(b<.5)) col=second; col*=.6+.6*grime; }
  else if(kind==7){ col*=.55+.85*texture(noise,vRest*vec3(.12,.03,.12)).r; rough+=.2; deep=1.3; }
  else if(kind==3){ float scratch=texture(noise,vRest*vec3(.5,.03,.5)).g; col*=.5+.65*grime; col=mix(col,col*1.9+.05,smoothstep(.22,.7,edge+(small.g-.5)*.5)); rough+=.12-.2*edge+.2*(scratch-.5); height=height*.35+scratch*.2; deep=.2; shadeIn=.9; }
  else if(kind==1){ // cloth: fades on the ridges, dirt in the folds, woven threads up close
    float gray=dot(col,vec3(.3,.55,.15)), near=1.-smoothstep(.25,.7,length(fwidth(vRest))); vec3 thread=sin(vRest*vec3(5.2,7.4,5.2));
    col=mix(vec3(gray),col,.8)*(.42+1.05*grime)*(.88+.24*tiny.r); col+=(gray*.28+.008)*smoothstep(.12,.6,edge+(small.r-.5)*.35);
    height=height*.7+tiny.r*.35+(thread.x+thread.y+thread.z)*.05*near; rough=max(rough,.8)+.1; deep=.5; shadeIn=.85; }
  else if(kind==2){ col*=.4+1.*grime; col+=(col*.9+.02)*smoothstep(.15,.6,edge+(small.g-.5)*.4); height=height*.5+tiny.b*.5; rough+=.1-.12*edge; deep=.55; shadeIn=.9; }
  else if(kind<10){ col*=.5+.9*grime; height=height*.6+tiny.r*.4; rough+=.12; deep=.8; }
  if(kind!=4) col*=1.-shadeIn*fold;
  if(vFace.z>.01) col=mix(col,texture(faceMap,vFace.xy).rgb,vFace.z);
  if(kind==11) rough=.2;
  col*=alt;

  // Small bumps, from how the noise changes between neighboring pixels
  vec3 n=normalize(vTurn*vNorm); if(!gl_FrontFacing) n=-n;
  #ifndef LITE
  vec3 dx=dFdx(vEye), dy=dFdy(vEye), r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1);
  vec3 slope=sign(det)*(dFdx(height)*r1+dFdy(height)*r2)*deep*1.1; n=normalize(max(abs(det),1e-6)*n-clamp(slope,-abs(det)*.7,abs(det)*.7));
  #endif

  vec3 v=normalize(-vEye), r=reflect(-v,n); float ao=vTone.a*(1.-.55*fold); ao*=mix(ao,1.,.45); float facing=max(dot(n,v),0.), a=clamp(rough+(grime-.5)*.25,.18,1.); a*=a;
  float key=max(dot(n,KEY),0.)*mix(ao,1.,.35), cold=max(dot(n,COLD),0.)*ao, back=max(dot(n,RIM),0.);
  vec3 light=vec3(1.,.80,.62)*key*1.3+vec3(.30,.42,.85)*cold*.2+vec3(1.,.2,.1)*back*.8+mix(vec3(.035,.016,.014),vec3(.25,.265,.34),n.y*.5+.5)*ao*fill*.62;
  vec3 to=flashAt-vEye; float far=length(to); light+=flashColor*(.35+.65*max(dot(n,to/far),0.))/(1.+far*far*.00006);
  vec3 f0=mix(vec3(.04),col,metal), out3=col*(1.-metal)*light;
  // Shine: the lamps, and a dark warm room around them
  float e=2./(a*a+.002); vec3 gloss=vec3(0.);
  float s1=max(dot(n,normalize(KEY+v)),0.), s2=max(dot(n,normalize(RIM+v)),0.), s3=max(dot(n,normalize(COLD+v)),0.);
  gloss+=vec3(1.,.77,.58)*pow(s1,e)*key*(e+2.)*.11+vec3(1.,.2,.09)*pow(s2,e)*back*(e+2.)*.09+vec3(.21,.35,1.)*pow(s3,e)*cold*(e+2.)*.05;
  float w=mix(26.,2.,sqrt(a)), k=mix(1.,.28,sqrt(a));
  vec3 room=vec3(.05,.036,.04)+vec3(1.,.72,.5)*pow(max(dot(r,normalize(vec3(-3.,3.5,3.))),0.),w)*1.5*k+vec3(1.,.2,.07)*pow(max(dot(r,normalize(vec3(4.,1.5,-3.))),0.),w)*1.9*k+vec3(.3,.42,1.)*pow(max(dot(r,normalize(vec3(3.,3.,3.))),0.),w)*.5*k;
  out3+=(gloss+room*ao)*(f0+(1.-f0)*pow(1.-facing,5.)*(1.-a)*.6);

  // Moonlight from behind: red along the top and right, cold along the left
  float lit=pow(1.-facing,3.)*smoothstep(-.55,.35,n.y+abs(n.x)*.6);
  out3+=lit*mix(vec3(.26,.36,.6),vec3(1.4,.42,.22),smoothstep(-.35,.25,n.x+n.y*.35))*(.16+col*1.7)*mix(ao,1.,.4);
  if(kind==0) out3+=col*vec3(.10,.022,.012)*(1.-facing);
  out3+=col*vSurf.z+lava*second*(1.5+.5*sin(clock*2.+vRest.y*.09)); if(kind==5) out3+=col*.16;
  out3=mix(out3,tint*(.5+1.6*pow(1.-facing,2.5))+out3*.35,tintAmount); out3=mix(out3,vec3(1.,.8,.62),flash);
  gl_FragColor=vec4(out3,1.);
  #include <tonemapping_fragment>
  gl_FragColor.rgb=corners(gl_FragColor.rgb);
  #include <colorspace_fragment>
}`;
let blank = null;
function material(d, face, alt, cloth) {
  shared.noise.value ??= noiseBlock();
  if (!blank) { blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true; }
  const c = x => ({ value: new THREE.Color(x) });
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: { ...(cloth && { CLOTH: "" }), ...(options.lite && { LITE: "" }) }, side: cloth ? THREE.DoubleSide : THREE.FrontSide,
    transparent: true, blending: THREE.NoBlending, // solid, but drawn after the courtyard's layers
    uniforms: { ...shared, faceMap: { value: face || blank }, second: c(alt && d.lava ? "#2aa8ff" : alt ? "#e8e0d0" : d.second), alt: { value: alt ? new THREE.Color("#8fb0e8").lerp(new THREE.Color("#fff"), 0.15) : new THREE.Color(1, 1, 1) },
      tint: c("#000"), tintAmount: { value: 0 }, flash: { value: 0 }, clock: { value: 0 } },
  });
}

// ===== Posing ====================================================================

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

export class Fighter3D {
  constructor(char, alt, shadow) {
    const { d, body, face, rest } = models[char];
    this.char = char; this.d = d; this.blade = 0; this.lift = 0; // the angle the weapon really has, and how far off the ground the fighter is
    this.root = new THREE.Group();
    this.materials = [material(d, face, alt, false), material(d, null, alt, true)];

    this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.root.add(b); return b; });
    const mesh = new THREE.SkinnedMesh(body, this.materials[0]);
    mesh.bind(new THREE.Skeleton(this.bones, rest.map(m => m.clone().invert())), new THREE.Matrix4());
    mesh.frustumCulled = false; this.root.add(mesh);
    this.pose3 = { p: BONES.map(() => V()), m: BONES.map(() => new THREE.Matrix4()), q: new THREE.Quaternion(), q2: new THREE.Quaternion() };
    if (d.cloth.length) this.root.add((this.cloth = new Cloth(d.cloth, this.materials[1])).mesh);

    // Soft dark patches where the body meets the floor. They stay on the ground when the fighter leaves it.
    this.contact = [1, 1, 0.85].map((o, i) => {
      const m = new THREE.MeshBasicMaterial({ map: shadow, color: "#000", transparent: true, depthWrite: false, opacity: o, side: THREE.DoubleSide });
      const k = new THREE.Mesh(new THREE.PlaneGeometry(i < 2 ? 74 : 230, i < 2 ? 40 : 96).rotateX(-Math.PI / 2), m); k.frustumCulled = false; k.renderOrder = 8; k.userData.strong = o; this.root.add(k); return k;
    });
  }
  updateShadows() {
    const { p } = this.pose3, size = this.root.scale.y, air = this.root.position.y / size;
    this.contact.forEach((k, i) => {
      const at = p[[13, 16, 0][i]], high = i < 2 ? air + at.y - 9.5 : air;
      k.position.set(at.x + (i < 2 ? 4 : 0), 0.7 + i * 0.1 - air, at.z); k.visible = air >= 0;
      k.material.opacity = k.userData.strong * Math.max(0, 1 - Math.max(0, high) / (i < 2 ? 34 : 260)); const s = 1 + Math.max(0, high) / 160; k.scale.set(s, 1, s);
    });
  }

  // move: how far the fighter travelled since last time, in facing direction
  // shift: hips leaning over the feet; breath: -1 to 1
  setPose(pose, clock, move, shift = 0, breath = 0) {
    solve(pose, this.d, this.pose3);
    const { p, m } = this.pose3;
    for (let i = 0; i < 17; i++) { p[i].x += shift; m[i].elements[12] += shift; this.bones[i].matrix.copy(m[i]); }
    this.bones[B.chest].matrix.scale(X.set(1 + 0.022 * breath, 1 + 0.006 * breath, 1 + 0.014 * breath));
    if (this.d.weapon) { // the grip sits inside the near fist
      M.copy(m[7]).multiply(GRIP.makeTranslation(1.4, -5.5 * (this.d.fem ? 0.86 : 1), 0));
      let a = (pose[10] - pose[11]) * DEG; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      const room = Math.max(-1, Math.min(1, (p[7].y + this.lift - 2) / 90)), least = Math.acos(room); // a blade swung low skims the floor instead of cutting into it
      if (Math.abs(a) < least) a = (a < 0 ? -1 : 1) * least;
      this.blade = a;
      this.bones[17].matrix.makeRotationFromEuler(TURN.set(0, 0.12, a - Math.PI, "YXZ")).setPosition(X.setFromMatrixPosition(M));
    }
    if (this.cloth) this.cloth.swing(this.pose3, clock, move, this.d);
    this.clock = clock;
  }
  // Called once per picture, just before drawing
  finish() {
    if (this.cloth) this.cloth.build(this.clock);
    for (const m of this.materials) m.uniforms.clock.value = this.clock / 60;
  }

  effect(flash, tint, amount) {
    for (const m of this.materials) { m.uniforms.flash.value = flash; m.uniforms.tintAmount.value = amount; if (tint) m.uniforms.tint.value.set(tint); }
  }
}
const GRIP = new THREE.Matrix4(), TURN = new THREE.Euler();

// Hanging cloth, scarves and braids: chains of points that swing, with a cross-section swept along them.
// All the pieces of one fighter share a single mesh.
const ROUND = 8;
class Cloth {
  constructor(list, material) {
    const total = list.reduce((s, c) => s + c.n, 0) * ROUND, g = (this.geometry = new THREE.BufferGeometry()), idx = [], tone = new Uint8Array(total * 4), surf = new Uint8Array(total * 4), uv = new Float32Array(total * 2);
    let base = 0;
    this.strips = list.map(c => {
      const s = new Strip(c, base);
      for (let i = 0; i < c.n; i++) for (let j = 0; j < ROUND; j++) {
        const o = base + i * ROUND + j, m = c.trim && i >= c.n - 2 ? c.trim : c.color, k = new THREE.Color(m.color);
        tone.set([k.r, k.g, k.b].map(v => Math.sqrt(v) * 255), o * 4); tone[o * 4 + 3] = 215; surf.set([m.rough * 255, m.metal * 255, 0, m.kind], o * 4); uv.set([Math.abs(j - ROUND / 2) / ROUND * c.wide * 0.13, i * c.step / 60], o * 2);
        if (i < c.n - 1) { const b = base + i * ROUND + (j + 1) % ROUND; idx.push(o, o + ROUND, b, b, o + ROUND, b + ROUND); }
      }
      base += c.n * ROUND;
      return s;
    });
    const live = () => new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", live()); g.setAttribute("normal", live()); g.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true)); g.setAttribute("surf", new THREE.BufferAttribute(surf, 4)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false;
  }
  swing(P, clock, move, o) { for (const s of this.strips) s.swing(P, clock, move, o); }
  build(clock) {
    const { position: p, normal: n } = this.geometry.attributes;
    for (const s of this.strips) s.build(p.array, n.array, clock);
    p.needsUpdate = n.needsUpdate = true;
  }
}

class Strip {
  constructor(c, base) { this.c = c; this.base = base; this.pts = null; this.bone = B[c.at]; this.wide = V(); }
  swing(P, clock, move, o) {
    const { c } = this, R = P.m[this.bone], a = V(c.x, c.y, c.z).applyMatrix4(R), n = c.n, float = c.float || 0;
    const wide = this.wide.set(0, 0, 1).transformDirection(R); if (c.turn) wide.set(1, 0, 0).transformDirection(R).setY(0).normalize();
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
  }

  build(pos, nor, clock) {
    const { c, pts, wide } = this, n = c.n, t = X, f = Y, s = Z, thick = c.thick || 0.75;
    if (!pts) return;
    for (let i = 0; i < n; i++) {
      const p = pts[i], A = pts[Math.max(0, i - 1)], C = pts[Math.min(n - 1, i + 1)], u = i / (n - 1);
      t.set(C.x - A.x, C.y - A.y, C.z - A.z).normalize(); f.crossVectors(wide, t).normalize(); s.crossVectors(t, f).normalize();
      const ends = i === n - 1 ? 0.55 : 1, taper = c.taper ? 1 - (1 - c.taper) * u : 1 + 0.22 * u, W = c.wide * taper * ends, H = thick * (c.thick ? taper : 1) * ends;
      for (let j = 0; j < ROUND; j++) {
        const q = j / ROUND * Math.PI * 2, ca = Math.cos(q), sa = Math.sin(q), curl = c.thick ? 0 : Math.sin(ca * 5 + i * 0.35 + clock * 0.03) * 0.9 * u + ca * ca * -1.6;
        const k = (this.base + i * ROUND + j) * 3;
        pos[k] = p.x + s.x * W * ca + f.x * (H * sa + curl); pos[k + 1] = p.y + s.y * W * ca + f.y * (H * sa + curl); pos[k + 2] = p.z + s.z * W * ca + f.z * (H * sa + curl);
        const slope = c.thick ? 0 : Math.cos(ca * 5 + i * 0.35 + clock * 0.03) * 0.5 * u;
        const nf = sa / H, ns = ca / W - slope * sa, l = 1 / (hyp(nf, ns) || 1);
        nor[k] = (f.x * nf + s.x * ns) * l; nor[k + 1] = (f.y * nf + s.y * ns) * l; nor[k + 2] = (f.z * nf + s.z * ns) * l;
      }
    }
  }
}
