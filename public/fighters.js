/*
 * fighters.js: loads the finished fighter models, colors them, and moves them.
 *
 * The models in models/ were sculpted ahead of time by the scripts in tools/, so the browser only
 * has to draw them. Each fighter is one mesh with 19 bones (the last two hold what is in the hands), plus one
 * mesh for all hanging cloth and hair.
 */
import * as THREE from "./vendor/three.module.js";

export const BONES = ["pelvis", "spine", "chest", "neck", "head", "armR", "foreR", "handR", "armL", "foreL", "handL", "thighR", "shinR", "footR", "thighL", "shinL", "footL", "weapon", "weaponL"];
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

export const details = url => get(url).then(r => r.json());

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
  const flat = new THREE.BufferGeometry(); // the simpler triangles are plenty for a shadow
  for (const k of ["position", "skinIndex", "skinWeight"]) flat.setAttribute(k, g.attributes[k]);
  flat.setIndex(new THREE.BufferAttribute(new Type(data, at + m * Type.BYTES_PER_ELEMENT, few), 1));
  models[char] = { d, body: g, flat, face, rest: restMatrices(d) };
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
export const shared = { screen: { value: new THREE.Vector2(1280, 720) }, flashAt: { value: V() }, flashColor: { value: new THREE.Color(0, 0, 0) }, fill: { value: 1 }, noise: { value: null },
  sun: { value: new THREE.Matrix4() }, sunMap: { value: null }, sunSpot: { value: new THREE.Vector2(1, 1) }, sunOn: { value: 0 }, detail: { value: 1 }, lamps: { value: [V(), V(), V()] }, // the shadow picture, see stage.js
  lamp: { value: [V(1, 1, 1), V(1, 1, 1), V(1, 1, 1), V(1, 1, 1)] } }; // how the arena changes the light on a fighter: from the front, from behind, from the side, from all around
export const options = { lite: false }; // true when there is no graphics chip to use: leaves out the finest detail
// Where the main lamp hangs. Fighters throw shadows on themselves, on each other and on the floor along this line.
export const LAMP = V(-0.367, 0.690, 0.623).normalize();
// How much of the lamp reaches a spot: sunSpot is one unit of the arena, measured in the shadow picture
export const LAMPS = [V(-0.367, 0.690, 0.623), V(0.935, 0.32, 0.16), V(0.347, 0.441, -0.828)]; // the main lamp, the cold one, the one behind
export const SUNLIT = `uniform highp sampler2DShadow sunMap; uniform vec2 sunSpot; uniform float sunOn;
  float tap(vec3 p, vec2 o){ return texture(sunMap,vec3(p.xy+o*sunSpot,p.z)); }`;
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
 * One small shader for every fighter. The lamps hang in fixed places. How much light reaches each fold was measured when the
 * model was made; what one part of the body throws on another comes from the shadow picture made in stage.js.
 * Surface kinds: 0 skin, 1 cloth, 2 leather, 3 metal, 4 lava, 5 ice, 6 motley, 7 fur, 8 straw, 9 bone, 10 glow, 11 eye.
 */
// A finishing move can cut a fighter apart. Every piece is the same body, showing only what belongs to that piece: what hangs on
// its own bones, and on its side of a straight cut (measured in the unposed model). `part` then moves it, as one solid thing.
const PIECE_VERTEX = `
#ifdef PIECE
  uniform mat4 part; uniform float own[19], bias[19], side; uniform vec4 plane; varying float vOwn, vSide;
  void mine(){ ivec4 b=ivec4(skinIndex+.5); vOwn=skinWeight.x*own[b.x]+skinWeight.y*own[b.y]+skinWeight.z*own[b.z]+skinWeight.w*own[b.w];
    vSide=side==0.?1.:side*(dot(position,plane.xyz)-plane.w+300.*(skinWeight.x*bias[b.x]+skinWeight.y*bias[b.y]+skinWeight.z*bias[b.z]+skinWeight.w*bias[b.w])); }
#endif`, PIECE_FRAGMENT = `
#ifdef PIECE
  varying float vOwn, vSide; uniform vec3 inside, insideGlow;
#endif`;
// Where a blow lands, the body gives way and trembles. blow: the spot in the arena and how hard; push: which way
const DENT = `
  uniform vec4 blow; uniform vec3 push;
  vec3 dent(vec3 at){ if(blow.w==0.) return vec3(0.); vec3 off=at-blow.xyz; return push*blow.w*exp(-dot(off,off)*.0017); }`;
