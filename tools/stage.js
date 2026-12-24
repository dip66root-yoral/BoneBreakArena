/*
 * stage.js: the 3D world. The temple courtyard, its lights, the camera and the fighters on it.
 * game.js decides what happens; this file only shows it.
 *
 * 1 unit is 1 pixel at normal zoom. The fight happens on the line z = 0, x from 0 to 1600, floor at y = 0.
 */
import * as THREE from "/vendor/three.module.js";
import { Fighter3D, unpack, isSculpted, sculpt, DESIGNS } from "./fighters.js";
import { PLACES } from "./places.js";

const W = 1280, H = 720, FOV = 32, NEAR_SCALE = H / 2 / Math.tan(FOV / 2 * Math.PI / 180), GROUND = 610;
const TAU = Math.PI * 2;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function paint(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
}
function texture(canvas, repeat, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 8;
  return t;
}
// Speckles and stains that make painted surfaces look like stone or wood
function weather(g, w, h, rnd, n, light, darkness) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(${light},${rnd() * 0.12})` : `rgba(0,0,0,${rnd() * darkness})`;
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 1 + rnd() * rnd() * 46, 1 + rnd() * rnd() * 22, rnd() * 3, 0, TAU); g.fill();
  }
}

// ===== Painted surfaces =========================================================

function slabs(color) { // one picture for the color, one in gray for height
  return paint(1024, 1024, (g, w, h) => {
    const rnd = seeded(77);
    g.fillStyle = color ? "#151011" : "#000"; g.fillRect(0, 0, w, h);
    const rows = 5, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 150;
      while (x < w) {
        const sw = 170 + rnd() * 150, tone = rnd();
        g.fillStyle = color ? `hsl(${tone < 0.5 ? 220 : 25},${3 + tone * 5}%,${19 + tone * 10}%)` : `hsl(0,0%,${62 + tone * 26}%)`;
        g.beginPath(); g.roundRect(x + 4, r * rh + 4, sw - 8, rh - 8, 9); g.fill();
        if (x + sw > w) { g.beginPath(); g.roundRect(x + 4 - w, r * rh + 4, sw - 8, rh - 8, 9); g.fill(); }
        x += sw;
      }
    }
    weather(g, w, h, rnd, 1500, "210,180,160", color ? 0.3 : 0.22);
    g.strokeStyle = color ? "rgba(10,6,7,.85)" : "rgba(0,0,0,.9)";
    for (let i = 0; i < 26; i++) { // cracks
      let x = rnd() * w, y = rnd() * h, a = rnd() * TAU; g.lineWidth = 1 + rnd() * 2.4; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 9; k++) { a += (rnd() - 0.5) * 1.3; x += Math.cos(a) * 24; y += Math.sin(a) * 24; g.lineTo(x, y); }
      g.stroke();
    }
    if (color) for (let i = 0; i < 9; i++) { // old blood
      const x = rnd() * w, y = rnd() * h; g.fillStyle = `rgba(70,8,8,${0.18 + rnd() * 0.25})`;
      for (let k = 0; k < 14; k++) { g.beginPath(); g.ellipse(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 80, rnd() * 26, rnd() * 15, rnd() * 3, 0, TAU); g.fill(); }
    }
  });
}
const puddles = () => paint(512, 512, (g, w, h) => { // green channel = roughness
  const rnd = seeded(5); g.fillStyle = "rgb(0,205,0)"; g.fillRect(0, 0, w, h);
  g.filter = "blur(9px)";
  for (let i = 0; i < 34; i++) { g.fillStyle = `rgba(0,${45 + rnd() * 50},0,.9)`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 60, 8 + rnd() * 24, 0, 0, TAU); g.fill(); }
});
const masonry = () => paint(512, 512, (g, w, h) => {
  const rnd = seeded(31); g.fillStyle = "#1c1617"; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 8; r++) for (let x = -(r % 2) * 45; x < w; x += 90) { const l = 19 + rnd() * 10; g.fillStyle = `hsl(${4 + rnd() * 20},9%,${l}%)`; g.fillRect(x + 2, r * 64 + 2, 86, 60); }
  weather(g, w, h, rnd, 700, "200,170,150", 0.4);
});
const timber = base => paint(256, 512, (g, w, h) => {
  const rnd = seeded(9); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 190; i++) { const x = rnd() * w; g.strokeStyle = rnd() < 0.6 ? `rgba(0,0,0,${rnd() * 0.3})` : `rgba(255,170,130,${rnd() * 0.08})`; g.lineWidth = rnd() * 3; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 14 - 7, h * 0.3, x + rnd() * 14 - 7, h * 0.7, x, h); g.stroke(); }
});

const heavens = () => paint(2048, 1024, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, "#07070d"); s.addColorStop(0.35, "#100c14"); s.addColorStop(0.66, "#26131a"); s.addColorStop(1, "#43201e");
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  const rnd = seeded(11), mx = 1024, my = 470, r = 190;
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,225,205,${rnd() * 0.5})`; g.fillRect(rnd() * w, rnd() * h * 0.45, 1.6, 1.6); }
  let a = g.createRadialGradient(mx, my, r * 0.8, mx, my, r * 3.4); a.addColorStop(0, "rgba(200,58,36,.42)"); a.addColorStop(1, "rgba(200,50,30,0)"); g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.arc(mx, my, r, 0, TAU); g.clip();
  a = g.createRadialGradient(mx - 60, my - 60, 10, mx, my, r); a.addColorStop(0, "#ff9468"); a.addColorStop(0.65, "#df5539"); a.addColorStop(1, "#a42d20"); g.fillStyle = a; g.fillRect(mx - r, my - r, r * 2, r * 2);
  g.filter = "blur(3px)";
  for (let i = 0; i < 90; i++) { const x = mx - r + rnd() * r * 2, y = my - r + rnd() * r * 2, q = 4 + rnd() * rnd() * 58; g.fillStyle = `rgba(${rnd() < 0.3 ? "255,170,130" : "95,20,18"},${0.06 + rnd() * 0.16})`; g.beginPath(); g.ellipse(x, y, q, q * (0.6 + rnd() * 0.4), rnd() * 3, 0, TAU); g.fill(); }
  g.restore();
  g.filter = "blur(8px)";
  for (let i = 0; i < 70; i++) { const y = 250 + rnd() * 560, x = rnd() * w; g.fillStyle = rnd() < 0.7 ? `rgba(12,7,11,${0.1 + rnd() * 0.3})` : `rgba(150,60,48,${rnd() * 0.12})`; g.beginPath(); g.ellipse(x, y, 60 + rnd() * 260, 5 + rnd() * 20, 0, 0, TAU); g.fill(); }
  // Mountains, far to near
  for (const [base, tall, color, blur] of [[790, 210, "#30181c", 3], [850, 170, "#221216", 1.6], [920, 120, "#1d0f13", 0.6]]) {
    g.filter = `blur(${blur}px)`; g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
    let y = base; for (let x = 0; x <= w; x += 16) { y += (rnd() - 0.5) * 22; const t = base - Math.abs(Math.sin(x * 0.0043 + base) * Math.sin(x * 0.0017 + tall)) * tall; y += (t - y) * 0.3; g.lineTo(x, y); }
    g.lineTo(w, h); g.fill();
  }
});

