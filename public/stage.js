/*
 * stage.js: the 3D world. The temple courtyard, the camera and the fighters on it.
 * game.js decides what happens; this file only shows it.
 *
 * The courtyard was lit and drawn ahead of time (see tools/), so here it is a floor picture and a few
 * flat layers standing at different depths. That keeps the sense of depth and costs very little.
 *
 * 1 unit is 1 pixel at normal zoom. The fight happens on the line z = 0, x from 0 to 1600, floor at y = 0.
 */
import * as THREE from "./vendor/three.module.js";
import { Fighter3D, load, image, isLoaded, options, shared, VIGNETTE } from "./fighters.js";

const W = 1280, H = 720, FOV = 32, NEAR_SCALE = H / 2 / Math.tan(FOV / 2 * Math.PI / 180), GROUND = 610;
const FIRES = [[250, -215], [1350, -215], [-150, -330], [1750, -330]];
const BANNERS = [[-40, -380], [180, -520], [1420, -520], [1640, -380]];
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
    this.canvas = canvas; this.count = 0; this.tint = { value: new THREE.Color(1, 1, 1) }; this.time = { value: 0 };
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
    this.back = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: !this.software, stencilBuffer: !this.software, generateMipmaps: false });
    this.yard = new THREE.Scene(); this.yard.background = new THREE.Color(0);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: this.back.texture } }, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }", fragmentShader: "varying vec2 u; uniform sampler2D map; void main(){ gl_FragColor=vec4(texture2D(map,u).rgb,1.); }" }));
    sheet.frustumCulled = false; sheet.renderOrder = -1; this.scene.add(sheet);
    this.arena = this.buildArena();
    // If the graphics driver restarts, three.js uploads everything again; drop the detail so it lasts this time.
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; if (this.onLost) this.onLost(true); });
    canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this.quality = 0.5; this.resize(...this.size); if (this.onLost) this.onLost(false); });
  }
  open(canvas) {
    const smooth = remembered() !== "low";
    return new THREE.WebGLRenderer({ canvas, antialias: smooth, alpha: false, stencil: false, powerPreference: "high-performance" });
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

  // ----- The courtyard -----
  buildArena() {
    const group = new THREE.Group(), pictures = {}; this.yard.add(group);
    const picture = name => { if (!pictures[name]) { const t = (pictures[name] = new THREE.Texture()); image(`arena/${name}.webp`).then(i => { t.image = i; t.needsUpdate = true; }).catch(() => {}); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = !["floor", "sky"].includes(name); t.anisotropy = name === "floor" && !this.software ? 4 : 1; } return pictures[name]; };
    // Plain picture, darkened by `tint` and towards the corners of the screen. sway moves a banner in the wind.
    const paint = (name, o = {}) => new THREE.ShaderMaterial({
      uniforms: { ...shared, map: { value: picture(name) }, tint: this.tint, own: { value: new THREE.Color(o.color || "#fff") }, opacity: { value: o.opacity ?? 1 }, time: this.time, sway: { value: o.sway || 0 } },
      vertexShader: "varying vec2 u; uniform float time,sway; void main(){ u=uv; vec3 p=position; if(sway!=0.) p.x+=sin(time*1.6+(1.-uv.y)*4.+sway)*9.*(1.-uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }",
      fragmentShader: `varying vec2 u; uniform sampler2D map; uniform vec3 tint,own; uniform float opacity; ${VIGNETTE}
        void main(){ vec4 c=texture2D(map,u); gl_FragColor=vec4(corners(c.rgb*tint*own),c.a)*opacity; gl_FragColor=sRGBTransferOETF(gl_FragColor);
        }`,
      depthTest: false, depthWrite: false, transparent: !o.solid, premultipliedAlpha: true,
      blending: o.solid ? THREE.NoBlending : THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const flat = (name, x, y, z, order, o = {}) => { const k = new THREE.Mesh(o.parts ? patches(x[1] - x[0], y[1] - y[0], o.parts) : new THREE.PlaneGeometry(x[1] - x[0], y[1] - y[0], 1, o.sway ? 10 : 1), paint(name, o)); k.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z); k.renderOrder = order; group.add(k); return k; };

    flat("sky", [-2600, 4200], [-1270, 2130], -3000, 0, { solid: true, color: "#c9c0c0" });
    flat("temple", [-520, 2120], [60, 960], -940, 1, { parts: [[0, 0.2, 0.34, 0.9], [0.66, 0.2, 1, 0.9], [0.34, 0.86, 0.66, 1]] });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2600, 880).rotateX(-Math.PI / 2), paint("floor", { solid: true, color: "#c4bcbc" })); floor.position.set(800, 0, -40); floor.renderOrder = 2; group.add(floor);
    flat("steps", [-460, 2060], [-60, 860], -470, 3, { parts: [[0, 0.74, 1, 0.96], [0.14, 0.36, 0.3, 0.74], [0.69, 0.36, 0.86, 0.74]] });
    BANNERS.forEach(([x, z], i) => flat("banner", [x - 60, x + 60], [165, 495], z, 4, { sway: i + 1, color: "#8a6f6c" }));
    flat("gate", [40, 1560], [-60, 700], -400, 5, { parts: [[0, 0, 1, 0.35], [0.14, 0.35, 0.24, 0.96], [0.76, 0.35, 0.86, 0.96], [0.27, 0.35, 0.73, 0.66]] });
    this.mist = [0, 1, 2].map(i => flat("mist", [i * 1000 - 900, i * 1000 + 300], [-70, 190], -160 - i * 70, 6, { opacity: 0.3, color: i % 2 ? "#543836" : "#3d3842" }));
    for (const [x, z] of FIRES) flat("bowl", [x - 100, x + 100], [-40, 160], z, 7);
    const flame = seed => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, t: this.time, tint: this.tint, seed: { value: seed } },
      vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `precision highp sampler3D; varying vec2 u; uniform float t,seed; uniform vec3 tint; uniform sampler3D noise; ${VIGNETTE}
        void main(){ vec2 p=vec2(u.x*2.-1.,u.y); float w=texture(noise,vec3(p.x*.3+seed,p.y*.42-t*.32,seed)).r*1.5-.25;
          float body=1.-abs(p.x+(w-.5)*.75*p.y)/(.62*(1.-p.y*.72)); float f=smoothstep(0.,.55,body*(1.15-p.y)-(w*.95*p.y))*smoothstep(0.,.08,p.y);
          gl_FragColor=vec4(corners(mix(vec3(.95,.12,.02),vec3(1.,.62,.22),smoothstep(.25,.95,f)))*f*tint*1.1,1.);
          gl_FragColor=sRGBTransferOETF(gl_FragColor);
        }` });
    FIRES.forEach(([x, z], i) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(120, 170), flame(i * 0.37 + 0.1)); f.position.set(x, 200, z); f.renderOrder = 7.5; group.add(f); });
    group.traverse(o => { o.frustumCulled = true; });
    return group;
  }

  make(char, alt) { const f = new Fighter3D(char, alt, this.shadow); f.root.traverse(o => { if (o.isMesh && !o.renderOrder) o.renderOrder = 9; }); this.scene.add(f.root); for (const c of f.cast) this.yard.add(c); (this.fighters ??= []).push(f); return f; }
  place(f, x, y, face, turn = 0, size = 1) { f.root.position.set(x, y, 0); f.root.scale.set(face * size, size, size); f.root.rotation.y = -turn * face; f.root.visible = true; f.updateShadows(); }

  // ----- Speed -----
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
    c.position.set(cam.x - shakeX / cam.z, (GROUND - H / 2 + shakeY) / cam.z - cam.y, D);
    c.updateMatrixWorld();
    this.tint.value.setScalar((1 - dim) ** 1.6); shared.fill.value = fill / 0.62;
    if (flash) { shared.flashColor.value.set(flash.color).multiplyScalar(flash.power * 0.9); shared.flashAt.value.set(flash.x, 100 - flash.y * 0.4, 130).applyMatrix4(c.matrixWorldInverse); } else shared.flashColor.value.setScalar(0);
    this.time.value = clock / 60;
    for (const [i, m] of this.mist.entries()) m.position.x = ((i * 1000 + clock * (0.25 + i * 0.12)) % 3000) - 700;
    for (const f of this.fighters || []) {
      const on = f.root.visible, thrown = on && this.quality >= 0.5; for (const c of f.cast) c.visible = thrown; // the soft spots under the feet stay on slow machines
      if (!on) continue;
      f.finish();
      if (thrown && f.cast.length) { f.root.updateMatrixWorld(true); for (const c of f.cast) c.matrix.copy(f.root.matrixWorld); }
    }
    const r = this.renderer;
    shared.screen.value.set(this.back.width, this.back.height); r.setRenderTarget(this.back); r.render(this.yard, c);
    shared.screen.value.set(...this.front); r.setRenderTarget(null); r.render(this.scene, c);
  }
}
const lerpTo = (a, b, t) => a + (b - a) * t;
globalThis.Stage = Stage;