const VERTEX = PIECE_VERTEX + DENT + `
attribute vec4 tone, surf; varying float vBend, vWrinkle, vGround; varying vec4 vTone; varying vec3 vSurf, vRest, vNorm, vEye; flat varying float vKind; varying vec3 vFace;
#ifdef CLOTH
  varying mat3 vTurn;
#else
  attribute vec4 face; varying mat3 vTurn;
  #include <skinning_pars_vertex>
#endif
#ifndef LITE
  uniform mat4 sun; varying vec3 vSun;
#endif
void main(){
  vTone=tone; vSurf=vec3(surf.xy/255.,surf.z/40.); vKind=surf.w; vRest=position; vNorm=normal; vFace=vec3(0.); vBend=vWrinkle=0.;
  vec4 p=vec4(position,1.);
  #ifdef CLOTH
    vTurn=mat3(modelViewMatrix); vRest=vec3(uv*vec2(30.,60.),0.);
  #else
    vFace=face.xyz; vBend=face.w*2.-1.;
    #include <skinbase_vertex>
    mat4 bones=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix;
    p=bones*p; vTurn=mat3(modelViewMatrix)*mat3(bones);
    #ifdef PIECE
      p=part*p; vTurn=mat3(modelViewMatrix)*mat3(part)*mat3(bones); mine();
    #endif
    vWrinkle=min(1.,skinWeight.y*2.4)*min(1.,length(mat3(boneMatX)[1]-mat3(boneMatY)[1])*.9); // cloth creases where a joint really bends
  #endif
  vec3 at=(modelMatrix*vec4(p.xyz,1.)).xyz; at+=dent(at); vec4 e=viewMatrix*vec4(at,1.); vEye=e.xyz; vGround=at.y; gl_Position=projectionMatrix*e;
  #ifndef LITE
    vec3 out3=normalize((vec4(normalize(vTurn*normal),0.)*viewMatrix).xyz); vSun=(sun*vec4(at+out3*2.,1.)).xyz*.5+.5; vSun.z-=.0015;
  #endif
}`;
const FRAGMENT = `
precision highp sampler3D; precision highp sampler2DShadow;` + PIECE_FRAGMENT + `
varying float vBend, vWrinkle, vGround; varying vec4 vTone; varying vec3 vSurf, vRest, vNorm, vEye, vFace; flat varying float vKind; varying mat3 vTurn;
uniform sampler3D noise; uniform sampler2D faceMap; uniform vec3 second, alt, tint, flashAt, flashColor; uniform float tintAmount, flash, clock, fill, worn; uniform vec2 mood; uniform vec3 lamp[4], blood; uniform vec4 wound[4]; uniform vec3 lamps[3]; uniform float detail, hurt;
${VIGNETTE}
#ifndef LITE
  varying vec3 vSun; ${SUNLIT}
#endif
void main(){
  vec3 KEY=lamps[0], COLD=lamps[1], RIM=lamps[2]; // the lamps stay where they are when the camera moves
  #ifdef PIECE
    if(vOwn<.5||vSide<0.) discard;
    if(!gl_FrontFacing){ // looking into the cut: flat and even, so the empty shell looks like a solid one
      float m=texture(noise,vRest*.05).r*.6+texture(noise,vRest*.19).g*.4;
      vec3 cut=inside*(.25+1.5*smoothstep(.3,.7,m))*(.5+.35*lamp[0])*(.65+.35*smoothstep(-20.,60.,vGround))+insideGlow*(.5+1.2*m);
      gl_FragColor=vec4(cut,1.);
      #include <tonemapping_fragment>
      gl_FragColor.rgb=corners(gl_FragColor.rgb);
      #include <colorspace_fragment>
      return; }
  #endif
  int kind=int(vKind+.5);
  vec4 big=texture(noise,vRest*.021), small=texture(noise,vRest*.083);
  #ifdef LITE
    vec4 tiny=small;
  #else
    vec4 tiny=texture(noise,vRest*.27);
  #endif
 
  #ifdef LITE
    vec4 fine=small;
  #else
    vec4 fine=vec4(.5); vec3 step_=fwidth(vRest); float close=detail*(1.-smoothstep(.35,.9,length(step_))); if(close>.01) fine=mix(fine,textureGrad(noise,vRest*.83,dFdx(vRest)*.83,dFdy(vRest)*.83),close); // pores and grain, only when the camera is close enough
  #endif
  #ifdef TOON
    fine=vec4(.5); big=small=tiny=vec4(.5); // a cartoon has no pores and no dirt
  #endif
  float grime=big.r*.65+small.r*.35, height=small.r*.6+small.g*.4, deep=.5, lava=0., sweat=0., fold=max(-vBend,0.), edge=max(vBend,0.), shadeIn=.6;
  vec3 col=vTone.rgb*vTone.rgb; float rough=vSurf.x, metal=vSurf.y, shine=.5;
  if(kind==0){ // skin: blotches, pores, a film of sweat
    col*=mix(vec3(.72,.58,.53),vec3(1.12,1.07,1.03),smoothstep(.25,.75,big.r*.6+big.a*.4))*(.84+.32*tiny.r); col*=mix(vec3(1.),vec3(.56,.30,.25),fold*.9);
    col*=mix(vec3(1.),vec3(1.10,.86,.80),smoothstep(.45,.8,small.a)*.7); col*=1.-.3*smoothstep(.62,.8,fine.g)*smoothstep(.4,.7,big.g); // flushed here and there, and small spots
    height=height*.42+tiny.g*.3+fine.g*.2; sweat=smoothstep(.35,.7,small.a*.55+tiny.r*.45); rough=mix(.58,.36,sweat)+.08*fine.r; deep=.3; shadeIn=.45; }
  else if(kind==4){ float c=texture(noise,vRest*.0205).b; lava=1.-smoothstep(.02,.12,c+small.g*.03); col*=.55+.9*grime; height=min(c*2.,.8); deep=.8; }
  else if(kind==5){ height=big.b; col*=.75+.6*big.b; deep=1.1; rough-=.05; }
  else if(kind==6){ vec2 q=vec2(atan(vRest.z,vRest.x)*4.4+vRest.z*.12,vRest.y*.115); float a=fract(q.x*.5+q.y),b=fract(q.x*.5-q.y); if((a<.5)!=(b<.5)) col=second; col*=.6+.6*grime; }
  else if(kind==7){ 
    #ifdef CLOTH
      float strand=texture(noise,vRest*vec3(.11,.012,.1)).g;
    #else
      float strand=texture(noise,vRest*vec3(.34,.028,.34)).g;
    #endif
     col*=.3+1.2*strand*(.6+.6*big.r); height=strand*.9+small.r*.4; rough+=.2; deep=1.; } // hair and fur: long thin strands
  else if(kind==3){ float scratch=texture(noise,vRest*vec3(.55,.035,.55)).g, old=smoothstep(.42,.8,big.r*.75+small.r*.25); // worn bright along the edges, dull and dark where it has aged
    col*=.8*mix(1.,.62,old)*(.72+.36*scratch); col=mix(col,col*1.7+.06,smoothstep(.2,.6,edge+(small.g-.5)*.5)); rough=rough*.8+.12*old-.14*edge+.1*(scratch-.5); height=height*.3+scratch*.1; deep=.16; shadeIn=.95; }
  else if(kind==1){ // cloth: fades on the ridges, dirt in the folds, woven threads up close
    float gray=dot(col,vec3(.3,.55,.15)), near=1.-smoothstep(.12,.34,length(fwidth(vRest))); vec3 thread=sin(vRest*vec3(9.,12.,9.));
    col=mix(vec3(gray),col,.8)*(.42+1.05*grime)*(.88+.24*tiny.r); col+=(gray*.28+.008)*smoothstep(.12,.6,edge+(small.r-.5)*.35);
    height=height*.7+tiny.r*.35+(thread.x+thread.y+thread.z)*.03*near; rough=max(rough,.8)+.1; deep=.55; shadeIn=.85; }
  else if(kind==2){ col*=.4+1.*grime; col+=(col*.9+.02)*smoothstep(.15,.6,edge+(small.g-.5)*.4); height=height*.5+tiny.b*.28; rough+=.1-.12*edge; deep=.4; shadeIn=.9; }
  else if(kind<10){ col*=.5+.9*grime; height=height*.6+tiny.r*.4; rough+=.12; deep=.8; }
  if(kind==1||kind==2||kind==6){ // creases across the limb, deeper the more it bends, over long soft drapes
    float ridge=abs(texture(noise,vRest*vec3(.018,.12,.018)).r*2.-1.), drape=big.a; ridge=smoothstep(0.,.42,ridge);
    height+=vWrinkle*ridge*(kind==2?.5:1.3)+drape*.5; col*=1.-.5*vWrinkle*(1.-ridge); }
  if(kind!=4) col*=1.-shadeIn*fold;
  if(vFace.z>.01){
    col=mix(col,texture(faceMap,vFace.xy).rgb,vFace.z);
    vec2 at=vec2(abs(vFace.x*32.-16.),vFace.y*38.-16.); // the same measures the face was painted in
    if(kind==0||kind==11){
      float u=(at.x-3.32)/2.15, lid=mix(1.75,-.25,mood.x);
      if(abs(u)<1.&&abs(at.y-.55)<1.3*sqrt(1.-u*u)&&at.y>lid) col=mix(texture(faceMap,vec2(vFace.x,(2.35+16.)/38.)).rgb*.72,vec3(.012,.008,.008),1.-smoothstep(.1,.34,at.y-lid)); }
    if(kind==0&&mood.y>.02){ float o=mood.y*1.9, m=length(vec2(at.x/2.35,(at.y+6.5)/(o+.12)));
      vec3 inside=at.y>-6.5+o*.42?vec3(.42,.36,.29):vec3(.035,.006,.006); col=mix(col,inside,(1.-smoothstep(.82,1.,m))*vFace.z); }
  }
  // The fight leaves its marks: grazes and bruises on skin, dust on everything else
  if(worn>.01&&kind<4||worn>.01&&kind==6){
    float graze=texture(noise,vRest*vec3(.05,.23,.08)+.37).g*.6+big.g*.4;
    if(kind==0){ col=mix(col,col*vec3(.62,.36,.46),smoothstep(.5,.78,big.a)*worn*.75); col=mix(col,vec3(.17,.018,.014),smoothstep(.78-.1*worn,.86-.08*worn,graze)*smoothstep(.42,.62,big.r)*.8*worn); }
    else col=mix(col,vec3(.115,.06,.045)*(.6+.8*tiny.r),smoothstep(.4,.8,big.g*.7+.3*(1.-min(vGround/150.,1.)))*worn*(kind==3?.35:.6)); }
  if(kind==11) rough=.2;
  #if !defined(CLOTH) && !defined(TOON)
    if(hurt>.5&&(kind<4||kind==6||kind==7)){ // and it bleeds where it was hit: a wet patch with drips running down from it
      float wet=0.; for(int i=0;i<4;i++) if(wound[i].w>0.){ vec3 o=vRest-wound[i].xyz; float drip=smoothstep(.55,.7,texture(noise,vRest*vec3(.16,.006,.16)+float(i)*.31).g); o.y*=o.y<0.?mix(1.,.36,drip):1.3; wet=max(wet,1.-smoothstep(.45,1.,length(o)/wound[i].w+(small.r-.5)*1.1+(tiny.g-.5)*.5)); }
      if(wet>0.){ col=mix(col,blood*(kind==0?1.:.7)*(.6+.8*tiny.r),wet*(kind==3?.65:.88)); rough=mix(rough,.24,wet*.8); metal*=1.-wet*.6; sweat=max(sweat,wet); } }
  #endif
  col*=alt;

  // Small bumps, from how the noise changes between neighboring pixels
  vec3 n=normalize(vTurn*vNorm); if(!gl_FrontFacing) n=-n;
  #ifndef LITE
  vec3 dx=dFdx(vEye), dy=dFdy(vEye), r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1);
  vec3 slope=sign(det)*(dFdx(height)*r1+dFdy(height)*r2)*deep*1.1; n=normalize(max(abs(det),1e-6)*n-clamp(slope,-abs(det)*.7,abs(det)*.7));
  #endif

  vec3 v=normalize(-vEye), r=reflect(-v,n); float ao=vTone.a*(1.-.55*fold); ao*=mix(ao,1.,.45); float facing=max(dot(n,v),0.), a=clamp(rough+(grime-.5)*.25,.18,1.); a*=a;
  float low=smoothstep(-12.,75.,vGround); ao*=mix(.6,1.,low); // less light gets in near the floor
  float bare=dot(n,KEY), key=max(bare,0.)*mix(ao,1.,.25)*mix(.72,1.,low), cold=max(dot(n,COLD),0.)*ao, back=max(dot(n,RIM),0.);
  float sunny=1.;
  #ifndef LITE
    if(sunOn>.5&&bare>-.2){ sunny=(tap(vSun,vec2(0.))*2.+tap(vSun,vec2(.9,.35))+tap(vSun,vec2(-.35,.9))+tap(vSun,vec2(-.9,-.35))+tap(vSun,vec2(.35,-.9)))/6.; key*=sunny; }
  #endif
  // Light goes a little way into skin and comes out red, so the edge of the shadow is soft and warm there
  vec3 reach=kind==0?max((bare+vec3(.34,.13,.07))/vec3(1.34,1.13,1.07),0.)*mix(ao,1.,.35)*mix(.72,1.,low)*mix(vec3(.10,.02,.01),vec3(1.),pow(vec3(sunny),vec3(.7,1.,1.1))):vec3(key);
  vec3 light=vec3(1.,.80,.62)*reach*lamp[0]*1.85+vec3(.42,.1,.06)*lamp[1]*max(-n.y,0.)*(1.-low)*.8+vec3(.30,.42,.85)*lamp[2]*cold*.2+vec3(1.,.22,.1)*lamp[1]*back*1.15+lamp[3]*mix(vec3(.035,.016,.014),vec3(.25,.265,.34),n.y*.5+.5)*ao*fill*mix(.44,.62,sunny);
  vec3 to=flashAt-vEye; float far=length(to); light+=flashColor*(.35+.65*max(dot(n,to/far),0.))/(1.+far*far*.00006);
  vec3 f0=mix(vec3(.04),col,metal), out3=col*(1.-metal)*light;
  // Shine: the lamps, and the hall around them: a dark floor, fire along the horizon and the lamp overhead
  float e=2./(a*a+.002); vec3 gloss=vec3(0.);
  float s1=max(dot(n,normalize(KEY+v)),0.), s2=max(dot(n,normalize(RIM+v)),0.), s3=max(dot(n,normalize(COLD+v)),0.);
  gloss+=vec3(1.,.77,.58)*lamp[0]*pow(s1,e)*key*(e+2.)*.11+vec3(1.,.2,.09)*lamp[1]*pow(s2,e)*back*(e+2.)*.09+vec3(.21,.35,1.)*lamp[2]*pow(s3,e)*cold*(e+2.)*.05;
  vec3 d=(vec4(r,0.)*viewMatrix).xyz; if(kind==3){ d.y+=.42*sin(vRest.y*.085+vRest.x*.06)+.25*(big.r-.5); d=normalize(d); gloss*=.4+.75*smoothstep(-.7,.8,sin(vRest.y*.07-vRest.x*.09+1.)); } // a flat blade is never quite flat: the hall bends in it
  float w=mix(30.,2.,sqrt(a)), k=mix(1.,.28,sqrt(a)), wide=.05+.75*sqrt(a), hall=.62;
  #ifndef LITE
    if(metal>.4&&a<.5) hall+=.38*sin(atan(d.x,d.z)*7.+big.r*2.)*(1.-smoothstep(.1,.5,a));
  #endif
  vec3 room=mix(vec3(.030,.014,.012),vec3(.10,.085,.10)*(.4+.6*lamp[3]),smoothstep(-wide,wide,d.y))+vec3(1.,.30,.11)*lamp[1]*exp(-pow((d.y-.06)/(.10+.55*sqrt(a)),2.))*.42*hall*mix(1.,.5,sqrt(a))
    +vec3(1.,.76,.56)*lamp[0]*pow(max(dot(d,vec3(-.545,.636,.545)),0.),w)*1.7*k*mix(.45,1.,sunny)+vec3(1.,.2,.07)*lamp[1]*pow(max(dot(d,vec3(.766,.287,-.575)),0.),w)*2.*k+vec3(.34,.46,1.)*pow(max(dot(d,vec3(.577,.577,.577)),0.),w)*.6*k;
  if(kind==0) gloss*=.5+1.2*sweat; // a film of sweat, thicker in some places
  if(kind==1||kind==6) out3+=col*pow(1.-facing,2.5)*(.35*lamp[0]*(.3+.7*key)+.25*lamp[1]*back)*vec3(1.,.8,.7); // the nap of the cloth catches light at its edge
  out3+=(gloss+room*ao)*(f0+(1.-f0)*pow(1.-facing,5.)*(1.-a)*.6);

  if(kind==7){ // hair shines in a band across the strands
    vec3 along=normalize(vTurn*vec3(0.,1.,0.)); float h1=dot(along,normalize(KEY+v)), h2=dot(along,normalize(RIM+v));
    out3+=(vec3(1.,.78,.6)*lamp[0]*pow(max(1.-h1*h1,0.),36.)*key*.16+vec3(1.,.24,.12)*lamp[1]*pow(max(1.-h2*h2,0.),14.)*back*.22)*(.2+col*2.)*(.4+height); }

  // Moonlight from behind: red along the top and right, cold along the left
  float lit=pow(1.-facing,3.)*smoothstep(-.55,.35,n.y+abs(n.x)*.6);
  out3+=lit*mix(vec3(.26,.36,.6),vec3(1.4,.42,.22)*lamp[1],smoothstep(-.35,.25,n.x+n.y*.35))*(.2+col*2.1)*mix(ao,1.,.4);
  if(kind==0) out3+=col*vec3(.10,.022,.012)*(1.-facing);
  #ifdef TOON // drawn like a cartoon: flat colors, one hard shadow, one hard light along the edge
    vec3 paint=pow(vTone.rgb*vTone.rgb,vec3(.86))*1.12*alt; if(kind==11||vFace.z>.01) paint=col;
    float day=smoothstep(.10,.14,bare)*step(.25,vTone.a), top=smoothstep(.70,.73,bare);
    out3=paint*(mix(vec3(.30,.36,.50),vec3(1.05,.98,.86),day)+top*.28)*(.55+.45*min(dot(lamp[0]+lamp[3],vec3(.17)),1.2));
    out3+=paint*flashColor*(.5/(1.+far*far*.00006))+(paint*.9+.1)*vec3(1.,.62,.45)*lamp[1]*step(.62,1.-facing)*smoothstep(.1,.16,back)*.7;
    if(kind==3) out3+=vec3(.75)*step(.93,s1);
  #endif
  out3+=col*vSurf.z+lava*second*(1.5+.5*sin(clock*2.+vRest.y*.09)); if(kind==5) out3+=col*.16;
  out3=mix(out3,tint*(.5+1.6*pow(1.-facing,2.5))+out3*.35,tintAmount); out3=mix(out3,vec3(1.,.8,.62),flash);
  gl_FragColor=vec4(out3,1.);
  #include <tonemapping_fragment>
  gl_FragColor.rgb=corners(gl_FragColor.rgb);
  #include <colorspace_fragment>
}`;
let blank = null;
function material(d, face, alt, cloth, felt) {
  shared.noise.value ??= noiseBlock();
  if (!blank) { blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true; }
  const c = x => ({ value: new THREE.Color(x) });
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: { ...(d.toon && { TOON: "" }), ...(cloth && { CLOTH: "" }), ...(options.lite && { LITE: "" }) }, side: cloth ? THREE.DoubleSide : THREE.FrontSide,
    transparent: true, blending: THREE.NoBlending, // solid, but drawn after the courtyard's layers
    uniforms: { ...shared, ...felt, faceMap: { value: face || blank }, second: c(alt && d.lava ? "#2aa8ff" : alt ? "#e8e0d0" : d.second), alt: { value: alt ? new THREE.Color("#8fb0e8").lerp(new THREE.Color("#fff"), 0.15) : new THREE.Color(1, 1, 1) },
      tint: c("#000"), tintAmount: { value: 0 }, flash: { value: 0 }, clock: { value: 0 }, worn: { value: 0 }, mood: { value: new THREE.Vector2() } },
  });
}