const softDot = (r, g2, b) => paint(128, 128, (g, w) => { const a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, `rgba(${r},${g2},${b},1)`); a.addColorStop(0.4, `rgba(${r},${g2},${b},.35)`); a.addColorStop(1, `rgba(${r},${g2},${b},0)`); g.fillStyle = a; g.fillRect(0, 0, w, w); });
const fogBank = () => paint(512, 256, (g, w, h) => { const rnd = seeded(3); g.filter = "blur(22px)"; for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`; g.beginPath(); g.ellipse(90 + rnd() * (w - 180), h * 0.35 + rnd() * h * 0.35, 30 + rnd() * 60, 12 + rnd() * 26, 0, 0, TAU); g.fill(); } });

const emblem = () => paint(256, 640, (g, w, h) => {
  const rnd = seeded(8); g.fillStyle = "#5c1512"; g.fillRect(0, 0, w, h); g.fillStyle = "#170c0d"; g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h);
  g.fillStyle = "#c9a26a"; g.beginPath(); g.arc(128, 210, 74, 0, TAU); g.fill(); g.fillStyle = "#5c1512"; g.beginPath(); g.arc(156, 190, 62, 0, TAU); g.fill();
  g.fillStyle = "#c9a26a"; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(128, 340 + i * 56); g.lineTo(160 - i * 6, 366 + i * 56); g.lineTo(128, 392 + i * 56); g.lineTo(96 + i * 6, 366 + i * 56); g.fill(); }
  weather(g, w, h, rnd, 500, "220,150,110", 0.4);
  g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 26; i++) { const x = rnd() * w; g.beginPath(); g.moveTo(x - 14, h); g.lineTo(x, h - rnd() * 90); g.lineTo(x + 14, h); g.fill(); }
});

// ===== The courtyard ===============================================================

const FIRES = [[250, -215], [1350, -215], [-150, -330], [1750, -330]];

function buildArena(scene) {
  const arena = new THREE.Group(); scene.add(arena);
  const mesh = (geo, material, x, y, z, shadow = true) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = shadow; arena.add(m); return m; };
  const std = o => new THREE.MeshStandardMaterial(o);

  const floor = std({ color: "#8c868c", map: texture(slabs(true), [6.5, 3]), bumpMap: texture(slabs(false), [6.5, 3], false), bumpScale: 1.6, roughnessMap: texture(puddles(), [4, 2], false), roughness: 1, metalness: 0.05, envMapIntensity: 1 });
  const floorMesh = mesh(new THREE.PlaneGeometry(4400, 2000).rotateX(-Math.PI / 2), floor, 800, 0, 180, false);

  const wall = texture(masonry(), [9, 1]), stone = std({ map: wall, color: "#8a8084", bumpMap: wall, bumpScale: 3, roughness: 0.95 });
  const plain = std({ map: texture(masonry(), [1, 1]), color: "#b9aaa0", roughness: 0.9 }), red = std({ map: texture(timber("#57201b"), [1, 1]), roughness: 0.62 }), black = std({ map: texture(timber("#231817"), [1, 1]), roughness: 0.6 });
  const iron = std({ color: "#2b2828", metalness: 0.9, roughness: 0.5 }), brass = std({ color: "#9a7236", metalness: 1, roughness: 0.4 });

  // Steps up to the temple
  const step = std({ color: "#332b2d", roughness: 0.9 });
  for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(1500 - i * 30, 26, 60), step, 800, 13 + i * 26, -500 - i * 50);
  mesh(new THREE.BoxGeometry(5200, 156, 700), stone, 800, 78, -1140);
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(1500, 156, 120), stone, 800 + s * 1520, 78, -560);

  // Temple halls: pillars, glowing screens, sweeping roofs
  const paper = texture(paint(256, 256, (g, w, h) => { g.fillStyle = "#d9702c"; g.fillRect(0, 0, w, h); const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, "rgba(40,5,0,.8)"); a.addColorStop(0.6, "rgba(40,5,0,0)"); g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = "#140b0a"; for (let i = 0; i <= 4; i++) { g.fillRect(i * 62, 0, 8, h); g.fillRect(0, i * 62, w, 8); } }), [4, 2]);
  const eave = new THREE.Shape(); eave.moveTo(-470, 60); eave.quadraticCurveTo(-330, -14, 0, -8); eave.quadraticCurveTo(330, -14, 470, 60); eave.quadraticCurveTo(350, 40, 210, 190); eave.lineTo(-210, 190); eave.quadraticCurveTo(-350, 40, -470, 60);
  const screens = new THREE.MeshBasicMaterial({ map: paper, color: "#8a5a40" });
  for (const s of [-1, 1]) { // a hall on each side, with the moon rising between them
    const X = 800 + s * 960;
    mesh(new THREE.PlaneGeometry(640, 300), screens, X, 306, -960, false);
    for (const dx of [-320, -110, 110, 320]) mesh(new THREE.CylinderGeometry(20, 23, 310, 16), red, X + dx, 310, -930);
    mesh(new THREE.BoxGeometry(760, 38, 60), black, X, 474, -930);
    mesh(new THREE.ExtrudeGeometry(eave, { depth: 240, bevelEnabled: false }), black, X, 500, -1060);
    mesh(new THREE.BoxGeometry(450, 20, 260), red, X, 694, -940);
  }

  // The great gate the fighters stand before
  for (const s of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(27, 34, 560, 20), red, 800 + s * 470, 280, -400);
    mesh(new THREE.CylinderGeometry(44, 50, 60, 20), plain, 800 + s * 470, 30, -400);
    for (const y of [130, 400]) mesh(new THREE.CylinderGeometry(33, 34, 14, 20), brass, 800 + s * 470, y, -400);
  }
  const lintel = new THREE.Shape(); lintel.moveTo(-700, 40); lintel.quadraticCurveTo(0, -22, 700, 40); lintel.lineTo(684, 96); lintel.quadraticCurveTo(0, 36, -684, 96); lintel.lineTo(-700, 40);
  mesh(new THREE.ExtrudeGeometry(lintel, { depth: 80, bevelEnabled: true, bevelSize: 4, bevelThickness: 4 }), black, 800, 535, -440);
  mesh(new THREE.BoxGeometry(1120, 36, 40), red, 800, 470, -400);

  // Chains and torn banners
  const link = new THREE.TorusGeometry(8, 2.6, 6, 12), chains = new THREE.InstancedMesh(link, iron, 150), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let n = 0;
  for (const x of [470, 640, 960, 1130]) { const len = x % 100 < 50 ? 20 : 13; for (let i = 0; i < len; i++) { e.set(0, i % 2 ? Math.PI / 2 : 0, 0); m4.compose(new THREE.Vector3(x, 455 - i * 12, -400), q.setFromEuler(e), new THREE.Vector3(0.8, 1, 0.8)); chains.setMatrixAt(n++, m4); } }
  chains.count = n; chains.castShadow = true; arena.add(chains);
  const banners = [], cloth = std({ map: texture(emblem()), side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.5 });
  for (const [x, z] of [[-40, -380], [180, -520], [1420, -520], [1640, -380]]) {
    const g = new THREE.PlaneGeometry(120, 330, 6, 14), b = mesh(g, cloth, x, 330, z); b.userData.live = true; b.userData.rest = g.attributes.position.array.slice(); banners.push(b);
    mesh(new THREE.CylinderGeometry(6, 8, 520, 10), black, x - 74, 260, z - 4); mesh(new THREE.CylinderGeometry(4, 4, 160, 8).rotateZ(Math.PI / 2), black, x - 6, 498, z - 4);
  }

  // Fires in iron bowls
  const flameMaterials = [], bowl = new THREE.LatheGeometry([[0, 0], [26, 4], [44, 22], [50, 40], [46, 40], [38, 22], [0, 12]].map(p => new THREE.Vector2(...p)), 24);
  const flame = () => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, seed: { value: Math.random() * 50 } },
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 u; uniform float t,seed;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p=vec2(u.x*2.-1.,u.y); float w=n(vec2(p.x*2.6+seed,p.y*3.2-t*2.4))*.6+n(vec2(p.x*6.+seed,p.y*7.-t*4.6))*.4;
        float body=1.-abs(p.x+(w-.5)*.75*p.y)/(.62*(1.-p.y*.72)); float f=smoothstep(0.,.55,body*(1.15-p.y)-(w*.95*p.y))*smoothstep(0.,.08,p.y);
        gl_FragColor=vec4(mix(vec3(1.,.16,.02),vec3(1.,.82,.4),smoothstep(.25,.95,f))*f*1.7,f); }` }); flameMaterials.push(m); return m; };
  const lights = FIRES.map(([x, z], i) => {
    const own = o => { o.userData.tag = i ? "other bowl" : "bowl"; }; own(mesh(bowl, iron, x, 96, z)); for (const a of [0, 2.1, 4.2]) { const l = mesh(new THREE.CylinderGeometry(3.4, 5, 112, 8), iron, x + Math.cos(a) * 26, 52, z + Math.sin(a) * 26); l.rotation.z = Math.cos(a) * -0.16; l.rotation.x = Math.sin(a) * 0.16; own(l); }
    const f = mesh(new THREE.PlaneGeometry(120, 170), flame(), x, 200, z, false); f.receiveShadow = false; f.renderOrder = 2; f.userData.live = true;
    if (i > 1) return null;
    const p = new THREE.PointLight("#ff8038", 1, 1100, 1.6); p.position.set(x, 200, z + 50); arena.add(p); return p;
  }).filter(Boolean);

  // Mist sliding over the stones
  const bank = texture(fogBank()), mist = [];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1100, 250), new THREE.MeshBasicMaterial({ map: bank, transparent: true, depthWrite: false, opacity: i < 7 ? 0.42 : 0.2, color: i % 2 ? "#543836" : "#3d3842" }));
    m.position.set(i * 390 - 700, 62, i < 7 ? -120 - i * 60 : 120); m.userData.speed = 0.25 + (i % 3) * 0.16; m.renderOrder = 1; m.userData.live = true; arena.add(m); mist.push(m);
  }

  const sky = new THREE.Mesh(new THREE.PlaneGeometry(6800, 3400), new THREE.MeshBasicMaterial({ map: texture(heavens()), color: "#c9c0c0", fog: false, toneMapped: false }));
  sky.position.set(800, 430, -3000); sky.userData.back = true; arena.add(sky);
  return { arena, banners, flameMaterials, lights, mist, skyMesh: sky, floorMesh };
}

