/*
 * stage.js: the 3D world. The arena, the camera and the fighters in it.
 * game.js decides what happens; this file only shows it.
 *
 * An arena was lit and drawn ahead of time (see tools/), so here it is a floor picture and a few flat
 * layers standing at different depths. That keeps the sense of depth and costs very little. Which
 * layers, and what moves between them, is in places.js.
 *
 * 1 unit is 1 pixel at normal zoom. The fight happens on the line z = 0, x from 0 to 1600, floor at y = 0.
 */
import * as THREE from "./vendor/three.module.js";
import { Fighter3D, load, image, details, isLoaded, options, shared, VIGNETTE, LAMP, LAMPS, SUNLIT } from "./fighters.js";
import { PLACES } from "./places.js";

const W = 1280, H = 720, FOV = 32, // the middle of the picture; frame() shows more around it when the window has another shape
  NEAR_SCALE = H / 2 / Math.tan(FOV / 2 * Math.PI / 180), GROUND = 610;
export const remembered = () => { try { return localStorage.getItem("graphics"); } catch { return null; } }; // storage can be switched off
const PAUSE = 250; // a gap longer than this between pictures means the tab was hidden or loading

// Only the parts of a layer that have something on them, so empty space is never drawn: [left, top, right, bottom], 0 to 1
function patches(w, h, list) {
  const pos = [], uv = [], idx = [], g = new THREE.BufferGeometry();
  list.forEach(([l, t, r, b], i) => { for (const [x, y] of [[l, t], [l, b], [r, b], [r, t]]) { pos.push((x - 0.5) * w, (0.5 - y) * h, 0); uv.push(x, 1 - y); } idx.push(...[0, 1, 2, 0, 2, 3].map(k => k + i * 4)); });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); return g.setIndex(idx);
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.count = 0; this.tint = { value: new THREE.Color(1, 1, 1) }; this.time = { value: 0 }; this.heat = 0.6;
    const r = (this.renderer = this.open(canvas));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.18; r.info.autoReset = true;
    // Drawing in software (no graphics card available to the browser) needs the lightest settings from the start.
    const gl = r.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    this.card = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.software = /swiftshader|software|basic render|llvmpipe/i.test(this.card); options.lite = this.software;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color("#0a0709");
    this.camera = new THREE.PerspectiveCamera(FOV, W / H, 60, 6000);
    this.shadow = this.blob();
    this.mode = "auto"; this.quality = this.software ? 0.5 : 1; this.slow = 0; this.good = 0; this.cool = 60; this.last = 0;
    this.ids = []; this.jobs = {};
    // The courtyard is drawn into its own, smaller picture. When a computer needs help, only that picture loses
    // detail, so it looks out of focus behind fighters who stay sharp.
    this.back = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: false, generateMipmaps: false });
    this.yard = new THREE.Scene(); this.yard.background = new THREE.Color(0);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: this.back.texture } }, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }", fragmentShader: "varying vec2 u; uniform sampler2D map; void main(){ gl_FragColor=vec4(texture2D(map,u).rgb,1.); }" }));
    sheet.frustumCulled = false; sheet.renderOrder = -1; this.scene.add(sheet);
    if (!this.software) this.hangLamp();
    this.embers = { value: 1 }; this.tall = { value: 720 }; this.tallFront = { value: 720 }; this.calm = false; // calm: no bright flashes
    this.flames = new THREE.Texture(); this.flames.generateMipmaps = false; this.flames.minFilter = THREE.LinearFilter; this.fire = image("fire/flame.webp").then(i => { this.flames.image = i; this.flames.needsUpdate = true; }).catch(() => {});
    this.go("temple");
    // If the graphics driver restarts, three.js uploads everything again; drop the detail so it lasts this time.
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; if (this.onLost) this.onLost(true); });
    canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this.quality = 0.5; this.resize(...this.size); if (this.onLost) this.onLost(false); });
  }
  open(canvas) {
    const smooth = remembered() !== "low";
    return new THREE.WebGLRenderer({ canvas, antialias: smooth, alpha: false, stencil: false, powerPreference: "high-performance" });
  }

  // ----- Shadows -----
  // The lamp gets a picture of its own of the fighters, holding only how far away they are. Whatever is further away than that is in the shadow.
  hangLamp() {
    const depth = new THREE.DepthTexture(1536, 1024, THREE.UnsignedIntType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    this.night = new THREE.WebGLRenderTarget(1536, 1024, { depthTexture: depth, generateMipmaps: false }); this.casters = new THREE.Scene(); shared.sunMap.value = depth;
    this.side = new THREE.Vector3(0, 1, 0).cross(LAMP).normalize(); this.up = LAMP.clone().cross(this.side); this.eye = new THREE.Camera();
    // What falls on the floor: sharp at the feet, softer the higher up the body it comes from
    this.fallen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...shared, tint: this.tint }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: "uniform mat4 sun; varying vec3 s; varying float z; void main(){ vec4 w=modelMatrix*vec4(position,1.); z=w.z; s=(sun*w).xyz*.5+.5; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader: `precision highp sampler2DShadow; varying vec3 s; varying float z; ${SUNLIT}
        void main(){ if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) discard; float wide=1.+max(-z,0.)*.055, turn=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))), k=0.;
          for(int i=0;i<10;i++){ float a=turn+float(i)*2.39996, r=wide*sqrt((float(i)+.5)/10.); k+=1.-tap(s,r*vec2(cos(a),sin(a))); }
          k*=.1*(1.-.35*smoothstep(0.,170.,-z)); gl_FragColor=vec4(.012,.002,.003,k*.72); }`,
    })); this.fallen.frustumCulled = false; this.fallen.renderOrder = 2.5; this.yard.add(this.fallen);
  }
  castShadows(on) {
    shared.sunOn.value = on ? 1 : 0; if (this.fallen) this.fallen.visible = on; if (!on) return;
    let l = 1e9, r = -1e9, b = 1e9, t = -1e9, x0 = 1e9, x1 = -1e9, y1 = 0;
    for (const f of this.fighters) if (f.root.visible) f.reaches((p, w) => { const u = p.dot(this.side), v = p.dot(this.up); l = Math.min(l, u - w); r = Math.max(r, u + w); b = Math.min(b, v - w); t = Math.max(t, v + w); x0 = Math.min(x0, p.x - w); x1 = Math.max(x1, p.x + w); y1 = Math.max(y1, p.y + w); });
    // Grows in steps and moves by whole dots, so the edges of the shadows do not crawl
    const w = Math.ceil((r - l) / 96) * 96, h = Math.ceil((t - b) / 64) * 64, u = Math.round((l + r) / 2 / w * 1536) * w / 1536, v = Math.round((b + t) / 2 / h * 1024) * h / 1024, far = 900, S = this.side, U = this.up, L = LAMP, m = 1 / far, mid = 0;
    shared.sun.value.set(S.x * 2 / w, S.y * 2 / w, S.z * 2 / w, -u * 2 / w, U.x * 2 / h, U.y * 2 / h, U.z * 2 / h, -v * 2 / h, -L.x * m, -L.y * m, -L.z * m, (L.x * 800) * m + mid, 0, 0, 0, 1); shared.sunSpot.value.set(1 / w, 1 / h);
    x1 += y1 * 0.54; const deep = y1 * 0.91 + 40; this.fallen.position.set((x0 + x1) / 2, 0.4, 30 - deep / 2); this.fallen.scale.set(x1 - x0, 1, deep + 60); this.fallen.updateMatrixWorld();
    this.renderer.setRenderTarget(this.night); this.renderer.render(this.casters, this.eye);
  }

  // ----- Loading fighters -----
  begin(ids, first = 0) { // the one on screen first, then the rest one at a time
    this.ids = ids;
    const order = [first, ...ids.keys()].filter((c, i, a) => a.indexOf(c) === i);
    (async () => { for (const c of order) await this.ready(c).catch(() => {}); })();
  }
  ready(char) {
    if (isLoaded(char)) return Promise.resolve();
    return (this.jobs[char] ??= load(char, this.ids[char]).then(() => { this.count++; if (this.onProgress) this.onProgress(this.count / this.ids.length); })
      .catch(e => { delete this.jobs[char]; throw e; })); // a failed download can be tried again
  }
  hurry(char) { this.ready(char).catch(() => {}); }
  has(char) { return isLoaded(char); }

  blob() {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), a = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    [1, 0.86, 0.5, 0.16, 0].forEach((o, i) => a.addColorStop(i / 4, `rgba(255,255,255,${o})`)); g.fillStyle = a; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // ----- The arena -----
  // Changes to another arena. The old one stays up until every picture of the new one is here.
  async go(where) {
    if (this.job && this.job.where === where) return this.job.done;
    this.where = where; this.job = { where, done: this.fetchArena(where) }; return this.job.done;
  }
  async fetchArena(where) {
    const p = PLACES[where], pictures = {};
    try {
      const [cuts] = await Promise.all([where === "temple" ? {} : details(`${p.still}layers.json`), ...[...new Set([...p.pictures, "mist", "bowl"])].map(async name => (pictures[name] = await image(`${p.pictures.includes(name) ? p.still : "arena/"}${name}.webp`))), this.fire]);
      if (this.where !== where) return; // somebody already chose another one
      const next = this.buildArena(where, pictures, cuts), old = this.arena; this.arena = next; this.yard.add(next.group); this.scene.add(next.front); if (old) this.clear(old);
      p.light.forEach((c, i) => shared.lamp.value[i].set(...c));
    } catch { this.job = null; if (!this.arena) setTimeout(() => this.where === where && this.go(where), 1500); }
  }
  clear({ group, front }) { // gives its memory back
    for (const g of [group, front]) { g.removeFromParent(); g.traverse(o => { if (!o.material) return; const m = o.material.uniforms.map; if (m && m.value) m.value.dispose(); o.material.dispose(); o.geometry.dispose(); }); }
  }
  buildArena(where, images, cuts) {
    const group = new THREE.Group(), front = new THREE.Group(), pictures = {}, hot = [], moving = [], drifting = [], flare = { value: 0 }, stage = this;
    const picture = name => { if (!pictures[name]) { const t = (pictures[name] = new THREE.Texture(images[name])); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = !["floor", "sky"].includes(name); t.anisotropy = name === "floor" && !this.software ? 4 : 1; if (["temple", "steps", "floor"].includes(name) || cuts[name]) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; } return pictures[name]; };
    // Plain picture, darkened by `tint` and towards the corners of the screen. sway moves a banner in the wind, flare is how much lightning shows on it.
    const paint = (name, o = {}) => new THREE.ShaderMaterial({
      uniforms: { ...shared, map: { value: picture(name) }, tint: this.tint, own: { value: new THREE.Color(o.color || "#fff") }, opacity: { value: o.opacity ?? 1 }, time: this.time, sway: { value: o.sway || 0 }, flare, catches: { value: o.flare || 0 }, lit: o.lit || { value: 1 } },
      vertexShader: "varying vec2 u; uniform float time,sway; void main(){ u=uv; vec3 p=position; if(sway!=0.) p.x+=sin(time*1.6+(1.-uv.y)*4.+sway)*9.*(1.-uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }",
      fragmentShader: `varying vec2 u; uniform sampler2D map; uniform vec3 tint,own; uniform float opacity,flare,catches,lit; ${VIGNETTE}
        void main(){ vec4 c=texture2D(map,u); gl_FragColor=vec4(corners(c.rgb*tint*own*(1.+flare*catches*vec3(.8,.95,1.25))),c.a)*opacity*lit; gl_FragColor=sRGBTransferOETF(gl_FragColor);
        }`,
      depthTest: false, depthWrite: false, transparent: !o.solid || o.covers, premultipliedAlpha: true,
      blending: o.solid ? THREE.NoBlending : THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: o.lit ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    });
    const flat = (name, x, y, z, order, o = {}) => { const k = new THREE.Mesh(o.parts ? patches(x[1] - x[0], y[1] - y[0], o.parts) : new THREE.PlaneGeometry(x[1] - x[0], y[1] - y[0], 1, o.sway ? 10 : 1), paint(name, o)); k.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z); k.renderOrder = order; group.add(k); return k; };
    // A layer cut out by tools/bake.mjs, which also wrote down where it goes. It is mirrored past its edges for very wide windows.
    const cut = (name, order, color, catches = 0, lit) => { const c = cuts[name], parts = lit ? c.parts : c.parts.flatMap(([l, t, r, b]) => [[l, t, r, b], ...(l < 0.2 ? [[-Math.min(r, 0.2), t, -l, b]] : []), ...(r > 0.8 ? [[2 - r, t, 2 - Math.max(l, 0.8), b]] : [])]); return flat(name, c.x, c.y, c.z, order, { parts, color, flare: catches, lit }); };
    const floor = (x, z, order, color, catches = 0) => { const m = new THREE.Mesh(patches(x[1] - x[0], z[1] - z[0], [[-0.4, 0, 1.4, 1.5]]).rotateX(-Math.PI / 2), paint("floor", { solid: true, covers: true, color, flare: catches })); m.position.set((x[0] + x[1]) / 2, 0, (z[0] + z[1]) / 2); m.renderOrder = order; group.add(m); };
    const mist = (colors, opacity, order, z = -160, size = 1) => colors.forEach((color, i) => { const m = flat("mist", [i * 1000 - 900, i * 1000 + 300], [-70, 190], z - i * 70, order, { opacity, color }); m.scale.setScalar(size); drifting.push([m, i, size]); });

    // Fire is played back from a sheet of 24 pictures, 6 across and 4 down (see tools/fire.mjs), melting from one into the next. Cold fire is the same with red and blue changed over.
    const additive = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
    const flame = (seed, lit, cold) => new THREE.ShaderMaterial({ ...additive, uniforms: { ...shared, fire: { value: this.flames }, t: this.time, tint: this.tint, seed: { value: seed }, lit, cold: { value: cold ? 1 : 0 } },
      vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec2 u; uniform float t,seed,lit,cold; uniform vec3 tint; uniform sampler2D fire; ${VIGNETTE}
        vec3 at(float n){ n=mod(n,24.); vec4 c=texture2D(fire,vec2((mod(n,6.)+u.x)/6.,1.-(floor(n/6.)+1.-u.y)/4.)); return c.rgb*c.a; }
        void main(){ float n=t*21.+seed*24.; vec3 c=mix(at(floor(n)),at(floor(n)+1.),fract(n)); c=mix(c,vec3(c.b*.8+c.g*.12,c.g*.95,c.r*1.05),cold); gl_FragColor=vec4(corners(c)*pow(max(tint,vec3(0.)),vec3(.45))*lit,1.); }` });
    // The light it throws on the stones, never quite still
    const light = (seed, lit, color, still = 0) => new THREE.ShaderMaterial({ ...additive, uniforms: { ...shared, t: this.time, tint: this.tint, seed: { value: seed * 40 }, lit, hue: { value: color }, still: { value: still } },
      vertexShader: "varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec2 u; uniform float t,seed,lit,still; uniform vec3 tint,hue; ${VIGNETTE}
        void main(){ float k=max(0.,1.-length(u)); k*=k*mix(.75+.15*sin(t*11.+seed)+.1*sin(t*23.+seed*2.),.8+.2*sin(t*1.7+seed),still); gl_FragColor=vec4(corners(hue*k*.55)*pow(max(tint,vec3(0.)),vec3(.45))*lit,1.); }` });
    const put = (m, x, y, z, order) => { m.position.set(x, y, z); m.renderOrder = order; group.add(m); return m; };
    const shine = (x, y, z, size, seed, lit, order, color) => [put(new THREE.Mesh(new THREE.PlaneGeometry(size, size), light(seed, lit, new THREE.Color(color), 1)), x, y, z, order)];
    const burn = (x, y, z, size, seed, lit, order, cold) => [
      put(new THREE.Mesh(new THREE.PlaneGeometry(size, size * 1.5), flame(seed, lit, cold)), x, y + size * 0.69, z, order + 0.2),
      put(new THREE.Mesh(new THREE.PlaneGeometry(size * 3.4, size * 1.7), light(seed, lit, cold ? new THREE.Vector3(0.1, 0.42, 1) : new THREE.Vector3(1, 0.33, 0.08))), x, y + size * 0.35, z, order)];

    // Things in the air. Each point has three random numbers; the graphics card works out where it is from those and the time.
    const spots = (n, lines = 1) => { const seeds = new Float32Array(n * 3 * lines); for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random()]; for (let k = 0; k < lines; k++) seeds.set(s, (i * lines + k) * 3); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(seeds, 3)); if (lines > 1) g.setAttribute("end", new THREE.BufferAttribute(new Float32Array(n * lines).map((_, i) => i % lines), 1)); return g; };
    const air = (Kind, g, order, vertexShader, fragmentShader, near) => { const m = new Kind(g, new THREE.ShaderMaterial({ ...additive, uniforms: { t: this.time, tint: this.tint, much: this.embers, tall: near ? this.tallFront : this.tall, near: { value: near ? 1 : 0 } }, vertexShader, fragmentShader })); m.renderOrder = order; m.userData.air = true; (near ? front : group).add(m); };
    const some = n => (this.software ? Math.round(n * 0.3) : n), dot = c => `varying float a; uniform vec3 tint; void main(){ float k=max(0.,1.-length(gl_PointCoord*2.-1.)); gl_FragColor=vec4(${c}*k*a*tint,1.); }`;
    const embers = () => air(THREE.Points, spots(some(130)), 8, `uniform float t,much,tall; varying float a; void main(){ vec3 s=position; float life=fract(t*(.05+.07*s.y)+s.z*7.); vec3 p=vec3(-300.+2200.*s.x+sin(t*(.6+s.y)+s.z*40.)*40., life*760., -420.+s.z*560.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); a=smoothstep(0.,.1,life)*(1.-life)*step(s.y,much)*(.6+.4*sin(t*9.+s.x*90.)); gl_PointSize=(1.4+3.4*s.y*s.y)*tall/300.*1400./gl_Position.w; }`, dot("vec3(1.,.45,.12)*1.6"));
    const snow = () => [[260, 0], [46, 1]].forEach(([n, near]) => air(THREE.Points, spots(some(n)), near ? 12 : 8, `uniform float t,tall,near; varying float a; void main(){ vec3 s=position; float fall=fract(t*(.07+.07*s.y)+s.z*7.); vec3 p=vec3(mod(2900.*s.x-t*(46.+50.*s.y)+sin(t*(.7+s.y)+s.z*40.)*34.,2900.)-650., 900.*(1.-fall)-20., mix(-900.+s.z*860., 60.+s.z*330., near));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); a=smoothstep(0.,.06,fall)*smoothstep(1.,.93,fall)*mix(.5+.4*s.y,.3,near); gl_PointSize=(2.2+3.6*s.y*s.y)*mix(1.,1.7,near)*tall/300.*1400./gl_Position.w; }`, dot("vec3(.72,.86,1.)*1.5"), near));
    const rain = () => { [[300, 0], [60, 1]].forEach(([n, near]) => air(THREE.LineSegments, spots(some(n), 2), near ? 12 : 8, `attribute float end; uniform float t,near; varying float a; void main(){ vec3 s=position; float fall=fract(t*(1.15+.5*s.y)+s.z*7.); vec3 p=vec3(-650.+2900.*s.x-fall*190., 1000.*(1.-fall)-30., mix(-700.+s.z*660., 60.+s.z*330., near)); p+=vec3(11.,58.,0.)*end*(.7+.6*s.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); a=(1.-end)*mix(.34,.2,near)*(.5+s.y); }`, "varying float a; uniform vec3 tint; void main(){ gl_FragColor=vec4(vec3(.6,.72,.95)*a*tint,1.); }", near));
      air(THREE.Points, spots(some(90)), 7, `uniform float t,tall; varying float a; void main(){ vec3 s=position; float n=t*(2.2+s.y)+s.z*7., k=fract(n), i=floor(n); vec3 p=vec3(-450.+2500.*fract(s.x+i*.618), 3.+k*7., -330.+560.*fract(s.z+i*.377)); // drops bursting on the stone
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); a=(1.-k)*.5; gl_PointSize=(1.5+5.*k)*tall/300.*1400./gl_Position.w; }`, dot("vec3(.6,.72,.95)")); };
    // A bolt behind the mountains now and then, more often the hotter the fight. It lights the whole arena for a moment.
    const lightning = () => {
      const bolts = [0, 1, 2, 3].map(() => {
        const at = [], line = (x, y, w, down, fork) => { while (y > down) { const nx = x + (Math.random() - 0.5) * 130, ny = y - 40 - Math.random() * 70, r = w; w *= 0.965; at.push(x - r, y, 0, x + r, y, 0, nx + w, ny, 0, x - r, y, 0, nx + w, ny, 0, nx - w, ny, 0); if (fork && Math.random() < 0.28) line(nx, ny, w * 0.5, ny - 150 - Math.random() * 330, false); x = nx + (fork ? 0 : (Math.random() - 0.3) * 50); y = ny; } };
        line(0, 1900, 8, 330, true); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
        const m = put(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...additive, side: THREE.DoubleSide, uniforms: { flare, tint: this.tint }, vertexShader: "void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform float flare; uniform vec3 tint; void main(){ gl_FragColor=vec4(vec3(.72,.85,1.)*min(1.,flare*1.6)*tint,1.); }" })), 0, 0, -2800, 0.5); m.visible = false; return m;
      });
      let next = 3, struck = -9, bolt = bolts[0];
      moving.push(t => {
        if (t > next || next - t > 20) { if (t > next) { struck = t; bolt.visible = false; bolt = bolts[Math.floor(Math.random() * 4)]; bolt.position.x = 800 + (Math.random() < 0.5 ? -1 : 1) * (250 + Math.random() * 1500); if (stage.onStrike) stage.onStrike(); } next = t + 4.5 + Math.random() * 7 * (1.5 - stage.heat); }
        const k = t - struck, on = k >= 0 && k < 1.2; flare.value = !on ? 0 : stage.calm ? 0.25 * Math.max(0, 1 - k) : Math.exp(-k * 5) * (0.75 + 0.25 * Math.cos(k * 34)); bolt.visible = on && k < 0.4 && !stage.calm;
        const b = PLACES[where].light; shared.lamp.value[1].set(...b[1]).multiplyScalar(1 + flare.value * 1.6); shared.lamp.value[3].set(...b[3]).multiplyScalar(1 + flare.value * 0.8);
      });
    };
    const whenHot = (from, power, make) => { const lit = { value: 0 }; hot.push({ from, power, lit, parts: make(lit) }); };
    PLACES[where].build({ flat, cut, floor, mist, burn, shine, embers, snow, rain, lightning, whenHot, each: f => moving.push(f), heat: () => this.heat });
    for (const g of [group, front]) g.traverse(o => { o.frustumCulled = !o.userData.air; });
    return { where, group, front, hot, moving, drifting };
  }

  make(char, alt) { const f = new Fighter3D(char, alt, this.shadow); f.root.traverse(o => { if (o.isMesh && !o.renderOrder) o.renderOrder = 9; }); this.scene.add(f.root); f.scene = this.casters; for (const c of f.cast) this.casters.add(c); (this.fighters ??= []).push(f); return f; }
  place(f, x, y, face, turn = 0, size = 1) { f.root.position.set(x, y, 0); f.root.scale.set(face * size, size, size); f.root.rotation.y = -turn * face; f.root.visible = true; f.updateShadows(); }

  // ----- Speed -----
  // How much of the world the picture shows: w x h, with `left` more than usual on each side and `top` more above.
  // The usual 1280x720 stays exactly where it is, so a fighter is never stretched or moved.
  // Hard black and white, for the moment a finishing blow lands
  stark(on) { if (this.isStark === !!on) return; this.isStark = !!on; this.renderer.domElement.style.filter = on ? "grayscale(1) contrast(2.6) brightness(1.9)" : ""; }
  frame(w, h, left, top) { this.high = h; this.camera.setViewOffset(W, H, -left, -top, w, h); }
  resize(w, h) {
    this.size = [w, h];
    // The courtyard gives up detail first; the fighters only once that is not enough.
    const q = this.quality, sharp = this.software ? Math.min(1, q + 0.15) : Math.min(1, 0.7 + q * 0.5); this.renderer.setPixelRatio(1);
    this.front = [Math.round(w * sharp), Math.round(h * sharp)]; this.renderer.setSize(...this.front, false);
    this.back.setSize(Math.round(w * q), Math.round(h * q));
  }
  setMode(mode) { // "auto", "low" or "high"
    this.mode = mode; this.quality = mode === "high" ? 1 : mode === "low" || this.software ? 0.5 : 1; this.slow = this.good = 0; this.cool = 30; this.resize(...this.size);
  }
  // Watches how long pictures really take and draws the 3D part smaller, or bigger again, to stay smooth.
  pace(now) {
    const dt = now - this.last; this.last = now;
    this.fps = lerpTo(this.fps || 60, 1000 / Math.max(1, dt), 0.05);
    if (this.mode !== "auto" || document.hidden || this.lost) return;
    if (dt > PAUSE && !(this.stuck = (this.stuck || 0) + 1 > 3)) return; // one long gap is a pause, several in a row are a slow computer
    if (dt <= PAUSE) this.stuck = 0;
    if (this.cool > 0) { this.cool--; this.slow = 0; return; }
    this.slow = this.slow ? lerpTo(this.slow, Math.min(dt, 200), 0.08) : dt;
    // Exactly 30 a second even with less detail means the browser is saving battery, not struggling: give the detail back.
    if (!this.capped && this.quality < 0.75 && !this.software && Math.abs(this.slow - 33.3) < 1.2) { this.capped = true; this.quality = 0.85; this.cool = 40; this.resize(...this.size); return; }
    if (this.slow > (this.capped ? 38 : 21) && this.quality > 0.35) { this.quality = Math.max(0.35, this.quality * (this.slow > 40 ? 0.6 : 0.82)); this.cool = this.slow > 40 ? 8 : 40; this.good = 0; this.top = this.quality * 1.1; this.resize(...this.size); }
    else if (this.slow < 17.6 && this.quality < 1 && ++this.good > 900 && this.quality * 1.15 < (this.top || 1) * 1.2) { this.quality = Math.min(1, this.quality * 1.15); this.good = 0; this.cool = 40; this.resize(...this.size); }
  }

  /*
   * cam: { x, y, z } from game.js, where z is the zoom. The camera is placed so that anything at
   * depth 0 lands on exactly the same pixel as in the flat effects layer drawn on top.
   */
  render(cam, clock, { dim = 0, fill = 0.62, flash = null, shakeX = 0, shakeY = 0 } = {}) {
    if (this.lost) return;
    const c = this.camera, D = NEAR_SCALE / cam.z;
    // It can swing round the middle of the picture: cam.turn to the side, cam.tilt up and down
    const turn = cam.turn || 0, tilt = cam.tilt || 0; c.rotation.set(-tilt, turn, 0, "YXZ");
    c.position.set(cam.x - shakeX / cam.z + D * Math.sin(turn) * Math.cos(tilt), (GROUND - H / 2 + shakeY) / cam.z - cam.y + D * Math.sin(tilt), D * Math.cos(turn) * Math.cos(tilt));
    c.updateMatrixWorld(); LAMPS.forEach((l, i) => shared.lamps.value[i].copy(l).transformDirection(c.matrixWorldInverse)); shared.detail.value = this.quality >= 0.7 ? 1 : 0;
    this.tint.value.setScalar((1 - dim) ** 1.6); shared.fill.value = fill / 0.62;
    if (flash) { shared.flashColor.value.set(flash.color).multiplyScalar(flash.power * 0.9); shared.flashAt.value.set(flash.x, 100 - flash.y * 0.4, 130).applyMatrix4(c.matrixWorldInverse); } else shared.flashColor.value.setScalar(0);
    this.time.value = clock / 60;
    let anyone = false;
    for (const f of this.fighters || []) {
      const on = f.root.visible, thrown = on && this.quality >= 0.5 && !this.software; anyone ||= thrown; for (const c of f.cast) c.visible = thrown && !c.userData.off; if (f.pieces) for (const q of f.pieces) if (q.shadow) q.shadow.visible = thrown; // the soft spots under the feet stay on slow machines
      if (!on) continue;
      f.finish();
      if (thrown && f.cast.length) { f.root.updateMatrixWorld(true); for (const c of f.cast) c.matrix.copy(f.root.matrixWorld); if (f.pieces) for (const q of f.pieces) if (q.shadow) q.shadow.matrix.copy(f.root.matrixWorld); }
    }
    this.embers.value = 0.35 + 0.65 * this.heat; this.tall.value = this.back.height * H / (this.high || H); this.tallFront.value = this.front[1] * H / (this.high || H);
    const { hot, moving, drifting, front } = this.arena || { hot: [], moving: [], drifting: [] };
    for (const [m, i, size] of drifting) m.position.x = (((i * 1000 + clock * (0.25 + i * 0.12)) % 3000) - 1500) * size + 800;
    for (const b of hot) { const k = b.from ? Math.min(1, Math.max(0, (this.heat - b.from) * 5)) : 1; b.lit.value = k * b.power; for (const p of b.parts) p.visible = k > 0.01; }
    for (const f of moving) f(this.time.value); if (front) front.visible = this.quality >= 0.5;
    const r = this.renderer; this.castShadows(anyone);
    shared.screen.value.set(this.back.width, this.back.height); r.setRenderTarget(this.back); r.render(this.yard, c);
    shared.screen.value.set(...this.front); r.setRenderTarget(null); r.render(this.scene, c);
  }
}
const lerpTo = (a, b, t) => a + (b - a) * t;
globalThis.Stage = Stage;