// The ink line around a cartoon fighter: the same body, a little thicker, black, and seen only from the inside
const inkLine = felt => new THREE.ShaderMaterial({ uniforms: { ...felt },
  side: THREE.BackSide, transparent: true, blending: THREE.NoBlending,
  vertexShader: `
    #include <skinning_pars_vertex>
    ${PIECE_VERTEX}
    ${DENT}
    void main(){
      #include <skinbase_vertex>
      mat4 bones=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix;
      vec4 p=bones*vec4(position,1.); p.xyz+=normalize(mat3(bones)*normal)*.85;
      #ifdef PIECE
        p=part*p; mine();
      #endif
      vec3 at=(modelMatrix*vec4(p.xyz,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(at+dent(at),1.); }`,
  fragmentShader: `
    #ifdef PIECE
      varying float vOwn, vSide;
    #endif
    void main(){
      #ifdef PIECE
        if(vOwn<.5||vSide<0.) discard;
      #endif
      gl_FragColor=vec4(.004,.012,.007,1.); }`,
});

// The body as the lamp sees it. Only its depth is kept, and that is the shadow picture.
const shade = (cloth, felt) => new THREE.ShaderMaterial({
  defines: cloth ? { CLOTH: "" } : {}, side: THREE.DoubleSide, uniforms: { sun: shared.sun, ...felt },
  vertexShader: `
    uniform mat4 sun; ${DENT}
    #ifndef CLOTH
      #include <skinning_pars_vertex>
    #endif
    ${PIECE_VERTEX}
    void main(){ vec4 p=vec4(position,1.);
      #ifndef CLOTH
        #include <skinbase_vertex>
        p=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix*p;
        #ifdef PIECE
          p=part*p; mine();
        #endif
      #endif
      vec3 at=(modelMatrix*vec4(p.xyz,1.)).xyz; gl_Position=sun*vec4(at+dent(at),1.); }`,
  fragmentShader: `
    #ifdef PIECE
      varying float vOwn, vSide;
    #endif
    void main(){
      #ifdef PIECE
        if(vOwn<.5||vSide<0.) discard;
      #endif
      gl_FragColor=vec4(0.); }`,
});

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