// ===== Stage ========================================================================

export class Stage {
  constructor(canvas, place) { // place: a name from places.js, or nothing for the temple
    this.canvas = canvas; const other = PLACES[place];
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.18;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color("#0a0709"); s.fog = new THREE.Fog("#2c1719", 1250, 3600);
    this.camera = new THREE.PerspectiveCamera(FOV, W / H, 60, 6000);

    this.sky = new THREE.HemisphereLight("#8f9ac0", "#33211f", 1.15); s.add(this.sky);
    const key = (this.key = new THREE.DirectionalLight("#ffe2c6", 2.7)); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 1.2;
    Object.assign(key.shadow.camera, { left: -780, right: 780, top: 520, bottom: -260, near: 50, far: 1700 }); s.add(key, key.target);
    this.rim = new THREE.DirectionalLight("#ff6a48", 2.6); s.add(this.rim, this.rim.target);
    this.cold = new THREE.DirectionalLight("#7fa0ff", 1.3); s.add(this.cold, this.cold.target);
    this.flash = new THREE.PointLight("#ffffff", 0, 900, 1.4); s.add(this.flash);

    // What shiny things reflect: a dark room with a few bright lamps
    const lamp = new THREE.Scene(); lamp.background = new THREE.Color("#1c1416");
    for (const [x, y, z, c, p, size] of [[-3, 3.5, 3, "#fff0dc", 6, 1.3], [4, 1.5, -3, "#ff5a30", 7, 1.5], [3, 3, 3, "#8aa4ff", 2, 1], [0, -5, 0, "#3a1c14", 1, 3]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(size), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(p) })); m.position.set(x, y, z); lamp.add(m); }
    if (other) { const l = other.light; r.toneMappingExposure = l.exposure; s.fog = new THREE.Fog(l.fog, l.near, l.far); this.sky.color.set(l.sky); this.sky.groundColor.set(l.ground); key.color.set(l.key); key.intensity = l.keyPower; this.rim.color.set(l.rim); this.rim.intensity = l.rimPower; this.cold.color.set(l.cold); this.cold.intensity = l.coldPower; lamp.background.set(l.fog).multiplyScalar(0.4); lamp.children[1].material.color.set(l.rim).multiplyScalar(5); lamp.children[3].material.color.set(l.ground); }
    const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(lamp, 0.03).texture; s.environmentIntensity = 0.75;

    Object.assign(this, (other ? other.build : buildArena)(s));
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), new THREE.MeshBasicMaterial({ color: "#050306", transparent: true, opacity: 0, depthWrite: false, fog: false })); this.shade.position.set(800, 300, -95); this.shade.renderOrder = 5; s.add(this.shade);
    this.blob = texture(paint(128, 128, g => { const a = g.createRadialGradient(64, 64, 0, 64, 64, 64); [1, 0.86, 0.5, 0.16, 0].forEach((o, i) => a.addColorStop(i / 4, `rgba(255,255,255,${o})`)); g.fillStyle = a; g.fillRect(0, 0, 128, 128); }));
    this.quality = 1; this.slow = 0; this.last = 0;
    this.waiting = {}; this.queue = []; this.startWorkers();
  }

  // ----- Loading fighters -----
  startWorkers() {
    const count = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    this.jobs = DESIGNS.map((_, i) => i); this.done = 0;
    const next = w => { const c = this.jobs.shift(); if (c !== undefined) w.postMessage(c); else w.terminate(); };
    for (let i = 0; i < count; i++) {
      const w = new Worker("/tools/sculpt-worker.js", { type: "module" });
      w.onmessage = ({ data }) => { unpack(data.char, data.parts); this.arrived(data.char); next(w); };
      w.onerror = () => { w.terminate(); this.noWorkers = true; }; // very old browsers sculpt on demand instead
      next(w);
    }
  }
  arrived(char) { this.done++; (this.waiting[char] || []).forEach(f => f()); this.waiting[char] = []; if (char === 7 && !this.other) this.addStatues(); if (this.onProgress) this.onProgress(this.done / DESIGNS.length); }
  hurry(char) { const i = this.jobs.indexOf(char); if (i > 0) { this.jobs.splice(i, 1); this.jobs.unshift(char); } } // sculpt this one next
  ready(char) {
    if (isSculpted(char)) return Promise.resolve();
    if (this.noWorkers) { sculpt(char); return Promise.resolve(); }
    this.hurry(char);
    return new Promise(ok => (this.waiting[char] ??= []).push(ok));
  }
  has(char) { return isSculpted(char); }

  addGuards({ char, size, at, color }) { // stone likenesses for the other arenas
    const pose = [4, 8, 16, 96, 40, 60, 30, 0, -10, -12, 0, 0, 0, 8], stone = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
    for (const { x, y, z, turn } of at) { const f = new Fighter3D(char, false); for (let i = 0; i < 30; i++) f.setPose(pose, i, 0); f.root.traverse(o => { if (o.isMesh) o.material = stone; }); f.root.position.set(x, y, z); f.root.scale.setScalar(size); f.root.rotation.y = -Math.PI / 2 + turn * 0.5; this.arena.add(f.root); const base = new THREE.Mesh(new THREE.BoxGeometry(200, 400, 150), stone); base.position.set(x, y - 226, z); this.arena.add(base); }
  }
  addStatues() { // the temple guardians are carved after its first champion
    const pose = [6, 12, 20, 130, 34, 128, 14, 0, -12, -14, 0, 0, 0, 14];
    for (const s of [-1, 1]) {
      const f = new Fighter3D(7, false); for (let i = 0; i < 30; i++) f.setPose(pose, i, 0);
      f.root.traverse(o => { if (o.isMesh) { o.material = this.statueStone ??= new THREE.MeshStandardMaterial({ color: "#655753", roughness: 0.95 }); } });
      f.root.position.set(800 + s * 800, 156, -590); f.root.scale.set(1.75, 1.75, 1.75); f.root.rotation.y = -Math.PI / 2 + s * 0.35; this.arena.add(f.root);
      const base = new THREE.Mesh(new THREE.BoxGeometry(220, 60, 170), this.statueStone); base.position.set(800 + s * 800, 130, -590); this.arena.add(base);
    }
  }

  make(char, alt) { const f = new Fighter3D(char, alt); f.groundShadows(this.blob); this.scene.add(f.root); return f; }
  place(f, x, y, face, turn = 0, size = 1) { f.root.position.set(x, y, 0); f.root.scale.set(face * size, size, size); f.root.rotation.y = -turn * face; f.root.visible = true; f.updateShadows(); }

  // ----- Drawing -----
  resize(w, h) { this.size = [w, h]; this.renderer.setPixelRatio(1); this.renderer.setSize(Math.round(w * this.quality), Math.round(h * this.quality), false); }

  // Keeps the game smooth on slower computers by drawing the 3D picture a little smaller.
  pace(now) {
    const dt = now - this.last; this.last = now;
    if (dt > 250) return;
    this.slow = this.slow * 0.97 + dt * 0.03;
    if (this.cool > 0) { this.cool--; return; }
    if (this.slow > 24 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality - 0.15); this.resize(...this.size); this.cool = 90; }
    else if (this.slow > 28 && this.renderer.shadowMap.enabled && this.key.shadow.mapSize.x > 1024) { this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.map?.dispose(); this.key.shadow.map = null; this.cool = 90; }
  }

  /*
   * cam: { x, y, z } from game.js, where z is the zoom. The camera is placed so that anything at
   * depth 0 lands on exactly the same pixel as in the flat effects layer drawn on top.
   */
  render(cam, clock, { dim = 0, fill = 0.62, flash = null, shakeX = 0, shakeY = 0 } = {}) {
    const c = this.camera, D = NEAR_SCALE / cam.z;
    c.position.set(cam.x - shakeX / cam.z, (GROUND - H / 2 + shakeY) / cam.z - cam.y, D);
    c.updateMatrixWorld();
    for (const [l, x, y, z] of [[this.key, -330, 620, 560], [this.rim, 260, 330, -620], [this.cold, 700, 240, 120]]) { l.target.position.set(cam.x, 60, 0); l.position.set(cam.x + x, y, z); l.target.updateMatrixWorld(); }
    this.shade.material.opacity = dim;
    this.sky.intensity = fill * (1 - dim * 0.4);
    if (flash) { this.flash.color.set(flash.color); this.flash.position.set(flash.x, 100 - flash.y * 0.4, 130); this.flash.intensity = flash.power * 6500; } else this.flash.intensity = 0;
    const t = clock / 60;
    this.flameMaterials.forEach(m => (m.uniforms.t.value = t));
    this.lights.forEach((l, i) => (l.intensity = 52000 * (0.85 + 0.12 * Math.sin(t * 9 + i * 2) + 0.1 * Math.sin(t * 23 + i))));
    for (const m of this.mist) { m.position.x += m.userData.speed; if (m.position.x > 2700) m.position.x = -1000; }
    for (const b of this.banners) { const p = b.geometry.attributes.position, r = b.userData.rest; for (let i = 0; i < p.count; i++) { const y = r[i * 3 + 1], k = (165 - y) / 330; p.setZ(i, Math.sin(t * 1.6 + k * 4 + r[i * 3] * 0.02 + b.position.x) * 22 * k); } p.needsUpdate = true; }
    this.renderer.render(this.scene, c);
  }
}
globalThis.Stage = Stage;