// Moves a hand to a spot in space. The shoulder stays, and the elbow keeps pointing the way it did.
const reachFor = (i, to, l1, l2, { p, m }) => {
  const s = p[i], d = V().subVectors(to, s), far = Math.min(d.length(), (l1 + l2) * 0.985); d.normalize();
  const along = (far * far + l1 * l1 - l2 * l2) / (2 * far), off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const side = V().subVectors(p[i + 1], s); side.addScaledVector(d, -side.dot(d)); if (side.lengthSq() < 4) side.set(0.2, -1, 0).addScaledVector(d, d.y - 0.2 * d.x); side.normalize();
  const elbow = V().copy(s).addScaledVector(d, along).addScaledVector(side, off), hand = V().copy(s).addScaledVector(d, far);
  for (const [k, a, b] of [[i, s, elbow], [i + 1, elbow, hand]]) {
    const hinge = V().setFromMatrixColumn(m[k], 2); Y.subVectors(a, b).normalize(); X.crossVectors(Y, hinge).normalize(); Z.crossVectors(X, Y);
    basis(m[k], X, Y, Z, a); p[k].copy(a); if (k > i) { basis(m[k + 1], X, Y, Z, b); p[k + 1].copy(b); }
  }
};
// A weapon with no angle of its own follows the forearm: in line with a straight arm, upright over a bent one
const carried = (upper, fore) => fore + 15 + 0.35 * Math.max(-40, Math.min(130, fore - upper));

// ===== One fighter on stage ==========================================================

export class Fighter3D {
  constructor(char, alt, shadow) {
    const { d, body, flat, face, rest } = models[char];
    this.char = char; this.d = d; this.blade = 0; this.lift = 0; // the angle the weapon really has, and how far off the ground the fighter is
    this.root = new THREE.Group();
    this.felt = { blow: { value: new THREE.Vector4() }, push: { value: V() }, wound: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, blood: { value: new THREE.Color("#5a0604") }, hurt: { value: 0 } }; this.wounds = 0; this.shiver = 0;
    this.materials = [material(d, face, alt, false, this.felt), material(d, null, alt, true, this.felt)];

    this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.root.add(b); return b; });
    const mesh = new THREE.SkinnedMesh(body, this.materials[0]);
    mesh.bind(new THREE.Skeleton(this.bones, rest.map(m => m.clone().invert())), new THREE.Matrix4());
    mesh.frustumCulled = false; this.root.add(mesh); this.mesh = mesh; this.whole = [mesh]; this.pieces = null; this.alt = alt;
    if (d.toon) { const line = new THREE.SkinnedMesh(body, inkLine(this.felt)); line.bind(mesh.skeleton, new THREE.Matrix4()); line.frustumCulled = false; this.root.add(line); this.whole.push(line); }
    this.pose3 = { p: BONES.map(() => V()), m: BONES.map(() => new THREE.Matrix4()), q: new THREE.Quaternion(), q2: new THREE.Quaternion() };
    if (d.cloth.length) this.root.add((this.cloth = new Cloth(d.cloth, this.materials[1])).mesh);
    this.cast = []; // what throws a shadow
    if (!options.lite) {
      const k = new THREE.SkinnedMesh(flat, shade(false, this.felt)); k.bind(mesh.skeleton, new THREE.Matrix4()); this.cast.push(k);
      if (this.cloth) this.cast.push(new THREE.Mesh(this.cloth.geometry, shade(true, this.felt)));
      for (const c of this.cast) { c.frustumCulled = false; c.matrixAutoUpdate = false;}
    }

    // Soft dark patches where the body meets the floor. They stay on the ground when the fighter leaves it.
    this.contact = [1, 1, 0.85].map((o, i) => {
      const m = new THREE.MeshBasicMaterial({ map: shadow, color: "#000", transparent: true, depthWrite: false, opacity: o, side: THREE.DoubleSide });
      const k = new THREE.Mesh(new THREE.PlaneGeometry(i < 2 ? 74 : 230, i < 2 ? 40 : 96).rotateX(-Math.PI / 2), m); k.frustumCulled = false; k.renderOrder = 8; k.userData.strong = o; this.root.add(k); return k;
    });
  }
  // Every spot of the body that reaches furthest, in the arena's own measures: what the shadow picture has to hold
  reaches(each) {
    const m = this.root.matrixWorld, size = this.root.scale.y;
    if (this.pieces) { for (const q of this.pieces) each(X.set(q.c.x + q.x, q.c.y + q.y, q.c.z + q.z), 74 * size); return; }
    for (let i = 0; i < 17; i++) each(X.copy(this.pose3.p[i]).applyMatrix4(m), (i === 4 ? 34 : 22) * size);
    const arm = this.d.weapon; if (arm) { each(this.tip(arm.long).applyMatrix4(m), 24 * size); each(this.tip(-(arm.butt || 20)).applyMatrix4(m), 14 * size); if (arm.pair) each(this.tip(arm.long, true).applyMatrix4(m), 24 * size); }
  }
  updateShadows() {
    const { p } = this.pose3, size = this.root.scale.y, air = this.root.position.y / size;
    this.contact.forEach((k, i) => {
      const at = p[[13, 16, 0][i]], high = i < 2 ? air + at.y - 9.5 : air;
      k.position.set(at.x + (i < 2 ? 4 : 0), 0.7 + i * 0.1 - air, at.z); k.visible = air >= 0;
      if (this.pieces) return void (k.visible = false);
      k.material.opacity = k.userData.strong * Math.max(0, 1 - Math.max(0, high) / (i < 2 ? 34 : 260)); const s = 1 + Math.max(0, high) / 160; k.scale.set(s, 1, s);
    });
  }

  // move: how far the fighter travelled since last time, in facing direction
  // shift: hips leaning over the feet; breath: -1 to 1
  // hold: 0 to 1, how firmly the other hand is on a heavy weapon too
  setPose(pose, clock, move, shift = 0, breath = 0, hold = 0) {
    solve(pose, this.d, this.pose3);
    const { p, m } = this.pose3;
    for (let i = 0; i < 17; i++) { p[i].x += shift; m[i].elements[12] += shift; }
    const arm = this.d.weapon; if (arm) this.takeHold(pose, arm, hold);
    for (let i = 0; i < 17; i++) this.bones[i].matrix.copy(m[i]);
    if (!this.d.lava) for (const [i, a, b, much] of [[5, 2, 3, 0.11], [8, 4, 5, 0.11], [11, 6, 7, 0.05], [14, 8, 9, 0.05]]) { // muscles swell as the limb folds
      const k = 1 + much * Math.min(1, Math.abs(pose[a] - pose[b]) / 110); this.bones[i].matrix.scale(X.set(k, 1, k));
    }
    this.bones[B.chest].matrix.scale(X.set(1 + 0.022 * breath, 1 + 0.006 * breath, 1 + 0.014 * breath));
    if (this.cloth) this.cloth.swing(this.pose3, clock, move, this.d);
    this.clock = clock;
  }
  // Puts the weapon in the near fist, its twin in the far one, and brings the far hand onto the shaft of a heavy one
  takeHold(pose, arm, hold) {
    const { p, m } = this.pose3, d = this.d, deep = -5.5 * (d.fem ? 0.86 : 1), bones = this.bones;
    const angle = (deg, y) => {
      let a = (deg - pose[11]) * DEG; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      const room = Math.max(-1, Math.min(1, (y + this.lift - 2) / arm.long)), least = Math.acos(room); // a blade swung low skims the floor instead of cutting into it
      return Math.abs(a) < least ? (a < 0 ? -1 : 1) * least : a;
    };
    if (arm.hold && hold > 0.01) p[7].z -= hold * d.sw * 0.55, reachFor(5, V().copy(p[7]), d.arm, d.fore, this.pose3); // both hands meet nearer the middle of the body
    const a = (this.blade = angle(pose[10], p[7].y)), at = V(1.4, deep, 0).applyMatrix4(m[7]);
    const put = (bone, a, at, side) => bones[bone].matrix.makeRotationFromEuler(TURN.set(0, side, a - Math.PI, "YXZ")).setPosition(at);
    put(17, a, at, 0.12);
    if (arm.off) { // the shield lies across the forearm, always turned to the opponent, and tips with the arm
      const tilt = Math.max(-46, Math.min(46, (pose[5] - 104) * 0.4)) + (pose[0] - 12) * -0.35 - pose[11], grip = V().copy(p[9]).lerp(p[10], 0.72);
      bones[18].matrix.makeRotationFromEuler(TURN.set(0, -0.72, tilt * DEG, "ZYX")); const out = V(1, 0, 0).transformDirection(bones[18].matrix);
      bones[18].matrix.setPosition(grip.addScaledVector(out, 7)); if (this.unshielded) bones[18].matrix.scale(X.setScalar(0.001)); // while it is out flying
    }
    if (arm.pair) put(18, angle(carried(pose[4], pose[5]), p[10].y), V(1.4, deep, 0).applyMatrix4(m[10]), -0.12);
    if (arm.hold && hold > 0.01) {
      const line = V(Math.sin(a), -Math.cos(a), 0), from = p[8], span = (d.arm + d.fore) * 0.97, [lo, hi] = arm.hold, gap = V().subVectors(at, from), mid = -gap.dot(line), miss = gap.lengthSq() - mid * mid, free = Math.sqrt(Math.max(0, span * span - miss));
      // as near as it can get to where the hand would be anyway, but never on top of the other hand
      let k = Math.max(lo, Math.min(hi, V().subVectors(p[10], at).dot(line))); if (Math.abs(k) < 15) k = k > 0 || mid > 0 ? 15 : -15;
      k = Math.max(mid - free, Math.min(mid + free, k)); if (Math.abs(k) < 11) k = k < 0 ? -11 : 11;
      const to = V().copy(at).addScaledVector(line, k), slip = Math.max(0, to.distanceTo(from) - span - 6) / 12, firm = hold * Math.max(0, 1 - slip); // lets go when it cannot reach
      if (firm > 0.01) { const was = V().copy(p[10]); for (let n = 0; n < 2; n++) reachFor(8, V().copy(was).lerp(V().copy(to).addScaledVector(V().setFromMatrixColumn(m[9], 1), -deep), firm), d.arm, d.fore, this.pose3); } // the second time knows which way the wrist points
    }
  }
  // Where the tip (or, with a negative length, the other end) of the weapon is, beside the fighter
  tip(length, other = false) { return X.set(0, length, 0).applyMatrix4(this.bones[other ? 18 : 17].matrix); }
  // Where the two eyes are in the arena, and how much each is turned to the camera (0 or less: behind the head)
  eyes() {
    const m = this.bones[B.head].matrix, r = this.root; r.updateMatrix();
    return [1, -1].map(s => { const p = V(8.6, 0.8, 3.3 * s).applyMatrix4(m).applyMatrix4(r.matrix), n = V(0.75, 0, 0.66 * s).transformDirection(m).transformDirection(r.matrix); return [p.x, -p.y, n.z]; });
  }

  // ----- Cut apart by a finishing move -----
  /*
   * list: the pieces, each { bones, side, plane, vx, vy, vz, spin }. side 1 is above the plane, -1 below it, nothing for no cut.
   * The body stays in the pose it had, and every piece flies on its own from there, in the arena's own measures.
   */
  cutUp(list, inside, insideGlow) {
    if (this.pieces) return;
    const { d } = this, { body, flat } = models[this.char], { p } = this.pose3, index = body.index.array, si = body.attributes.skinIndex.array, sw = body.attributes.skinWeight.array, at = body.attributes.position.array;
    this.root.updateMatrixWorld(true); this.home = this.root.matrixWorld.clone(); this.homeBack = this.home.clone().invert();
    const bias = BONES.map((_, i) => (i > 2 && i < 11 || i > 16 ? 1 : i > 10 ? -1 : 0));
    this.pieces = list.map(q => {
      const own = BONES.map((_, i) => (q.bones.includes(i) ? 1 : 0)), plane = new THREE.Vector4(...(q.plane || [0, 1, 0, 0])); plane.w *= d.torso;
      const u = { part: { value: new THREE.Matrix4() }, own: { value: own }, bias: { value: bias }, side: { value: q.side || 0 }, plane: { value: plane }, inside: { value: new THREE.Color(inside) }, insideGlow: { value: new THREE.Color(insideGlow) } };
      // Only the triangles this piece can show
      const mine = new Uint8Array(at.length / 3); let low = 1e9, high = -1e9;
      for (let v = 0; v < mine.length; v++) {
        let o = 0, b = 0; for (let k = v * 4; k < v * 4 + 4; k++) { o += sw[k] * own[si[k]]; b += sw[k] * bias[si[k]]; }
        const s = q.side ? q.side * (at[v * 3] * plane.x + at[v * 3 + 1] * plane.y + at[v * 3 + 2] * plane.z - plane.w + 300 * b / 255) : 1; mine[v] = o > 40 && s > -12 ? 1 : 0;
      }
      const keep = []; for (let i = 0; i < index.length; i += 3) if (mine[index[i]] && mine[index[i + 1]] && mine[index[i + 2]]) keep.push(index[i], index[i + 1], index[i + 2]);
      const g = new THREE.BufferGeometry(); for (const k in body.attributes) g.setAttribute(k, body.attributes[k]); g.setIndex(new THREE.BufferAttribute(new index.constructor(keep), 1));
      const show = (geometry, from, order, more) => this.pieceMesh(geometry, from, order, u, more);
      const meshes = this.whole.map((w, i) => show(g, w.material, 9, i ? {} : { side: THREE.DoubleSide })); for (const m of meshes) this.root.add(m);
      const shadow = this.cast.length ? show(flat, this.cast[0].material, 2.5) : null; if (shadow) { shadow.matrixAutoUpdate = false; this.scene.add(shadow); }
      // Its middle and which way it is long, from the bones it hangs on
      const list = q.bones.filter(i => i < 17), a = V(), b = V(), c = V(); 
      if (list.length) { for (const i of list) c.add(p[i]); c.divideScalar(list.length); if (q.side) c.copy(p[q.side > 0 ? 2 : 11]).lerp(p[q.side > 0 ? 3 : 15], 0.4); a.copy(p[q.side < 0 ? 0 : list[0]]); b.copy(p[list[list.length - 1]]); if (q.side > 0) b.copy(p[4]); if (q.side < 0) b.copy(p[13]).lerp(p[16], 0.5); }
      else { const m = this.bones[q.bones[0]].matrix; a.setFromMatrixPosition(m); b.set(0, d.weapon ? d.weapon.long : 60, 0).applyMatrix4(m); c.copy(a).lerp(b, 0.5); }
      for (const v of [a, b, c]) v.applyMatrix4(this.home);
      return { ...q, u, g, meshes, shadow, c, x: 0, y: 0, z: 0, a: 0, axis: Math.atan2(b.y - a.y, b.x - a.x), thick: list.length ? (q.thick || 9) : 3, down: false };
    });
    for (const w of this.whole) w.visible = false;
    for (const c of this.cast) c.userData.off = true;
    if (this.cloth) this.cloth.build(this.clock), this.cloth.part(this.pieces);
    this.movePieces(0);
  }
  pieceMesh(geometry, from, order, uniforms, more) {
    const m = from.clone(); m.defines = { ...from.defines, PIECE: "" }; m.uniforms = { ...from.uniforms, ...uniforms }; Object.assign(m, more);
    const s = new THREE.SkinnedMesh(geometry, m); s.bind(this.mesh.skeleton, new THREE.Matrix4()); s.frustumCulled = false; s.renderOrder = order; return s;
  }
  // Has the graphics card get ready for the pieces before the fight, with ones that show nothing. Otherwise the picture would stop for a moment at the cut.
  warm() {
    if (this.warmed) return; this.warmed = 4;
    const { body, flat } = models[this.char], none = BONES.map(() => 0), u = { part: { value: new THREE.Matrix4() }, own: { value: none }, bias: { value: none }, side: { value: 0 }, plane: { value: new THREE.Vector4() }, inside: { value: new THREE.Color() }, insideGlow: { value: new THREE.Color() } };
    const few = from => { const g = new THREE.BufferGeometry(); for (const k in from.attributes) g.setAttribute(k, from.attributes[k]); g.setIndex([0, 1, 2]); return g; };
    this.spare = this.whole.map((w, i) => this.pieceMesh(few(body), w.material, 9, u, i ? {} : { side: THREE.DoubleSide })); for (const m of this.spare) this.root.add(m);
    if (this.cast.length) { const s = this.pieceMesh(few(flat), this.cast[0].material, 2.5, u); s.matrixAutoUpdate = false; this.scene.add(s); this.spare.push(s); }
  }
  // dt: 1 is one picture of the scene. land: called with x and how hard, when a piece hits the floor
  movePieces(dt, land) {
    for (const q of this.pieces) {
      if (dt && !(q.wait > 0 && (q.wait -= dt) > 0)) {
        if (Math.abs(q.x + q.vx * dt) > 330) q.vx *= -0.3; // stays in the picture
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vy -= 0.62 * dt; q.a += q.spin * dt;
        if (q.c.y + q.y < q.thick + Math.abs(Math.sin(q.axis + q.a)) * (q.long || 0) && q.vy < 0) {
          q.y = q.thick + Math.abs(Math.sin(q.axis + q.a)) * (q.long || 0) - q.c.y; if (land && q.vy < -2.5) land(q.c.x + q.x, -q.vy);
          q.vy = q.vy < -3 ? -q.vy * 0.32 : 0; q.vx *= 0.6; q.vz *= 0.5; q.spin *= 0.45; q.down = true;
        }
        if (q.down) { const lie = Math.round((q.axis + q.a) / Math.PI) * Math.PI - q.axis; q.a += (lie - q.a) * Math.min(1, 0.16 * dt); q.vx *= 0.94 ** dt; }
      }
      M.makeTranslation(-q.c.x, -q.c.y, -q.c.z); PART.makeRotationZ(q.a).multiply(M); M.makeTranslation(q.c.x + q.x, q.c.y + q.y, q.c.z + q.z); PART.premultiply(M);
      q.u.part.value.copy(this.homeBack).multiply(PART).multiply(this.home);
    }
  }
  heal() {
    if (!this.pieces) return;
    for (const q of this.pieces) { for (const m of q.meshes) { this.root.remove(m); m.material.dispose(); } if (q.shadow) { this.scene.remove(q.shadow); q.shadow.material.dispose(); } q.g.setIndex(null); q.g.attributes = {}; }
    this.pieces = null; for (const w of this.whole) w.visible = true; for (const c of this.cast) c.userData.off = false; if (this.cloth) this.cloth.part(null);
  }

  // Called once per picture, just before drawing
  finish() {
    if (this.warmed > 1 && --this.warmed === 1) for (const m of this.spare) m.visible = false; // kept, so the card remembers them
    if (this.cloth && !this.pieces) this.cloth.build(this.clock); else if (this.cloth) this.cloth.follow();
    for (const m of this.materials) m.uniforms.clock.value = this.clock / 60;
  }

  // ----- Struck -----
  // x, y: where in the arena, y upwards. dir: which way it goes. hard: 0 to 1. cut: a blade, which leaves a longer wound
  struck(x, y, dir, hard, cut) {
    this.felt.hurt.value = 1; const { blow, push, wound } = this.felt, { p, m } = this.pose3, r = this.root; r.updateMatrixWorld(true);
    blow.value.set(x, y, 14, 0); push.value.set(dir, 0.1, -0.35); this.shiver = 1; this.force = 5 + 6 * hard;
    if (this.cloth) this.cloth.kick(dir * r.scale.x > 0 ? 1 : -1, 5 + 9 * hard);
    // The wound stays on the body: find the bone it is nearest to, and the same spot on the unposed model
    const at = V(x, y, 16).applyMatrix4(PART.copy(r.matrixWorld).invert()); let best = 2, near = 1e9;
    for (const i of [1, 2, 4, 5, 6, 8, 9, 11, 12, 14, 15]) { const mid = X.copy(p[i]); if (i > 4) mid.lerp(p[i + 1], 0.5); const d = mid.distanceTo(at); if (d < near) near = d, best = i; }
    const on = at.applyMatrix4(M.copy(m[best]).invert()), far = Math.hypot(on.x, on.z), most = best < 3 ? 15 : best === 4 ? 9 : 6; if (far > most) on.x *= most / far, on.z *= most / far;
    if (best > 4) on.y = Math.max(-26, Math.min(-3, on.y)); else on.y = Math.max(-6, Math.min(best === 2 ? 22 : 8, on.y));
    on.applyMatrix4(models[this.char].rest[best]); wound.value[this.wounds++ % 4].set(on.x, on.y, on.z, (cut ? 8 : 5.5) + 5 * hard);
  }
  clean() { if (this.wounds) { this.wounds = this.felt.hurt.value = 0; for (const w of this.felt.wound.value) w.w = 0; } this.shiver = 0; this.felt.blow.value.w = 0; }
  tremble() { if (this.shiver > 0) { this.shiver = this.shiver < 0.04 ? 0 : this.shiver * 0.87; this.felt.blow.value.w = this.force * this.shiver * Math.cos((1 - this.shiver) * 9); } }

  // blink and shout: 0 to 1. worn: how much the fight has marked them, 0 to 1
  mood(blink, shout, worn) { for (const { uniforms: u } of this.materials) { u.mood.value.set(blink, shout); u.worn.value = worn; } }

  effect(flash, tint, amount) {
    for (const m of this.materials) { m.uniforms.flash.value = flash; m.uniforms.tintAmount.value = amount; if (tint) m.uniforms.tint.value.set(tint); }
  }
}
const TURN = new THREE.Euler(), PART = new THREE.Matrix4();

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
  kick(dir, hard) { for (const s of this.strips) if (s.pts) s.pts.forEach((p, i) => { p.vx += dir * hard * i / s.pts.length; p.vy += hard * 0.25 * i / s.pts.length; }); }
  // Cut apart: every strip goes along with the piece it hangs on
  part(pieces) {
    this.flat = pieces && this.geometry.attributes.position.array.slice();
    if (pieces) for (const s of this.strips) s.piece = pieces.find(q => q.bones.includes(s.bone) && (!q.side || (s.bone > 0 ? 1 : -1) === q.side)) || pieces[0];
  }
  follow() {
    const { position: p, normal: n } = this.geometry.attributes;
    for (const s of this.strips) for (let i = s.base; i < s.base + s.c.n * ROUND; i++) X.fromArray(this.flat, i * 3).applyMatrix4(s.piece.u.part.value).toArray(p.array, i * 3);
    p.needsUpdate = true;
  }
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
