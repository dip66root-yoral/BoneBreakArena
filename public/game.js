/*
 * game.js: the game around the fight. Keyboard, sound, effects, menus and online play.
 *
 * The rules of the fight live in sim.js, the 3D world in stage.js, the fighters' bodies in
 * fighters.js. This file feeds presses to the rules, tells the stage what to show, and draws
 * sparks, slashes, health bars and words on a flat layer on top.
 *
 * Contents: 1 Setup  2 Input  3 Sound  4 Effects  5 Poses  6 Fighter views  7 Attack effects
 *           8 Camera and scene  9 Fight display  10 Fight control  11 Online  12 Screens  13 Loop
 */
"use strict";

// ===== 1. Setup =============================================================

const $ = id => document.getElementById(id);
const canvas = $("game"), hudCanvas = $("hud"), stage = $("stage");
const fxCtx = canvas.getContext("2d"), hudCtx = hudCanvas.getContext("2d");
let ctx = fxCtx; // where drawing goes right now: the effects layer, or the display layer while drawHud runs
// The picture is 1280x720, plus whatever more the shape of the window has room for: OX on each side, OY above and a bit below.
// fit() sets these. The rules in sim.js know nothing about them, so everyone fights the same fight.
let W = 1280, H = 720, OX = 0, OY = 0, GROUND = 610, EDGE = 0; // EDGE: kept clear at the sides, for the notch of a phone
const TICK = 1000 / 60, TAU = Math.PI * 2;
const { CHARS, IN } = Sim;
const params = new URLSearchParams(location.search);
// The only gate from text to page content: the server's rules make the browser refuse all others. Use it for our own words, never for anything another player sent.
const ownGate = globalThis.trustedTypes ? trustedTypes.createPolicy("bonebreak", { createHTML: html => html }) : { createHTML: html => html };
const ownHTML = (el, html) => { el.innerHTML = ownGate.createHTML(html); };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

const BONE = "#ece2d0", DISPLAY = '"Grenze Gotisch", Georgia, serif', BODY = '"Saira Semi Condensed", "Segoe UI", sans-serif';

// Card color, attack glow and dust color for each fighter.
const LOOKS = [
  { card: "#c8463a", glow: "#ff5a45" }, { card: "#4fae78", glow: "#5fe39a" }, { card: "#e8743b", glow: "#ff8a35" }, { card: "#9a76c9", glow: "#b98cff" }, { card: "#7fb8d6", glow: "#9be4ff" },
  { card: "#c9a02f", glow: "#ffc94a" }, { card: "#6f8fe0", glow: "#a9c8ff" }, { card: "#b0563a", glow: "#ff7a50" }, { card: "#9fb23f", glow: "#c4e05a" }, { card: "#e0862f", glow: "#ffa23a" },
  { card: "#5aa6c9", glow: "#8fdcff" }, { card: "#3f74cf", glow: "#74b4ff" }, { card: "#6c6f86", glow: "#e8ecff" }, { card: "#2f9e4f", glow: "#4dff92" },
];
const world3d = new Stage($("world"));

let hudKey = ""; // what the display layer shows now; it is only drawn again when this changes
function fit() {
  // A phone held upright gets the whole game turned a quarter, so it always plays the long way
  const turned = (thumbs.turned = thumbs.on && innerHeight > innerWidth), wide = turned ? innerHeight : innerWidth, high = turned ? innerWidth : innerHeight, app = $("app");
  document.body.classList.toggle("turned", turned);
  app.style.width = `${wide}px`; app.style.height = `${high}px`; app.style.transform = turned ? `translateX(${innerWidth}px) rotate(90deg)` : "";
  const shape = wide / high; W = Math.round(720 * clamp(shape, 16 / 9, 2.8)); H = Math.round(Math.min(1280 / Math.min(shape, 16 / 9), 1120));
  OX = (W - 1280) / 2; OY = Math.round((H - 720) * 0.7); GROUND = 610 + OY;
  const scale = Math.min(wide / W, high / H);
  const notch = getComputedStyle($("notch")), px = n => parseFloat(notch[n]) || 0; EDGE = Math.round((turned ? Math.max(px("paddingTop"), px("paddingBottom")) : Math.max(px("paddingLeft"), px("paddingRight"))) / scale);
  stage.style.width = `${W}px`; stage.style.height = `${H}px`; stage.style.setProperty("--edge", `${EDGE}px`); world3d.frame(W, H, OX, OY);
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  const sharp = clamp(scale * (devicePixelRatio || 1), 0.6, Math.min(1.5, Math.sqrt(2.4e6 / (W * H)))), soft = Math.min(sharp, world3d.mode === "low" || world3d.quality < 0.8 ? 0.75 : 1.25);
  canvas.width = Math.round(W * soft); canvas.height = Math.round(H * soft);
  hudCanvas.width = Math.round(W * sharp); hudCanvas.height = Math.round(H * sharp); hudKey = "";
  world3d.resize(W * sharp, H * sharp);
}
let fitting = 0;
addEventListener("resize", () => { clearTimeout(fitting); fitting = setTimeout(fit, 80); });
thumbs.start(params.has("touch"));
try { world3d.mode = localStorage.getItem("graphics") || "auto"; } catch { /* storage is switched off */ }
fit(); world3d.setMode(world3d.mode);

// ===== 2. Input =============================================================

const KEYS = [
  { LEFT: ["KeyA"], RIGHT: ["KeyD"], UP: ["KeyW"], DOWN: ["KeyS"], LIGHT: ["KeyF"], HEAVY: ["KeyG"], SPECIAL: ["KeyH"], FIRE: ["KeyR"] },
  { LEFT: ["ArrowLeft"], RIGHT: ["ArrowRight"], UP: ["ArrowUp"], DOWN: ["ArrowDown"], LIGHT: ["KeyK", "Numpad1"], HEAVY: ["KeyL", "Numpad2"], SPECIAL: ["Semicolon", "Numpad3"], FIRE: ["KeyI", "Numpad0"] },
];
const held = new Set();   // keys down right now
const tapped = new Set(); // keys pressed since the last tick, so very quick taps still count

addEventListener("keydown", e => {
  if (e.target.tagName === "INPUT") return;
  if (e.code.startsWith("Arrow") || (e.code === "Space" && game)) e.preventDefault();
  if (!e.repeat) { held.add(e.code); tapped.add(e.code); onKey(e); }
});
addEventListener("keyup", e => held.delete(e.code));
addEventListener("blur", () => { held.clear(); tapped.clear(); });

function readKeys(set) {
  let bits = 0;
  for (const name in KEYS[set]) if (KEYS[set][name].some(k => held.has(k) || tapped.has(k))) bits |= IN[name];
  return bits;
}

function readPad(index) {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  const p = pads[index];
  if (!p) return 0;
  const on = i => p.buttons[i] && p.buttons[i].pressed, [x = 0, y = 0] = p.axes;
  return (x < -0.45 || on(14) ? IN.LEFT : 0) | (x > 0.45 || on(15) ? IN.RIGHT : 0) |
         (y < -0.55 || on(12) || on(0) ? IN.UP : 0) | (y > 0.5 || on(13) || on(4) ? IN.DOWN : 0) |
         (on(2) ? IN.LIGHT : 0) | (on(3) ? IN.HEAVY : 0) | (on(1) || on(5) ? IN.SPECIAL : 0) | (on(6) || on(7) ? IN.FIRE : 0);
}

// Start on a gamepad pauses, and goes on again
let startHeld = false;
function readStart() {
  const now = !!navigator.getGamepads && [...navigator.getGamepads()].some(p => p && p.buttons[9] && p.buttons[9].pressed);
  if (now && !startHeld && game && (screen === null || screen === "pause")) onKey({ code: "Escape" });
  startHeld = now;
}

const readSolo = () => readKeys(0) | readKeys(1) | readPad(0) | thumbs.read(game.s.f[game.me || 0].face);
const readPlayer = i => readKeys(i) | readPad(i);

// ===== 3. Sound =============================================================
// audio-manager.js mixes and plays, sounds.js makes the sounds, announcer.js speaks. Here we only say what happened.

const audio = new AudioManager(), announcer = new Announcer(audio);
const speakAnnouncer = (text, options) => announcer.speak(text, options); // for example speakAnnouncer("Round 1", { dramatic: true })
const THROAT = [0.8, 0.9, 0.56, 0.94, 0.86, 0.9, 0.74, 0.62, 0.72, 0.88, 0.64, 0.76, 0.54, 0.7]; // how deep each fighter's voice is: below 1 is deeper
const wakeSound = e => { const first = !audio.ctx; audio.wake(!!e); if (first && audio.ctx) announcer.prepare(); };
for (const name of ["pointerdown", "pointerup", "touchend", "keydown", "click"]) addEventListener(name, wakeSound, true); // phones only count lifting the finger
wakeSound(); // Browsers that know the game let the music start by itself. Everywhere else it is loaded now and starts with the first touch.
const sideOf = x => (x - cam.x) / (W / 2);
const play = (name, x) => audio.play(name, { pan: x === undefined ? 0 : sideOf(x), to: audio.fight });
// Who is making the sound: where they stand and how deep their voice is
const speaker = i => { const f = game.s.f[i]; return { pan: sideOf(f.x), throat: THROAT[f.char] }; };
const strike = i => audio.strike(CHARS[game.s.f[i].char].id, speaker(i));
// Specials that are a rush, not a shot, have no event of their own when they are let loose
function hearRushes(s) {
  s.f.forEach((f, i) => {
    const sp = CHARS[f.char].sp;
    if (sp.dash && f.st === "attack" && f.move === "special" && f.t >= sp.startup && views[i].rushed !== f.seq) { views[i].rushed = f.seq; strike(i); }
  });
}

// ===== 4. Effects ===========================================================

let bits = [], popups = [], lights = [], blasts = [], patches = [], shake = 0;

// Soft round glow, drawn once per color and then reused.
const glowCache = {};
function glowSprite(color) {
  if (glowCache[color]) return glowCache[color];
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, rgba(color, 1)); r.addColorStop(0.25, rgba(color, 0.55));
  r.addColorStop(0.6, rgba(color, 0.14)); r.addColorStop(1, rgba(color, 0));
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (glowCache[color] = c);
}
function glow(x, y, r, color, alpha = 1, squash = 1) {
  if (alpha <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowSprite(color), x - r, y - r * squash, r * 2, r * 2 * squash);
  ctx.globalAlpha = 1;
}

function addBit(kind, x, y, vx, vy, life, size, color) {
  if (bits.length < 450) bits.push({ kind, x, y, vx, vy, life, max: life, size, color });
}
function sparks(x, y, dir, n, speed, color) {
  for (let i = 0; i < n; i++) {
    const a = rand(-1.1, 1.1), v = rand(0.3, 1) * speed;
    addBit("spark", x, y, Math.cos(a) * v * dir, Math.sin(a) * v - 2, rand(10, 24), rand(1.5, 3.5), i % 3 ? color : "#fff3df");
  }
}
// A blow that lands: a hard flash where it touches, then what comes off the body. A blade opens a line and throws blood along it,
// a weapon without an edge knocks out splinters of light, a fist shakes off sweat and dust.
function wound(e, look, arm) {
  const hard = e.special ? 1 : e.heavy ? 0.7 : 0.25, hurt = views[1 - e.i], drops = (INSIDE[hurt.char] || FLESH)[2], blood = (INSIDE[hurt.char] || FLESH)[0], n = calm ? 0.5 : 1, magic = e.special || e.burn;
  hurt.body.struck(e.x, -e.y, e.dir, hard, arm === "blade"); hurt.jolt = 0.35 + hard * 0.65;
  cam.kick += e.dir * (0.010 + 0.034 * hard);
  flash(e.x, e.y, 60 + 80 * hard, magic ? look.glow : "#ffe2b8", 6 + Math.round(8 * hard)); addBit("star", e.x, e.y, 0, 0, 5 + Math.round(3 * hard), 22 + 34 * hard, magic ? look.glow : "#ffdcae");
  if (arm === "blade") addBit("slash", e.x, e.y, e.dir, rand(-0.9, 0.9), 9 + Math.round(4 * hard), 38 + 62 * hard, "#fff1dc");
  const wide = arm === "blade" ? 0.45 : 0.9, much = (arm === "blade" ? 1.5 : arm ? 1 : 0.7) * n;
  for (let i = 0; i < (10 + 34 * hard) * much; i++) { const a = rand(-wide, wide) - 0.25, v = rand(0.15, 1) ** 1.5 * (9 + 15 * hard); addBit("ink", e.x, e.y + rand(-6, 6), Math.cos(a) * v * e.dir, Math.sin(a) * v - 1, rand(20, 44), rand(0.6, 1.5 + 1.5 * hard), i % 4 ? blood : drops); }
  for (let i = 0; i < 2 + 4 * hard; i++) addBit("mist", e.x + rand(-6, 6), e.y + rand(-8, 8), e.dir * rand(1, 4 + 5 * hard), rand(-1.6, 0.6), rand(12, 24), rand(8, 15 + 14 * hard), blood);
  if (arm !== "blade") for (let i = 0; i < (8 + 14 * hard) * n; i++) { const a = rand(-1.5, 1.5), v = rand(0.2, 1) * (7 + 9 * hard); addBit("sweat", e.x + rand(-8, 8), e.y + rand(-10, 10), Math.cos(a) * v * e.dir, Math.sin(a) * v - 2, rand(12, 26), rand(0.7, 1.9), "#ffe9d2"); }
  if (arm || magic) sparks(e.x, e.y, e.dir, (6 + 16 * hard) * n, 10 + 9 * hard, magic ? look.glow : "#ffb35c");
  if (e.heavy) dust(hurt.sx || e.x, 5 + 8 * hard, 4 + 4 * hard);
  if (magic) ring(e.x, e.y, 24 + 26 * hard, look.glow);
}
function ink(x, y, dir, n, speed) {
  for (let i = 0; i < n; i++) addBit("ink", x, y, dir * rand(1, speed), rand(-speed, speed * 0.3), rand(18, 36), rand(1, 3.6), i % 3 ? "#6a0907" : "#8f120c");
}
function dust(x, n, spread) {
  for (let i = 0; i < n; i++) addBit("dust", x + rand(-20, 20), rand(-6, 2), rand(-spread, spread), rand(-1.6, -0.2), rand(18, 36), rand(8, 20), "#8c7a72");
}
function ring(x, y, size, color, flat) { addBit(flat ? "flatring" : "ring", x, y, 0, 0, 18, size, color); }
function flash(x, y, r, color, life = 16) { lights.push({ x, y, r, color, life, max: life }); }
function popup(x, y, text, size, color) { popups.push({ x: x + rand(-14, 14), y, text, size, color, life: 48 }); }
// Fire from fire.js: a ball of it going off, and flames that stay on the floor for a while
const lavish = () => world3d.quality >= 0.5 && !world3d.software; // slower machines get fewer flames
function blast(x, y, size, char = -1, life = 26) { if (blasts.length < 14) blasts.push({ x, y, size, char, life, max: life, turn: rand(0, TAU) }); }
function scorch(x, size, char = -1, life = 80) { if (patches.length < (lavish() ? 22 : 9)) patches.push({ x: clamp(x, 20, Sim.WORLD_W - 20), size, char, life, max: life, seed: Math.floor(rand(0, 60)) }); }
function clearEffects() { bits = []; popups = []; lights = []; blasts = []; patches = []; shake = 0; }

function updateEffects() {
  for (const b of bits) {
    b.life--; if (b.kind === "slash") continue;
    b.x += b.vx; b.y += b.vy;
    if (b.kind === "spark") { b.vx *= 0.9; b.vy = b.vy * 0.9 + 0.35; }
    else if (b.kind === "ink" || b.kind === "rock" || b.kind === "sweat") {
      b.vx *= 0.96; b.vy += 0.6;
      if (b.y > 0) { b.y = 0; b.vx = b.vy = 0; }
    } else if (b.kind === "ember") { b.vx += rand(-0.15, 0.15); b.vy -= 0.04; }
    else if (b.kind !== "slash") { b.vx *= 0.93; b.vy *= 0.95; }
  }
  bits = bits.filter(b => b.life > 0);
  for (const p of popups) { p.life--; p.y -= p.life > 38 ? 1.8 : 0.35; }
  popups = popups.filter(p => p.life > 0);
  for (const b of blasts) b.life--;
  blasts = blasts.filter(b => b.life > 0);
  for (const p of patches) p.life--;
  patches = patches.filter(p => p.life > 0);
  for (const l of lights) l.life--;
  lights = lights.filter(l => l.life > 0);
  shake *= 0.86;
}

function drawBits() {
  for (const b of bits) {
    const t = b.life / b.max;
    if (b.kind === "ink") {
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = b.color;
      const wet = b.y === 0, long = Math.min(3, 1 + Math.hypot(b.vx, b.vy) * 0.16); // drops stretch as they fly and spread where they land
      ctx.beginPath(); ctx.ellipse(b.x, b.y, b.size * (wet ? 2.2 : long), b.size * (wet ? 0.45 : 0.8), wet ? 0 : Math.atan2(b.vy, b.vx), 0, TAU); ctx.fill();
    } else if (b.kind === "rock") { // a broken piece of the floor, turning as it flies
      const turn = b.y === 0 ? b.size : b.size + b.life * 0.09 * (b.vx < 0 ? -1 : 1), c = Math.cos(turn), n = Math.sin(turn), at = (x, y) => [b.x + (x * c - y * n) * b.size, b.y + (x * n + y * c) * b.size];
      ctx.globalAlpha = Math.min(1, t * 3); ctx.fillStyle = b.color; ctx.beginPath(); ctx.moveTo(...at(-1.2, -0.3)); ctx.lineTo(...at(-0.2, -1)); ctx.lineTo(...at(1.2, -0.5)); ctx.lineTo(...at(0.9, 0.7)); ctx.lineTo(...at(-0.6, 0.9)); ctx.fill();
      ctx.fillStyle = "rgba(255,150,90,.28)"; ctx.beginPath(); ctx.moveTo(...at(-1.2, -0.3)); ctx.lineTo(...at(-0.2, -1)); ctx.lineTo(...at(1.2, -0.5)); ctx.lineTo(...at(0, 0)); ctx.fill(); // its lit side
    } else if (b.kind === "mist") glow(b.x, b.y, b.size * (2.6 - 1.6 * t), b.color, t * 0.6);
    else if (b.kind === "dust") glow(b.x, b.y, b.size * (2.4 - t), b.color, t * 0.35);
  }
  ctx.globalCompositeOperation = "lighter";
  for (const b of bits) {
    const t = b.life / b.max;
    if (b.kind === "spark") {
      ctx.globalAlpha = t; ctx.strokeStyle = b.color; ctx.lineWidth = b.size * t; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 2.4, b.y - b.vy * 2.4); ctx.stroke();
    } else if (b.kind === "ember") glow(b.x, b.y, b.size * 2.5, b.color, t);
    else if (b.kind === "sweat") { ctx.globalAlpha = Math.min(0.75, t * 1.5); ctx.strokeStyle = b.color; ctx.lineWidth = b.size; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.9 - 0.4, b.y - b.vy * 0.9); ctx.stroke(); }
    else if (b.kind === "star") { // the moment of contact: a small burst of hard light, gone at once
      const r = b.size * (1.15 - 0.5 * t), k = t * t; glow(b.x, b.y, r * 1.1, b.color, k); glow(b.x, b.y, r * 0.4, "#ffffff", t);
      ctx.fillStyle = b.color; ctx.globalAlpha = 0.85 * t; ctx.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + b.size, q = i % 2 ? r * 0.13 : r * (0.55 + 0.75 * ((i * 37 % 11) / 11)) * (0.5 + 0.5 * k); ctx.lineTo(b.x + Math.cos(a) * q, b.y + Math.sin(a) * q); } ctx.fill(); }
    else if (b.kind === "slash") { // the edge of a blade catching the light on its way through
      const w = b.size * 0.045 * t; ctx.save(); ctx.translate(b.x + (1 - t) * 18 * Math.sign(b.vx || 1), b.y); ctx.rotate(b.turn ??= b.vy || 0.3); ctx.globalAlpha = t; ctx.fillStyle = b.color; ctx.beginPath(); ctx.moveTo(-b.size, 0); ctx.quadraticCurveTo(0, -w * 2, b.size, 0); ctx.quadraticCurveTo(0, w, -b.size, 0); ctx.fill(); ctx.restore(); }
    else if (b.kind === "ring" || b.kind === "flatring") {
      const r = b.size * (1 - 0.7 * t * t);
      ctx.globalAlpha = t * 0.8; ctx.strokeStyle = b.color; ctx.lineWidth = 0.8 + 2.6 * t;
      ctx.beginPath(); ctx.ellipse(b.x, b.y, r, b.kind === "ring" ? r : r * 0.2, 0, 0, TAU); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

function drawBlasts() {
  ctx.globalCompositeOperation = "lighter";
  for (const b of blasts) { const t = 1 - b.life / b.max; glow(b.x, b.y, b.size * 1.5, OWN_FIRE[b.char] ? OWN_FIRE[b.char][1] : "#ff7a22", (1 - t) * 0.55); burst(ctx, b.x, b.y, b.size, t, { char: b.char, turn: b.turn }); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
function drawPatches() {
  if (!patches.length) return;
  ctx.globalCompositeOperation = "lighter";
  for (const p of patches) { const k = Math.min(1, (p.max - p.life) / 6, p.life / 26); glow(p.x, 0, p.size * 2.2, OWN_FIRE[p.char] ? OWN_FIRE[p.char][1] : "#ff6a1c", 0.5 * k, 0.25); flame(ctx, p.x, 6, p.size, { char: p.char, seed: p.seed, time: clock, tall: 0.5 + 0.5 * k, alpha: k }); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}

function drawPopups() {
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  for (const p of popups) {
    const pop = 1 + Math.max(0, p.life - 40) * 0.09;
    ctx.globalAlpha = Math.min(1, p.life / 14);
    ctx.font = `700 ${p.size * pop * 1.15}px ${DISPLAY}`;
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(12,8,10,.8)";
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function frost(x, n) { for (let i = 0; i < n; i++) addBit("ember", x + rand(-45, 45), -rand(0, 170), rand(-1.5, 1.5), rand(-1, 1.5), rand(24, 60), rand(1.5, 5), i % 2 ? "#bfeaff" : "#ffffff"); }

// Just above a fighter's head, wherever it is right now.
function overhead(i) {
  const j = views[i].joints, c = game.s.f[i].char;
  return game.s.f[i].y + Math.min(-70, j ? j.head.y - 30 : -190) - (c === 4 || c === 7 ? 28 : c === 3 || c === 5 ? 24 : 14); // room for antlers, horns, ears and bells
}

const fireColor = char => (OWN_FIRE[char] ? OWN_FIRE[char][1] : "#ff7a22");

// Turns something that happened in the simulation into sound and light.
// What landed: "blade", "blunt" or, for fists, feet and heads, nothing
const BLUNT = new Set(["cane", "maul", "beaters", "marotte", "thunderhammer"]);
function struckWith(i) {
  const f = game.s.f[i], d = views[i].body.d, arm = d.weapon; if (f.st !== "attack") return null;
  const { limb, name } = techniqueOf(f.char, f.move, IDLE[f.char], d, f.seq);
  if (limb !== "w" && limb !== "butt" && !(arm.carry && limb === "n") && !((arm.pair || arm.off) && limb === "f")) return null;
  return limb === "butt" || name === "pommel" || BLUNT.has(arm.kind) ? "blunt" : "blade";
}

function showEvent(e) {
  if (game.seen.has(e.key)) return; // online, the same event can arrive twice
  game.seen.add(e.key);
  hearRushes(game.s); // the rush is heard before the blow it lands
  const f = e.i === undefined ? null : game.s.f[e.i];
  const look = f ? views[e.i].look : LOOKS[0];
  if (e.k === "swing") { const m = CHARS[f.char].moves[f.move]; audio.swing({ ...speaker(e.i), heavy: e.heavy, startup: m ? m.startup : 7 }); }
  else if (e.k === "special") {
    audio.call(CHARS[f.char].id, speaker(e.i));
    flash(f.x, f.y - 90, 420, look.glow, 40);
    ring(f.x, f.y - 90, 170, look.glow);
    for (let i = 0; i < 26; i++) addBit("ember", f.x + rand(-60, 60), f.y - rand(0, 180), rand(-1, 1), rand(-3, -0.5), rand(24, 50), rand(1.5, 4), look.glow);
  } else if (e.k === "hit") {
    audio.hit({ damage: e.dmg, heavy: e.heavy || e.special, launch: f.st === "attack" && f.move === "launch", combo: e.combo, stop: game.s.freeze / 60, pan: sideOf(e.x), throat: speaker(1 - e.i).throat, arm: e.burn ? null : struckWith(e.i) });
    wound(e, look, e.burn ? null : struckWith(e.i));
    if (e.heavy) { shake = Math.max(shake, e.special ? 20 : 13); }
    const hurt = game.s.f[1 - e.i], above = overhead(1 - e.i); // numbers sit above the head, clear of both bodies
    popup(hurt.x, above, String(e.dmg), e.heavy ? 30 : 22, e.heavy ? "#ffd9a0" : BONE);
    if (game.s.f[1 - e.i].st === "frozen") { play("freeze", e.x); popup(hurt.x, above - 34, "Frozen", 30, "#bfeaff"); frost(e.x, 40); }
    if (e.burn) { play("boom", e.x); blast(e.x, e.y, 105, e.char); views[1 - e.i].burning = 80; views[1 - e.i].burnt = e.char; for (let i = 0; i < 3; i++) scorch(hurt.x + rand(-60, 60), rand(20, 34), e.char, 70); }
    else if (e.special) blast(e.x, e.y, 125, e.char, 28);
    if (thumbs.on && !audio.quiet && navigator.vibrate && e.heavy) navigator.vibrate(e.special ? 45 : 22);
    if (e.counter) popup(hurt.x, above - 32, "Counter", 24, "#ff9a6b");
    if (e.armored) popup(hurt.x, above - 32, "Armored", 24, "#ffb066");
    const hit = views[1 - e.i], by = f.st === "attack" ? techniqueOf(f.char, f.move, IDLE[f.char], views[e.i].body.d, f.seq).name : "";
    hit.flash = e.heavy ? 7 : 4; hit.took = reaction(by, f.move, e.heavy, f.seq); hit.fall = fallOf(hurt.char, f.seq); hit.pain = 1;
    const side = hudCombo[e.i];
    if (e.combo > 1) { side.count = e.combo; side.dmg = game.s.f[1 - e.i].comboDmg; side.life = 90; side.pop = 1; }
  } else if (e.k === "block") {
    audio.block({ heavy: e.heavy || e.special, pan: sideOf(e.x) });
    sparks(e.x, e.y, -e.dir, 7, 8, "#d9d2c4");
    ring(e.x, e.y, e.heavy ? 40 : 26, "#cfc6b6");
    if (e.burn) { play("land", e.x); blast(e.x, e.y, 70, e.char, 18); }
    if (e.heavy) shake = Math.max(shake, 5);
  } else if (e.k === "guardbreak") {
    play("breakguard", e.x);
    sparks(e.x, e.y, e.dir, 34, 18, "#f4e6c8");
    ring(e.x, e.y, 80, "#f4e6c8");
    popup(e.x, -215, "Guard broken", 34, "#ffcf8a");
    shake = 15;
  } else if (e.k === "fire" && e.kind === "flame") {
    play(f.char === 10 ? "zap" : "fireball", e.x); blast(f.x + f.face * 60, -104, 62, f.char, 14); flash(f.x + f.face * 60, -100, 240, fireColor(f.char), 12); shake = Math.max(shake, 4);
  } else if (e.k === "fire") {
    strike(e.i);
    if (e.kind === "wave") {
      shake = 18; dust(e.x, 22, 9);
      ring(e.x, 0, 300, look.glow, true);
      flash(e.x, -20, 460, look.glow, 26); blast(e.x, -30, 150, f.char);
      for (let i = 0; i < 24; i++) addBit("ember", e.x + rand(-70, 70), rand(-20, 0), rand(-5, 5), rand(-9, -2), rand(20, 46), rand(2, 5), look.glow);
    }
    if (e.kind === "pyre") { shake = 9; flash(f.x, -90, 380, look.glow, 24); ring(f.x, 0, 170, look.glow, true); blast(f.x, -60, 130, f.char); for (let i = 0; i < 6; i++) scorch(f.x + (i - 2.5) * 44, 34, f.char, 90); }
  } else if (e.k === "burst") {
    const c = e.kind === "bolt" ? "#cfe0ff" : e.kind === "rift" || e.kind === "beam" ? look.glow : "#ffb347", march = f.char === 10; // four bolts in a row are a little smaller each
    play(e.kind === "bolt" ? "thunder" : "boom", e.x);
    shake = Math.max(shake, march ? 11 : 17); flash(e.x, -60, march ? 360 : 520, c, march ? 14 : 22); ring(e.x, 0, 240, c, true); dust(e.x, 18, 8);
    sparks(e.x, -20, 1, 18, 16, c); sparks(e.x, -20, -1, 18, 16, c);
    if (e.kind === "bomb") { blast(e.x, -70, 190, -1, 32); for (let i = 0; i < 5; i++) scorch(e.x + (i - 2) * 46, 30, -1, 100); }
    if (e.kind === "bomb") for (let i = 0; i < 20; i++) addBit("ember", e.x + rand(-60, 60), rand(-110, -10), rand(-5, 5), rand(-6, 0), rand(18, 44), rand(4, 13), i % 3 ? "#ff7a22" : "#ffd070");
  } else if (e.k === "blink") {
    strike(e.i);
    for (const x of [e.from, e.x]) {
      ring(x, -90, 90, look.glow);
      flash(x, -90, 220, look.glow, 14);
      for (let i = 0; i < 14; i++) addBit("dust", x + rand(-20, 20), -rand(10, 160), rand(-3, 3), rand(-2, 1), rand(16, 32), rand(12, 24), "#4b3568");
    }
  } else if (e.k === "caught") { // the shield is back on the arm
    play("blunt", e.x); ring(f.x + f.face * 20, f.y - 108, 46, look.glow); sparks(f.x + f.face * 24, f.y - 108, f.face, 8, 7, look.glow);
  } else if (e.k === "clash") {
    play("breakguard"); ring(e.x, e.y, 160, "#ffffff"); flash(e.x, e.y, 320, look.glow, 20); play("boom", e.x); blast(e.x, e.y, 170, -1, 30); shake = 14;
  } else if (e.k === "land") { play("land", f.x); dust(f.x, e.hard ? 14 : 5, e.hard ? 5 : 2.5); if (e.hard) shake = Math.max(shake, 7); }
  else if (e.k === "jump") dust(f.x, 4, 2);
  else if (e.k === "dash") { play("whoosh", f.x); dust(f.x, 8, 3.5); if (f.dash > 0) for (let i = 0; i < 3; i++) scorch(f.x - f.face * i * 30, 18, f.char, 34 + i * 8); }
  else if (e.k === "cold") views[e.i].cold = 24;
  else if (e.k === "nometer") views[e.i].nometer = 30;
}

// ===== 5. Fighter poses =====================================================
/*
 * A pose is 14 angles in degrees. For limbs 0 points down, 90 forward, 180 up.
 * [lean, head, near arm upper, lower, far arm upper, lower, near leg upper, lower, far leg upper, lower,
 *  weapon, whole-body turn, twist of the chest towards the camera, how far the elbows stick out]
 */
const FLIPS = new Set([3, 5, 9]);
const IDLE = [
  [12, -4, 34, 98, 52, 104, -20, -44, 32, -4, 128, 0, 42, 16],
  [5, -2, 26, 92, 60, 100, -14, -26, 22, 2, 158, 0, 44, 20],
  [20, -16, 22, 74, 40, 88, -24, -40, 32, -10, 146, 0, 44, 28],
  [18, -8, 30, 132, 66, 112, -32, -66, 44, -14, 184, 0, 46, 18],
  [10, -4, 26, 84, 58, 96, -24, -46, 34, -4, 146, 0, 42, 18],
  [-3, 8, 8, 86, 60, 138, -18, -34, 26, 4, 142, 0, 50, 34],
  [14, -8, 32, 118, 62, 104, -26, -48, 36, -8, 164, 0, 44, 20],
  [22, -10, 24, 84, 46, 98, -26, -42, 34, -8, 138, 0, 40, 30],
  [6, -2, 26, 72, -34, 30, -16, -30, 24, 2, 104, 0, 38, 14],
  [10, -6, 24, 88, 64, 104, -28, -56, 38, -8, 122, 0, 48, 26],
  [14, -10, 26, 84, 50, 96, -26, -42, 36, -6, 140, 0, 42, 28],
  [16, -10, 26, 124, 68, 112, -32, -60, 46, -12, 204, 0, 40, 26],
  [5, 10, -12, 18, 34, 74, -18, -32, 26, -4, 54, 0, 48, 24],
  [0, 2, 20, 84, 66, 118, -14, -26, 24, 0, 172, 0, 48, 26],
];
const POSE = {
  crouch: [24, -14, 74, 160, 66, 156, 20, -84, 84, -22, 172, 0, 30, 14],
  jump: [12, 0, 70, 112, -34, 16, 74, -32, 12, -52, 150, 0],
  fall: [4, 0, 100, 130, -60, -20, 34, -20, -16, -46, 160, 0],
  hit: [-26, -34, 48, 18, -42, -12, 28, 10, -20, -34, 60, 0],
  air: [-18, -36, 64, 34, -54, -24, 54, 12, 20, -20, 60, -62],
  down: [0, -6, 20, 36, -24, -44, 14, -10, 2, -14, 30, -90, 30, 40],
  face: [-6, -16, 120, 150, 60, 110, 8, -16, -6, -10, 60, 88, 14, 34],
  rise: [44, 10, 60, 40, -20, -10, 20, -84, 96, 0, 40, -22, 10, 30],
  dizzy: [20, 28, 10, 24, -4, 12, 22, -10, -18, -36, 20, 0],
  win: [-6, -10, 148, 172, -20, 40, 14, 4, -14, -14, 180, 0],
  gone: [30, 0, 80, 140, 40, 120, 90, -40, 60, -70, 0, 0],
};
for (const k in POSE) if (POSE[k].length < 14) POSE[k].push(26, 24);
// Attacks are in moves.js.

function targetPose(f, clock, v) {
  if (f.st === "walk") { // the legs come from footwork() below
    const p = IDLE[f.char].slice(), dir = Math.sign(f.vx) * f.face || 1;
    p[0] += 5 * dir; p[1] -= 4 * dir;
    const w = Math.sin(v.gait * TAU), sw = MANNER[f.char][2]; // chest and arms swing against the legs
    p[12] += 9 * w; p[2] += 7 * w * sw; p[3] += 5 * w * sw; p[4] -= 7 * w * sw; p[1] += 1.5 * Math.cos(v.gait * TAU * 2);
    return [p, 0.18];
  }
  if (f.st === "jump") {
    if (!FLIPS.has(f.char) || Math.abs(f.vx) < 2 || f.aired) return [f.vy < 0 ? POSE.jump : POSE.fall, 0.25];
    const up = CHARS[f.char].jump, t = smooth(unit((f.vy + up * 0.75) / (up * 1.45))), p = (t > 0.05 && t < 0.86 ? POSE.gone : t < 0.5 ? POSE.jump : POSE.fall).slice(); // the acrobats turn a somersault
    p.spinTurn = Math.sign(f.vx) * f.face * 360 * t;
    return [p, 0.3];
  }
  if (f.st === "crouch" || f.st === "block") {
    const p = POSE.crouch.slice();
    if (f.st === "block") {
      const jolt = Math.max(0, 1 - f.t / 9); // the blow is felt through the guard
      p[0] -= 14 + 16 * jolt; p[1] -= 10 - 14 * jolt; p[12] = v.seen % 2 ? 8 : 58; p[2] += 12 * jolt; p[4] += 14 * jolt; if (v.seen % 2) { p[4] += 24; p[5] += 14; }
      if (v.body.d.weapon.off) { p[2] = -30 + 10 * jolt; p[3] = 60; p[4] = 74 - 12 * jolt; p[5] = 112 + 10 * jolt; p[10] = 222; p[12] = 20; p[13] = 8; } // stands behind the shield
    } else { const b = Math.sin(clock * 0.08); p[0] += b; p[3] += 1.5 * b; p[5] -= 1.5 * b; }
    return [p, 0.45];
  }
  if (f.st === "dash") { const p = clipAt(f.char, dodgeOf(f.char, f.dash < 0), f.t, IDLE[f.char], v.body.d); p.exact = true; return [p, 0.8]; }
  if (f.st === "frozen") return [POSE.hit, f.t < 3 ? 0.4 : 0];
  if (f.st === "hit" && !(f.y < 0 || f.launched)) { // snapped back at once, then a slower fight for balance
    const full = v.hurt[v.took], back = unit((f.t - 7) / Math.max(6, f.stun + f.t - 7)), p = full.map((a, i) => lerp(a, IDLE[f.char][i], 0.75 * smooth(back)));
    p[1] += f.t < 9 ? 10 * Math.sin(f.t * 1.1) : 0;
    p.spin = v.took === "spun" ? -360 * smooth(unit(f.t / Math.max(12, f.stun + f.t - 2))) : 0;
    return [p, f.t < 4 ? 0.62 : 0.3];
  }
  if (f.st === "hit" || (f.st === "ko" && f.y < 0)) { // thrown through the air: the body turns over, arms and legs trailing
    const p = POSE.air.slice(), t = v.airtime, w = Math.sin(t * 0.35);
    p[11] = -Math.min(88, 24 + t * 3.2); p[2] += 40 * w; p[4] -= 34 * w; p[6] += 16 * w; p[8] -= 18 * w; p[7] -= 20; p[12] = 30 + 24 * Math.sin(t * 0.17);
    if (v.fall === "face") { p[11] = Math.min(82, t * 3.4); p.spin = 180 * smooth(unit(t / 16)); p[1] += 20; } // spun round, and down on the face
    if (v.fall === "flip") p.spinTurn = -(24 + 424 * smooth(unit(t / 30))); // head over heels
    return [p, 0.4];
  }
  if (f.st === "ko" || f.st === "down") {
    const p = (v.fall === "face" ? POSE.face : POSE.down).slice(), jolt = Math.max(0, 1 - f.t / 12) * (f.st === "down" ? 1 : 0); p.spin = v.fall === "face" ? 180 : 0;
    p[2] += 26 * jolt; p[4] += 30 * jolt; p[6] += 22 * jolt; p[8] += 26 * jolt; // arms and legs bounce as the back meets the floor
    return [p, f.st === "ko" ? 0.2 : 0.4];
  }
  if (f.st === "getup" && (v.fall === "face" || ACROBAT.has(f.char))) { const p = clipAt(f.char, v.fall === "face" ? "pushup" : "kipup", f.t, IDLE[f.char], v.body.d); p.exact = true; return [p, 0.6]; }
  if (f.st === "getup") return f.t < 7 ? [POSE.rise, 0.34] : [POSE.crouch, 0.34]; // rolls up over one knee
  if (f.st === "win") { const p = clipAt(f.char, `win${f.char}`, v.since, IDLE[f.char], v.body.d); p[0] += 1.2 * Math.sin(clock * 0.05); p.exact = true; return [p, 0.3]; }
  if (f.st === "dizzy") {
    const p = POSE.dizzy.slice(), s = Math.sin(clock * 0.1);
    p[0] += 12 * s; p[1] += 16 * Math.cos(clock * 0.1);
    return [p, 0.2];
  }
  // On guard: slow breathing, and hands that drift a little out of step with each other
  const spent = v.tired, wait = (v.since - 150) % 300, habit = v.since > 150 && wait < 90 && spent < 0.5; // now and then, something of their own
  const p = habit ? clipAt(f.char, `habit${f.char}`, wait, IDLE[f.char], v.body.d) : IDLE[f.char].slice(), [pace, , loose] = MANNER[f.char], t = clock * pace, b = Math.sin(t * 0.05 + f.char);
  p[0] += 0.7 * b + 1.1 * Math.sin(t * 0.021); p[1] -= 0.9 * b + 1.1 * Math.sin(t * 0.021);
  p[2] += loose * (1.6 * b + 1.8 * Math.sin(t * 0.031 + 1)); p[3] += loose * 2.4 * Math.sin(t * 0.05 + f.char - 0.7);
  p[4] += loose * (1.4 * b + 1.8 * Math.sin(t * 0.027 + 4)); p[5] += loose * 2 * Math.sin(t * 0.05 + f.char - 1.1);
  if (spent) { const h = Math.sin(clock * 0.11); p[0] += spent * (9 + 3 * h); p[1] += spent * (5 - 3 * h); p[2] -= spent * 6; p[4] -= spent * (12 - 2 * h); p[5] -= spent * 14; } // badly hurt: bent over, breathing hard, guard sinking
  p[10] += loose * 2 * Math.sin(t * 0.031 + 2); p[12] += 2.4 * Math.sin(t * 0.021 + 0.6);
  return [p, habit ? 0.3 : 0.14];
}

// How each fighter carries themselves: [pace, how far they shift their weight, how loose their hands are]
const MANNER = [[0.9, 3.2, 0.8], [0.8, 2.6, 1.3], [0.62, 4.6, 0.8], [1.25, 4.2, 1], [0.9, 3, 0.9], [1.35, 5, 1.8], [1, 3.4, 1], [0.72, 4.4, 0.8], [0.8, 2.4, 0.9], [1.15, 4.4, 1.5], [0.76, 4, 0.9], [1.08, 3.8, 1], [0.58, 2.2, 1], [0.7, 3.4, 1.4]];

/*
 * Keeps the feet on the ground. A foot that carries weight stays exactly where it was put while the
 * hips move over it, and it only moves by being lifted and set down again. The knees bend to fit.
 */
const STEP_COS = [Math.cos(9 * Math.PI / 180), Math.cos(5 * Math.PI / 180)];
function footwork(v, f, move) {
  const d = v.body.d, T = d.thigh * STEP_COS[0], S = d.shin * STEP_COS[1], idle = IDLE[f.char], RAD = Math.PI / 180;
  const home = [6, 8].map(k => 0.86 * (T * Math.sin(idle[k] * RAD) + S * Math.sin(idle[k + 1] * RAD)));
  const reach = (T + S) * 0.972, tall = Math.min(...home.map(x => Math.sqrt(reach * reach - (Math.abs(x) + 5) ** 2)));
  const on = f.st === "idle" || f.st === "walk";
  v.plant += ((on ? 1 : 0) - v.plant) * (on ? 0.22 : 0.5);
  if (!on && v.plant < 0.02) { v.plant = 0; v.feet = home.map(x => ({ x, up: 0, step: null })); return 0; }

  const stride = (T + S) * 1.3, [pace, sway] = MANNER[f.char], t = v.clock * pace;
  if (f.st === "walk" && move) {
    v.gait = (v.gait + Math.abs(move) / stride) % 1;
    v.feet.forEach((o, i) => {
      const p = (v.gait + i * 0.5) % 1, dir = Math.sign(move), hold = 0.6, A = stride * hold / 2;
      const x = p < hold ? A - 2 * A * p / hold : -A + 2 * A * ease((p - hold) / (1 - hold));
      const want = home[i] + dir * x, near = Math.abs(want - o.x) < 6 + Math.abs(move) * 1.5;
      o.x = near ? want : o.x + (want - o.x) * 0.35;
      o.up += ((p < hold ? 0 : 11 * Math.sin(Math.PI * (p - hold) / (1 - hold))) - o.up) * 0.6;
      o.step = null;
    });
  } else {
    const busy = v.feet.some(o => o.step);
    v.feet.forEach((o, i) => {
      if (!o.step) { o.x -= move; o.up *= 0.6; if (!busy && Math.abs(o.x - home[i]) > 5 && !v.feet[1 - i].step) o.step = { from: o.x, t: 0 }; }
      if (o.step) { const q = Math.min(1, (o.step.t += 1 / 9)); o.x = lerp(o.step.from, home[i], ease(q)); o.up = 7 * Math.sin(Math.PI * q); if (q >= 1) { o.step = null; o.up = 0; } }
    });
  }
  const shift = sway * (0.75 * Math.sin(t * 0.023) + 0.25 * Math.sin(t * 0.041 + 2)), walk = f.st === "walk" ? 1 : 0;
  v.sink += ((walk ? 2 + 1.2 * Math.sin(v.gait * TAU * 2) : 1 + 0.35 * Math.sin(t * 0.05 + f.char)) + v.absorb + 3 * v.tired - v.sink) * (v.absorb > 1 ? 0.5 : 0.2);
  v.feet.forEach((o, i) => { // two-bone reach from the hip to the foot
    let x = o.x - shift, y = tall - v.sink - o.up, r = Math.hypot(x, y); const far = (T + S) * 0.995;
    if (r > far) { x *= far / r; y *= far / r; r = far; }
    const a = Math.atan2(x, y) + Math.acos(clamp((T * T + r * r - S * S) / (2 * T * r), -1, 1)), b = Math.atan2(x - T * Math.sin(a), y - T * Math.cos(a)), k = 6 + i * 2;
    v.legs[i * 2] = lerp(v.pose[k], a / RAD, v.plant); v.legs[i * 2 + 1] = lerp(v.pose[k + 1], b / RAD, v.plant);
  });
  return shift * v.plant;
}
const ease = t => t * t * (3 - 2 * t);

// ===== 6. Fighter views ====================================================
// Everything we remember about a fighter only to show them.

const bodies = {}; // 3D bodies are kept and reused: "char:side"
function bodyFor(char, side, alt) {
  const key = `${char}:${side}:${alt}`;
  return (bodies[key] ??= world3d.make(char, alt));
}
function hideBodies() { for (const k in bodies) bodies[k].root.visible = false; }

function makeView(char, side, alt) {
  const body = bodyFor(char, side, alt); body.heal(); body.warm();
  body.clean(); body.felt.blood.value.set((INSIDE[char] || FLESH)[0]);
  return { char, side, look: LOOKS[char], body, jolt: 0, pose: IDLE[char].slice(), clock: 0, lastX: null, streak: [],
           px: 0, py: 0, ox: 0, oy: 0, flash: 0, nometer: 0, cold: 0, burning: 0, burnt: -1, ice: 0, joints: null, stand: null, scene: null, away: false,
           from: IDLE[char].slice(), act: IDLE[char].slice(), seq: -1, spin: 0, hold: 1, hop: 0, shift: 0, foot: null, trail: [], hurt: {}, took: "head", airtime: 0,
           speed: new Array(14).fill(0), fall: "back", pain: 0, effort: 0, blink: 0, since: 0, was: "", seen: 0, absorb: 0, tired: 0, pivot: 0, faced: 0,
           plant: 0, gait: 0, sink: 1, legs: [0, 0, 0, 0], feet: [{ x: 0, up: 0, step: null }, { x: 0, up: 0, step: null }] };
}

const SPRING = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0]; // which angles do so: chest, head and arms

function updateView(v, f, frozen, scene = null) {
  v.clock++;
  if (v.body.pieces) { v.hidden = false; return; } // cut apart: nothing left to pose
  if (v.flash > 0) v.flash--;
  v.body.tremble(); if (f.hp >= CHARS[f.char].hp && v.body.wounds) v.body.clean(); // a new round
  if (v.nometer > 0) v.nometer--;
  if (v.cold > 0) v.cold--;
  if (v.burning > 0) v.burning--;
  v.ice = f.st === "frozen" ? 1 : v.ice * 0.8;
  const d = v.body.d, guard = IDLE[f.char], striking = f.st === "attack";
  v.since++; if (v.was !== f.st) {
    if (v.was === "jump" && f.st === "idle") v.absorb = 15; // knees take the landing
    if (f.st === "block") v.seen++;
    v.was = f.st; v.since = 0;
  }
  v.absorb *= 0.84; v.pain *= 0.95; v.effort = striking && f.t < 24 ? 1 : v.effort * 0.86;
  v.tired += ((f.hp > 0 ? unit((0.34 - f.hp / CHARS[f.char].hp) / 0.12) : 0) - v.tired) * 0.03;
  if (v.faced && v.faced !== f.face && (f.st === "idle" || f.st === "walk")) v.pivot = 1; // turns round on the spot
  v.faced = f.face; v.pivot = f.st === "idle" || f.st === "walk" ? Math.max(0, v.pivot - 1 / 11) : 0;
  if (!v.hurt.head) for (const k in HURT) v.hurt[k] = poseFrom(HURT[k], guard, d);
  v.airtime = f.y < 0 && (f.st === "hit" || f.st === "ko") ? v.airtime + (game && game.s.phase === "ko" && game.s.pt < Sim.KO_SLOW_TICKS ? 0.3 : 1) : 0;
  const tech = striking ? techniqueOf(f.char, f.move, guard, d, f.seq) : null, move1 = striking ? CHARS[f.char].moves[f.move] : null;
  if (striking) {
    if (v.seq !== f.seq) { v.seq = f.seq; v.from = v.pose.slice(); v.from[11] -= 360 * Math.round(v.from[11] / 360); if (Math.abs(v.from[10] - guard[10]) > 270) v.from[10] = nearest(v.from[10], guard[10]); v.trail.length = 0; }
    attackPose(tech, v.from, move1, f.t, v.act);
    for (let i = 0; i < 14; i++) v.pose[i] += (v.act[i] - v.pose[i]) * 0.9;
    v.hold += ((tech.hold) - v.hold) * 0.45;
    v.spin = v.act.spin; v.hop = v.act.hop; v.speed.fill(0);
  } else if (scene) { // an entrance says exactly where everything is
    for (let i = 0; i < 14; i++) v.pose[i] = scene.pose[i];
    v.spin = scene.spin; v.hold = scene.hold; v.hop = 0; v.speed.fill(0);
  } else {
    const [target, rate] = targetPose(f, v.clock, v), k = frozen ? rate * 0.5 : rate;
    if (target.spinTurn) target[11] = target.spinTurn;
    if (Math.abs(v.pose[10] - target[10]) > 270) v.pose[10] = nearest(v.pose[10], target[10]); // after a full twirl
    for (const i of target.exact ? [10, 11] : [11]) v.pose[i] -= 360 * Math.round((v.pose[i] - target[i]) / 360); // the short way round
    if (v.jolt && !frozen) { v.speed[0] -= 5 * v.jolt; v.speed[1] -= 13 * v.jolt; for (const i of [2, 3, 4, 5]) v.speed[i] += (i % 2 ? 16 : 9) * v.jolt; v.jolt = 0; } // the head snaps back and the arms fly up, a moment after the blow
    const loose = !frozen && !target.exact && (f.st === "idle" || f.st === "walk" || f.st === "hit" && !target.spinTurn && f.y === 0);
    for (let i = 0; i < 14; i++) {
      const gap = target[i] - v.pose[i];
      if (loose && SPRING[i]) v.pose[i] += v.speed[i] = v.speed[i] * 0.6 + gap * k * 0.5; // has weight: swings a little past where it is going, then settles
      else { v.pose[i] += gap * (i === 11 && (target.spinTurn || target.exact) ? 0.85 : k); v.speed[i] = 0; }
    }
    v.hold += ((target.hold ?? (/^(idle|walk|crouch|block|jump)$/.test(f.st) ? 1 : 0)) - v.hold) * 0.3;
    v.spin = (target.spin || 0) + 180 * smooth(v.pivot); if (target.hop) v.hop = target.hop; else v.hop *= 0.6;
  }
  const move = v.lastX === null || Math.abs(f.x - v.lastX) > 60 ? 0 : (f.x - v.lastX) * f.face;
  v.lastX = f.x;
  const shift = footwork(v, f, move), full = v.pose.slice();
  if (v.plant > 0) for (let i = 0; i < 4; i++) full[6 + i] = v.legs[i];
  const lively = f.st === "ko" || f.st === "frozen" ? 0 : f.st === "idle" ? 1 : 1.6;
  // A blow is driven off the planted foot: it stays put while the hips travel over it
  if (!tech || !tech.plant || Math.abs(v.spin % 360) > 25) { v.foot = null; v.shift *= striking ? 0.9 : 0.84; }
  v.body.lift = v.hop - f.y;
  v.body.unshielded = scene ? !!scene.away : f.st !== "win" && !!game && views[v.side] === v && game.s.shots.some(p => p.own === v.side && p.kind === "shield");
  v.body.setPose(full, v.clock, move * 0.9, shift + v.shift, lively * Math.sin(v.clock * MANNER[f.char][0] * 0.05 + f.char), v.hold);
  const P = v.body.pose3.p, turned = v.spin * Math.PI / 180, cosT = Math.cos(turned), sinT = Math.sin(turned), at = i => ({ x: P[i].x * cosT - P[i].z * sinT, y: -P[i].y - v.hop });
  if (tech && tech.plant && Math.abs(v.spin % 360) <= 25) {
    const x = P[tech.plant === "N" ? 13 : 16].x - v.shift;
    if (v.foot !== null) v.shift = clamp(v.shift - (x - v.foot) * 0.8, -14, 46);
    v.foot = x;
  }
  if (tech && !frozen) followLimb(v, f, tech, move1);
  v.joints = { haF: at(7), haB: at(10), head: at(4), chest: at(2), hip: at(0), ftF: at(13), ftB: at(16) };

  // The face: a blink every few seconds, eyes shut and mouth open in pain, a shout behind every blow
  if (v.blink > 0) v.blink--; else if (Math.random() < 0.006) v.blink = 9;
  const out = f.st === "ko" || f.st === "down", shut = Math.max(out ? 1 : 0, v.pain > 0.45 ? 1 : 0, v.blink ? Math.sin(Math.PI * v.blink / 10) : 0);
  v.body.mood(shut, Math.min(1, Math.max(v.pain, v.effort * (move1 && move1.heavy ? 1 : 0.55), v.tired * (0.35 + 0.2 * Math.sin(v.clock * 0.11)), f.st === "win" ? 0.4 : 0)), f.hp >= 0 ? unit(1 - f.hp / CHARS[f.char].hp) ** 1.3 : 0);

  const m = move1;
  v.hidden = scene ? scene.hidden : !!(m && m.blink && f.t >= 4 && f.t < m.startup - 3);
  if (!frozen && m && m.dash && f.t >= m.startup - 1 && f.t < m.startup + m.active) v.streak.push({ x: f.x, y: f.y, life: 16 });
  for (const s of v.streak) s.life--;
  v.streak = v.streak.filter(s => s.life > 0);
}

function placeFighter(f, v, alpha) {
  if (v.body.pieces) { v.body.root.visible = true; v.body.updateShadows(); v.body.effect(0, null, 0); return; }
  const x = lerp(v.px, f.x, alpha) + v.ox, y = lerp(v.py, f.y, alpha) + v.oy;
  v.sx = x; v.sy = y;
  const jitter = v.scene ? (calm ? 0 : v.scene.shake * Math.sin(v.clock * 2.6)) : v.ice > 0.9 && f.stun < 26 && !calm ? Math.sin(v.clock * 2.4) * 2 : v.body.shiver > 0.3 && game.s.freeze > 0 && !calm ? Math.sin(clock * 2.6) * 2.4 : 0; // about to break free
  const spin = f.st === "attack" && CHARS[f.char].moves[f.move].rise && f.t > 5 && f.t < 24 ? (f.t - 5) * 0.7 : v.spin * Math.PI / 180 + (f.st === "win" ? Math.min(0.75, v.since * 0.04) : 0);
  world3d.place(v.body, x + jitter, -y + v.hop, f.face, spin);
  v.body.root.visible = !v.hidden;
  const charge = f.st === "attack" && f.move === "special" && f.t < CHARS[f.char].moves.special.startup;
  if (v.scene) return v.body.effect(0, ...v.scene.tint);
  const color = v.ice > 0.05 ? "#8fdcff" : charge ? v.look.glow : null;
  v.body.effect(v.flash > 0 ? Math.min(0.015, v.flash * 0.004) : 0, color, v.ice > 0.05 ? v.ice * 0.75 : charge ? 0.1 + 0.05 * Math.sin(v.clock * 0.5) : 0);
}

// ===== 7. Attack effects ====================================================

/*
 * The streak a blow leaves in the air follows the fist, foot or blade itself. followLimb remembers where it has been,
 * as [tip x, tip y, inner x, inner y] beside the fighter, and drawTrail stretches a see-through ribbon over it.
 */
function followLimb(v, f, tech, m) {
  if (f.t < m.startup - 4 || f.t > m.startup + m.active + 2) return;
  const { p, m: bones } = v.body.pose3, a = v.spin * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  const flat = q => [q.x * cos - q.z * sin, -q.y - v.hop], [tip, inner] = { n: [7, 6], f: [10, 9], N: [13, 12], F: [16, 15], w: [7, 7], butt: [7, 7], head: [4, 3], elbow: [6, 5], knee: [12, 11], shoulder: [8, 2] }[tech.limb];
  let [tx, ty] = flat(p[tip]); const [ix, iy] = flat(p[inner]);
  const arm = v.body.d.weapon, end = tech.limb === "butt" ? v.body.tip(-(arm.butt || 40)) : (tech.limb === "n" && arm.carry || tech.limb === "f" && arm.pair) && f.move !== "special" ? v.body.tip(arm.long, tech.limb === "f") : null;
  if (end) [tx, ty] = flat(end); // a weapon carried through the blow strikes with its own end
  else if (tech.limb === "w") { const w = v.body.blade, L = v.body.d.weapon.long; tx += Math.sin(w) * L * cos; ty += Math.cos(w) * L; }
  else { const k = f.char === 1 ? 2 : tech.limb === "N" || tech.limb === "F" ? 1.36 : tech.limb === "knee" ? 1.15 : 1.5; tx = ix + (tx - ix) * k; ty = iy + (ty - iy) * k; } // out to the knuckles or toes, and for Morwen the shadow reaches further
  v.trail.push([tx, ty, ix, iy]); if (v.trail.length > 9) v.trail.shift();
}

function drawTrail(f, v, x, y) {
  if (f.st !== "attack" || v.hidden || v.trail.length < 2) return;
  const c = CHARS[f.char], m = c.moves[f.move], tech = techniqueOf(f.char, f.move, IDLE[f.char], v.body.d, f.seq);
  if (m.special && !m.x1 && tech.limb !== "w" || m.rise) return;
  const fade = clamp(1 - (f.t - m.startup - m.active - 1) / 8, 0, 1); if (fade <= 0) return;
  // Smooth the path: a fast blow only leaves a few points
  const pts = v.trail, line = [], n = 6;
  for (let i = 0; i < pts.length - 1; i++) for (let q = 0; q < n; q++) {
    const [a, b, d, e] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]], t = q / n;
    line.push([0, 1, 2, 3].map(k => 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t * t * t)));
  }
  line.push(pts[pts.length - 1]);
  const color = v.look.glow, last = line.length - 1, wide = tech.limb === "w" || tech.limb === "n" ? 0.62 : m.heavy ? 0.5 : 0.34;
  ctx.save(); ctx.translate(x, y); ctx.scale(f.face, 1); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
  const [hx, hy] = line[last], [ax, ay] = line[0], g = ctx.createLinearGradient(ax, ay, hx + 0.01, hy);
  g.addColorStop(0, rgba(color, 0)); g.addColorStop(0.55, rgba(color, 0.5)); g.addColorStop(1, rgba(color, 1)); ctx.fillStyle = g;
  for (const [w, a] of [[1, 0.2], [0.55, 0.24], [0.2, 0.34]]) { // brightest at the outer edge
    ctx.globalAlpha = a * fade * (m.heavy ? 1 : 0.8); ctx.beginPath();
    for (const [tx, ty] of line) ctx.lineTo(tx, ty);
    for (let i = last; i >= 0; i--) { const [tx, ty, ix, iy] = line[i], k = wide * w * (i / last) ** 0.7; ctx.lineTo(tx + (ix - tx) * k, ty + (iy - ty) * k); }
    ctx.fill();
  }
  ctx.strokeStyle = "#fff3df"; // the edge itself, tapering off behind
  for (let i = Math.floor(last * 0.35); i < last; i++) { const u = i / last; ctx.globalAlpha = u * u * 0.6 * fade; ctx.lineWidth = (m.heavy ? 3.2 : 2) * u; ctx.beginPath(); ctx.moveTo(line[i][0], line[i][1]); ctx.lineTo(line[i + 1][0], line[i + 1][1]); ctx.stroke(); }
  if (f.t >= m.startup - 1 && m.x1) glow(hx, hy, m.heavy ? 40 : 24, color, 0.4 * fade);
  if (m.heavy && m.x1) for (let k = 0; k < (lavish() ? 5 : 3); k++) { // heavy blows burn: flames lick back along the path
    const i = Math.max(1, Math.round(last * (1 - k * 0.17))), [px, py] = line[i], [qx, qy] = line[i - 1]; if (Math.hypot(px - qx, py - qy) < 0.4) continue;
    flame(ctx, px, py, (f.move === "long" || m.special ? 46 : 34) * (1 - k * 0.13), { char: f.char, seed: k * 5 + f.seq, time: clock * 1.6, lean: Math.atan2(qx - px, py - qy), alpha: 0.9 * fade });
  }
  ctx.restore();
}

// Light and particles that belong to each fighter.
function drawAura(f, v) {
  if (v.hidden || !v.joints) return;
  const x = v.sx, y = v.sy, hand = k => [x + v.joints[k].x * f.face, y + v.joints[k].y], m = f.st === "attack" ? CHARS[f.char].moves[f.move] : null;
  ctx.globalCompositeOperation = "lighter";
  for (const s of v.streak) { const t = s.life / 16; glow(s.x, s.y - 90, 85, v.look.glow, t * 0.32, 1); glow(s.x, s.y - 60, 120, v.look.glow, t * 0.25, 0.25); }
  const arm = v.body.d.weapon, blade = (l, other) => { const p = v.body.tip(l, other), a = v.spin * Math.PI / 180; return [x + (p.x * Math.cos(a) - p.z * Math.sin(a)) * f.face, y - p.y - v.hop]; };
  if (f.char === 9) for (const [l, size, seed] of [[92, 27, 4], [-54, 20, 9]]) { // her staff burns at both ends
    const [bx, by] = blade(l); glow(bx, by, (m ? 46 : 32) + 4 * Math.sin(v.clock * 0.3 + seed), v.look.glow, 0.55); flame(ctx, bx, by + 10, size * (m ? 1.25 : 1), { char: 9, seed, time: v.clock, alpha: 0.9, tall: 0.9 });
    if (v.clock % 4 === 0) addBit("ember", bx, by, rand(-0.4, 0.4), rand(-1.8, -0.6), 26, 3, v.look.glow);
  }
  if (f.char === 1) glow(...blade(74), 26 + 4 * Math.sin(v.clock * 0.2), v.look.glow, 0.4);
  if (f.char === 2) { const [bx, by] = blade(68); glow(bx, by, 46 + 5 * Math.sin(v.clock * 0.12), v.look.glow, 0.32); if (v.clock % 8 === 0) addBit("ember", bx + rand(-16, 16), by, rand(-0.3, 0.3), rand(-1.4, -0.4), 30, 2.4, v.look.glow); }
  if (f.char === 6) for (const other of [false, true]) { const q = blade(43, other); glow(...q, 17 + 3 * Math.sin(v.clock * 0.3), v.look.glow, 0.45); if ((v.clock + (other ? 5 : 0)) % 11 < 2) zigzag(...q, q[0] + rand(-24, 24), q[1] + rand(-24, 24), "#cfe0ff", 1.5); }
  if (f.char === 13 && m && m.x1 && f.t >= m.startup - 1 && f.t < m.startup + m.active + 7) { // his blows open a seal in the air, right where they land
    const k = clamp(1 - (f.t - m.startup - m.active) / 7, 0, 1), sx = x + f.face * m.x1 * 0.84, sy = y - (Math.max(20, m.y0) + Math.min(170, m.y1)) / 2, r = (m.heavy ? 62 : 40) * (0.7 + 0.3 * slide((f.t - m.startup + 2) / 5));
    ctx.save(); ctx.translate(sx, sy); ctx.scale(0.55, 1); sigil(0, 0, r, clock * 0.09, v.look.glow, k); ctx.restore(); ctx.globalCompositeOperation = "lighter";
    glow(sx, sy, r * 1.7, v.look.glow, 0.7 * k); glow(sx, sy, r * 0.6, "#ffffff", 0.8 * k);
    if (!paused && f.t <= m.startup + m.active) for (let i = 0; i < (m.heavy ? 3 : 1); i++) addBit("spark", sx, sy, f.face * rand(4, 15), rand(-7, 7), rand(10, 20), rand(1.5, 3.5), i ? "#ffffff" : v.look.glow);
  }
  if (f.char === 13) { // the star in the staff, and two sparks that circle him like moons
    const hot = m && (m.heavy || m.special), tip = blade(79); glow(...tip, (hot ? 66 : 40) + 5 * Math.sin(v.clock * 0.13), v.look.glow, hot ? 0.6 : 0.38);
    for (let i = 0; i < 2; i++) { const a = v.clock * (i ? -0.034 : 0.045) + i * 2, deep = Math.sin(a), px = x + Math.cos(a) * (i ? 46 : 58), py = y + v.joints.chest.y + (i ? 34 : -4) + deep * 13; glow(px, py, 11 + 3 * deep, v.look.glow, 0.6 + 0.3 * deep); glow(px, py, 4.5, "#ffffff", 0.9); }
    if (v.clock % 7 === 0) addBit("ember", tip[0] + rand(-8, 8), tip[1] + rand(-8, 8), rand(-0.5, 0.5), rand(-0.8, 0.1), 32, 1.8, v.look.glow);
  }
  if (f.char === 12) { // light through the broken sword, and darkness coming off the shoulders
    const hot = m && m.heavy, beat = 0.5 + 0.5 * Math.sin(v.clock * 0.07); glow(...blade(56), (hot ? 58 : 34) + 6 * beat, v.look.glow, hot ? 0.55 : 0.3); glow(x + (v.joints.chest.x + 6) * f.face, y + v.joints.chest.y, 18 + 4 * beat, v.look.glow, 0.22);
    if (v.clock % 5 === 0) addBit("dust", x + rand(-24, 24) - 8 * f.face, y - rand(60, 165), rand(-0.5, 0.5) - 0.5 * f.face, rand(-1.1, -0.3), rand(34, 60), rand(10, 20), "#07070b");
    if (v.clock % 9 === 0) { const a = rand(0, TAU), r = rand(60, 110), cx = x + v.joints.chest.x * f.face, cy = y + v.joints.chest.y; addBit("ember", cx + Math.cos(a) * r, cy + Math.sin(a) * r, -Math.cos(a) * r / 26, -Math.sin(a) * r / 26, 26, 1.8, v.look.glow); } // small lights falling into the hole in his chest
  }
  if (f.char === 10 || f.char === 11) { // the storm in the axe, and the one shut in the hammer
    const [bx, by] = blade(f.char === 10 ? 62 : 58), hot = m && m.heavy; glow(bx, by, (hot ? 52 : 32) + 4 * Math.sin(v.clock * 0.24), v.look.glow, hot ? 0.6 : 0.4);
    if (v.clock % (hot ? 5 : 26) < 2) zigzag(bx, by, bx + rand(-34, 34), by + rand(-34, 34), v.look.glow, 1.6);
    if (f.char === 10 && m && m.special && f.t < m.startup) for (let i = 0; i < 2; i++) zigzag(bx + rand(-120, 120), -660, bx, by, v.look.glow, 1.2 + 2 * f.t / m.startup, 0.08); // the sky answers
  }
  const burning = { 1: 14 }[f.char];
  if (burning) for (const k of ["haF", "haB"]) {
    glow(...hand(k), (burning + Math.sin(v.clock * 0.3) * 3) * (m ? 1.5 : 1), v.look.glow, 0.6);
    if (v.clock % 5 === 0) addBit("ember", ...hand(k), rand(-0.4, 0.4), rand(-1.8, -0.6), 26, 2, v.look.glow);
  }
  if (f.char === 2 && v.clock % 6 === 0) addBit("ember", x + rand(-35, 35), y - rand(60, 180), rand(-0.4, 0.4), rand(-1.6, -0.5), 34, 2, v.look.glow);
  if (f.char === 4 && v.clock % 12 === 0) addBit("ember", x + rand(-30, 30), y - rand(40, 180), rand(-0.6, 0.6), rand(0.2, 0.8), 40, 1.6, "#dff4ff");
  if (burning) for (const k of ["haB"]) flame(ctx, hand(k)[0], hand(k)[1] + 9, 15, { char: f.char, seed: k === "haF" ? 3 : 8, time: v.clock, alpha: 0.85, tall: 0.8 });
  if (f.char === 2) for (let i = 0; i < 2; i++) flame(ctx, x + (v.joints.chest.x + (i ? 24 : -26)) * f.face, y + v.joints.chest.y - 16, 22, { seed: i * 5 + 2, time: v.clock, alpha: 0.7, tall: 0.7 });
  if (m && m.burn && f.t < m.startup + 5) { // fire gathers in the hands before it is thrown
    const u = clamp(f.t / m.startup, 0, 1), tone = fireColor(f.char);
    for (const k of ["haF", "haB"]) { glow(...hand(k), 20 + 42 * u, tone, 0.75 * u); flame(ctx, hand(k)[0], hand(k)[1] + 12 * u, 12 + 26 * u, { char: f.char, seed: k === "haF" ? 1 : 6, time: v.clock * 1.4 }); }
  }
  if (v.burning > 0 && f.st !== "frozen") { // still alight from the last fire that hit
    const k = Math.min(1, v.burning / 30);
    for (const [j, size, up] of [["chest", 34, 20], ["hip", 30, 16], ["head", 22, 8], ["haF", 17, 6], ["ftB", 18, 4]]) flame(ctx, x + v.joints[j].x * f.face, y + v.joints[j].y + up, size, { char: v.burnt, seed: size, time: v.clock * 1.2, alpha: 0.72 * k, tall: 0.75 });
    if (v.clock % 3 === 0) addBit("ember", x + rand(-26, 26), y - rand(20, 170), rand(-0.6, 0.6), rand(-3, -1), 30, 2.6, fireColor(v.burnt));
  }
  if (m && m.special && f.t < m.startup) for (const k of ["haF", "haB"]) glow(...hand(k), 40 + 10 * Math.sin(v.clock * 0.7), v.look.glow, 0.7);
  if (m && m.rise && f.t >= m.startup - 2) { // the column of fire
    const t = f.t - m.startup, k = clamp(1 - (t - m.active) / 12, 0, 1);
    for (let i = 0; i < 9; i++) { const u = i / 8, a = v.clock * 0.55 + i * 1.3, r = 26 + u * 46; glow(x + Math.cos(a) * r, y + 10 - u * 215, 52 - u * 12, Math.sin(a) > 0 ? "#ff8a2a" : "#ff4a12", 0.5 * k); }
    for (let i = 0; i < 8; i++) { const a = v.clock * 0.4 + i * TAU / 8; flame(ctx, x + Math.cos(a) * 52, y + 12 - (i % 3) * 48, 50, { seed: i * 3, time: v.clock * 1.5, alpha: k, tall: 1.15, lean: Math.cos(a) * 0.25 }); }
    if (k > 0.2) for (let i = 0; i < 3; i++) addBit("ember", x + rand(-70, 70), y - rand(0, 200), rand(-3, 3), rand(-6, -2), rand(14, 32), rand(3, 9), i ? "#ff7a22" : "#ffd070");
  }
  ctx.globalCompositeOperation = "source-over";
  if (f.st === "dizzy") for (let i = 0; i < 3; i++) { const a = v.clock * 0.12 + i * TAU / 3; glow(x + v.joints.head.x * f.face + Math.cos(a) * 30, y + v.joints.head.y - 26 + Math.sin(a) * 8, 10, "#ffd98a", 0.9); }
  if (f.st === "frozen" && v.clock % 4 === 0) frost(x, 1);
}

function zigzag(x0, y0, x1, y1, color, width, wild = 0.16) {
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26)), size = Math.hypot(x1 - x0, y1 - y0) * wild, pts = [[x0, y0]];
  for (let i = 1; i < n; i++) pts.push([lerp(x0, x1, i / n) + rand(-size, size) * 0.5, lerp(y0, y1, i / n) + rand(-size, size) * 0.2]);
  pts.push([x1, y1]);
  ctx.lineJoin = ctx.lineCap = "round";
  for (const [w, c, a] of [[width * 5, color, 0.22], [width * 2, color, 0.6], [width * 0.8, "#ffffff", 1]]) { ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke(); }
  ctx.globalAlpha = 1;
}

// A seal of light: two rings, turning triangles and small strokes between them. The signs mean nothing, on purpose
function sigil(x, y, r, turn, color, k, flat = 1) {
  if (r < 2 || k <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(x, y); ctx.scale(1, flat); ctx.strokeStyle = color; ctx.lineJoin = "round";
  for (const [w, a] of [[7, 0.18], [2.6, 0.95]]) {
    ctx.lineWidth = w; ctx.globalAlpha = a * k; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.moveTo(r * 0.76, 0); ctx.arc(0, 0, r * 0.76, 0, TAU);
    for (const s of [1, -1]) for (let i = 0; i <= 3; i++) { const q = turn * s + i * TAU / 3 + (s > 0 ? 0 : Math.PI / 3); ctx[i ? "lineTo" : "moveTo"](Math.cos(q) * r * 0.74, Math.sin(q) * r * 0.74); }
    for (let i = 0; i < 12; i++) { const q = i * TAU / 12 - turn * 0.6, u = 0.81 + (i % 3) * 0.02; ctx.moveTo(Math.cos(q) * r * u, Math.sin(q) * r * u); ctx.lineTo(Math.cos(q + (i % 2) * 0.1) * r * 0.95, Math.sin(q + (i % 2) * 0.1) * r * 0.95); }
    ctx.stroke();
  }
  ctx.restore();
}
// A column of light from the sky to the floor, with rings climbing it
function pillar(x, half, color, k, t) {
  if (k <= 0 || half < 1) return;
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (const [w, c, a] of [[half * 1.7, color, 0.22], [half, color, 0.5], [half * 0.45, "#ffffff", 0.7]]) { const g = ctx.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, "#00000000"); g.addColorStop(0.3, c); g.addColorStop(0.7, c); g.addColorStop(1, "#00000000"); ctx.globalAlpha = a * k; ctx.fillStyle = g; ctx.fillRect(x - w, -900, w * 2, 904); }
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.4;
  for (let i = 0; i < 6; i++) { const u = (t * 0.022 + i / 6) % 1; ctx.globalAlpha = k * Math.sin(u * Math.PI) * 0.7; ctx.beginPath(); ctx.ellipse(x, -u * 620, half * 1.15, half * 0.26, 0, 0, TAU); ctx.stroke(); }
  ctx.restore(); glow(x, 0, half * 4, color, 0.6 * k, 0.24);
}

// A round hole with a burning white edge, brighter on the side that turns towards you
function hole(x, y, r, turn, color, flat = 1) {
  if (r < 1) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(1, flat); ctx.rotate(turn);
  ctx.fillStyle = "#020204"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = color;
  for (const [w, a, long] of [[r * 0.3 + 3, 0.16, TAU], [r * 0.09 + 2, 0.5, TAU], [r * 0.1 + 2, 0.9, 2.4], [r * 0.05 + 1, 1, 1.4]]) { ctx.globalAlpha = a; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(0, 0, r, 0, long); ctx.stroke(); }
  ctx.restore();
}

// Captain Winter's shield seen flat, for when it flies: drawn once
let shieldArt = null;
function shieldPicture() {
  if (shieldArt) return shieldArt;
  const c = (shieldArt = document.createElement("canvas")); c.width = c.height = 192; const g = c.getContext("2d"); g.translate(96, 96); g.scale(2.35, 2.35);
  const six = (w, h, t) => { g.beginPath(); for (const [x, y] of [[0, h], [w * 0.5, h * 0.97], [w, t], [w * 0.86, -h * 0.3], [w * 0.4, -h * 0.78], [0, -h], [-w * 0.4, -h * 0.78], [-w * 0.86, -h * 0.3], [-w, t], [-w * 0.5, h * 0.97]]) g.lineTo(x, -y); g.closePath(); };
  const metal = (a, b, d) => { const k = g.createLinearGradient(-24, -30, 24, 34); k.addColorStop(0, a); k.addColorStop(0.45, b); k.addColorStop(1, d); return k; };
  g.fillStyle = metal("#eef4fb", "#9fb0c4", "#3c4a5e"); six(26, 37, 20); g.fill(); g.fillStyle = metal("#4b86dc", "#234f9f", "#0f2450"); six(21.6, 32, 17.5); g.fill();
  g.fillStyle = metal("#f4f8fd", "#b4c3d4", "#5f7088"); g.beginPath(); for (const [x, y] of [[-8, -12], [8, -12], [6.6, 8], [9, 11], [9, 20], [5, 20], [5, 16], [2, 16], [2, 20], [-2, 20], [-2, 16], [-5, 16], [-5, 20], [-9, 20], [-9, 11], [-6.6, 8]]) g.lineTo(x, -y); g.fill();
  g.beginPath(); for (const [x, y] of [[0, -27], [8, -17], [0, -21], [-8, -17]]) g.lineTo(x, -y); g.fill(); g.fillStyle = "#cfe8ff"; g.fillRect(-3, 2, 6, 9);
  return c;
}

function drawShots(s, clock) {
  for (const p of s.shots) {
    const look = views[p.own].look;
    if (p.kind === "flame") {
      const R = CHARS[p.char].fire.size * 1.3, tone = fireColor(p.char), back = -p.dir * Math.PI / 2, grow = Math.min(1, p.t / 7), beat = 1 + 0.08 * Math.sin(clock * 0.9);
      ctx.globalCompositeOperation = "lighter";
      if (p.char === 10) { // Thor throws lightning, not fire: a knot of it, tearing at the air and the floor
        glow(p.x, 0, R * 5, tone, 0.45, 0.16); glow(p.x, p.y, R * 3.4, tone, 0.7);
        for (let i = 0; i < 5; i++) { const a = clock * 0.9 + i * TAU / 5, r = R * rand(1.1, 1.9); zigzag(p.x, p.y, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, tone, 2.2, 0.3); }
        for (let i = 0; i < 2; i++) zigzag(p.x - p.dir * rand(90, 170) * grow, p.y + rand(-R, R), p.x, p.y, tone, 2.6, 0.22);
        if (clock % 4 < 2) zigzag(p.x, p.y, p.x + rand(-50, 50), 0, tone, 1.6);
        glow(p.x, p.y, R * 1.3 * beat, "#ffffff", 0.95); ctx.globalCompositeOperation = "source-over";
        if (!paused) addBit("spark", p.x, p.y + rand(-R, R), -p.dir * rand(2, 8), rand(-3, 3), rand(10, 20), 2, tone);
        continue;
      }
      glow(p.x, 0, R * 5, tone, 0.45, 0.16); glow(p.x, p.y, R * 3.6, tone, 0.6);
      for (const [seed, size, long, a] of [[2, 2.1, 1.5, 0.75], [9, 1.7, 1.15, 1], [15, 1.25, 0.8, 1]]) flame(ctx, p.x + p.dir * R * 0.75, p.y + Math.sin(clock * 0.5 + seed) * 3, R * size * beat, { char: p.char, seed, time: clock * 1.8, lean: back, tall: long * grow, alpha: a });
      burst(ctx, p.x, p.y, R * 1.7, 0.3 + (clock % 14) / 60, { char: p.char, turn: clock * 0.25 * p.dir });
      glow(p.x + p.dir * R * 0.2, p.y, R * 1.25 * beat, "#fff4dc", 0.95);
      ctx.globalCompositeOperation = "source-over";
      if (!paused) { addBit("ember", p.x - p.dir * rand(10, 50), p.y + rand(-R, R) * 0.7, -p.dir * rand(0, 3), rand(-1.6, 0.4), rand(16, 34), rand(2, 4.5), tone); if (clock % 5 === 0) scorch(p.x, rand(12, 20), p.char, 38); }
      continue;
    }
    if (p.kind === "orb") {
      ctx.globalCompositeOperation = "lighter";
      glow(p.x, p.y, 92, look.glow, 0.8);
      for (let i = 1; i < 7; i++) glow(p.x - p.dir * i * 17, p.y + Math.sin(clock * 0.4 + i) * 7, 40 - i * 4, look.glow, 0.5 - i * 0.06);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#050806"; ctx.strokeStyle = look.glow; ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = 25 + Math.sin(a * 5 + clock * 0.5) * 3.5; ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if (clock % 2 === 0) addBit("ember", p.x, p.y + rand(-16, 16), -p.dir * rand(1, 4), rand(-1, 1), 22, 3, look.glow);
    } else if (p.kind === "rift") { // a hole in the air, everything near it bending in
      const D = Sim.RIFT_DELAY, open = slide(p.t / 12), shut = clamp((p.t - D + 7) / 7, 0, 1), after = clamp((p.t - D) / 14, 0, 1), r = 62 * open * (1 - shut * 0.92) + 4;
      if (after <= 0) {
        ctx.globalCompositeOperation = "lighter"; glow(p.x, 0, 250 * open, look.glow, 0.26, 0.16); glow(p.x, p.y, r * 2.7, look.glow, 0.5);
        ctx.strokeStyle = look.glow; ctx.lineCap = "round";
        for (let i = 0; i < 16; i++) { const k = 1 - (p.t * 0.03 + i * 0.377) % 1, a = i * 2.4 + (1 - k) * 2.6, q = r + 190 * k * open; ctx.globalAlpha = Math.sin(k * Math.PI) * 0.6; ctx.lineWidth = 1 + 2.4 * (1 - k); ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q * 0.72); ctx.lineTo(p.x + Math.cos(a - 0.2) * (q + 26 * k + 8), p.y + Math.sin(a - 0.2) * (q + 26 * k + 8) * 0.72); ctx.stroke(); }
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; hole(p.x, p.y, r, clock * 0.11 * p.dir, look.glow);
        if (!paused && clock % 2 === 0) { const a = rand(0, TAU), q = rand(130, 260); addBit("ember", p.x + Math.cos(a) * q, Math.min(-2, p.y + Math.sin(a) * q * 0.6), -Math.cos(a) * q / 20, -Math.sin(a) * q * 0.6 / 20, 19, 2.6, look.glow); }
      } else { ctx.globalCompositeOperation = "lighter"; glow(p.x, p.y, 260 * (0.6 + after), look.glow, 1 - after); glow(p.x, p.y, 120, "#ffffff", 1 - after); ctx.globalCompositeOperation = "source-over"; }
    } else if (p.kind === "beam") { // a seal on the floor, and then the light of another sky
      const D = Sim.BEAM_DELAY, open = slide(p.t / 14), lock = clamp((p.t - Sim.BEAM_LOCK) / 6, 0, 1), k = clamp(1 - (p.t - D) / 24, 0, 1);
      sigil(p.x, 0, (118 - 34 * lock) * open, clock * (0.02 + 0.05 * lock), look.glow, (p.t < D ? 0.55 + 0.45 * lock : k), 0.24);
      if (p.t < D) { ctx.globalCompositeOperation = "lighter"; glow(p.x, 0, 130, look.glow, 0.25 + 0.4 * lock, 0.25); ctx.globalAlpha = 0.12 + 0.3 * lock; ctx.fillStyle = look.glow; ctx.fillRect(p.x - 1.5 - lock, -700, 3 + 2 * lock, 700); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
      else { pillar(p.x, 84 * Math.min(1, (p.t - D + 2) / 4) * (0.35 + 0.65 * k), look.glow, k, clock); if (!paused && k > 0.3) for (let i = 0; i < 2; i++) addBit("ember", p.x + rand(-46, 46), -rand(0, 120), rand(-0.3, 0.3), rand(-13, -6), 28, rand(1.6, 4), i ? "#ffffff" : look.glow); }
    } else if (p.kind === "frost") {
      ctx.globalCompositeOperation = "lighter";
      glow(p.x, p.y, 105, "#7fcfff", 0.6);
      for (let i = 0; i < 9; i++) { const a = i * 2.4 + clock * 0.09, r = 14 + (i % 3) * 13; glow(p.x + Math.cos(a) * r, p.y + Math.sin(a * 1.3) * r, 40, i % 2 ? "#dff6ff" : "#8fd8ff", 0.42); }
      ctx.strokeStyle = "#f2fbff"; ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + clock * 0.05; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26); for (const s of [-0.4, 0.4]) { ctx.moveTo(p.x + Math.cos(a) * 15, p.y + Math.sin(a) * 15); ctx.lineTo(p.x + Math.cos(a + s) * 24, p.y + Math.sin(a + s) * 24); } ctx.stroke(); }
      if (clock % 2 === 0) addBit("ember", p.x - p.dir * 20, p.y + rand(-30, 30), rand(-1, 1), rand(0, 1.5), 40, 2.5, "#dff4ff");
      ctx.globalCompositeOperation = "source-over";
    } else if (p.kind === "bomb") {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(clock * 0.2 * p.dir);
      const g = ctx.createRadialGradient(-5, -6, 1, 0, 0, 15); g.addColorStop(0, "#6b5a50"); g.addColorStop(1, "#120d0d");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill(); ctx.fillStyle = "#9a7236"; ctx.fillRect(-4, -19, 8, 6);
      ctx.fillStyle = "#c9a02f"; ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(0, -8); ctx.lineTo(6, -2); ctx.lineTo(0, 7); ctx.fill();
      ctx.restore();
      ctx.globalCompositeOperation = "lighter"; const a = clock * 0.2 * p.dir - Math.PI / 2; glow(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22, 26 + rand(0, 8), "#ffc060", 1); ctx.globalCompositeOperation = "source-over";
      addBit("spark", p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22, rand(-3, 3), rand(-3, 2), 12, 2, "#ffc060");
    } else if (p.kind === "shield") {
      const turn = clock * 0.62 * p.dir, speed = Math.min(1, Math.abs(p.vx) / 16);
      ctx.globalCompositeOperation = "lighter"; glow(p.x, 0, 90, look.glow, 0.3, 0.16); glow(p.x, p.y, 84, look.glow, 0.5);
      for (let i = 1; i < 5; i++) glow(p.x - Math.sign(p.vx) * i * 20 * speed, p.y, 46 - i * 6, look.glow, 0.36 - i * 0.06);
      ctx.strokeStyle = look.glow; ctx.lineCap = "round"; for (const [r, a, w] of [[46, 0.55, 5], [38, 0.35, 3]]) for (let i = 0; i < 2; i++) { ctx.globalAlpha = a; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(p.x, p.y, r, turn + i * Math.PI - 1.2 * p.dir, turn + i * Math.PI, p.dir < 0); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(turn); ctx.scale(0.86, 1.02); ctx.drawImage(shieldPicture(), -43, -43, 86, 86); ctx.restore();
      if (clock % 3 === 0) addBit("spark", p.x, p.y + rand(-20, 20), -Math.sign(p.vx) * rand(1, 5), rand(-2, 2), 14, 2, look.glow);
    } else if (p.kind === "blast") {
      const t = p.t / 16; ctx.globalCompositeOperation = "lighter";
      burst(ctx, p.x, -70, 210, t * 0.8); glow(p.x, -60, 170 * (0.6 + t * 0.6), "#ff7a22", (1 - t) * 0.7); glow(p.x, -60, 100 * (0.7 + t * 0.5), "#ffe0a0", 1 - t); ctx.globalCompositeOperation = "source-over";
    } else if ((p.kind === "bolt" || p.kind === "storm") && p.t < 0) { // still on its way down
    } else if (p.kind === "bolt" || p.kind === "storm") {
      ctx.globalCompositeOperation = "lighter";
      if (p.t < Sim.BOLT_DELAY) { const u = p.t / Sim.BOLT_DELAY; glow(p.x, 0, 90, "#a9c8ff", 0.3 + u * 0.6, 0.2); ctx.strokeStyle = "#cfe0ff"; ctx.globalAlpha = u; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p.x, 0, 70 - 34 * u, (70 - 34 * u) * 0.2, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; if (clock % 3 === 0) zigzag(p.x + rand(-40, 40), 0, p.x + rand(-40, 40), -rand(20, 70), "#a9c8ff", 1.4); }
      else { const k = 1 - (p.t - Sim.BOLT_DELAY) / 12; glow(p.x, -40, 230, "#a9c8ff", k); for (let i = 0; i < 3; i++) zigzag(p.x + rand(-90, 90), -640, p.x + rand(-10, 10), 0, "#a9c8ff", 2.6 * k + 1, 0.07); }
      ctx.globalCompositeOperation = "source-over";
    } else if (p.kind === "cloud") {
      const k = Math.min(1, p.t / 12, (p.life - p.t) / 24) * (p.spent ? 0.35 : 1);
      for (let i = 0; i < 12; i++) { const a = i * 2.1 + clock * 0.02 * (i % 2 ? 1 : -1); glow(p.x + Math.cos(a) * 44, -52 + Math.sin(a * 1.4) * 38, 52, i % 3 ? "#5a6b1c" : "#1c2410", 0.4 * k); }
      ctx.globalCompositeOperation = "lighter"; glow(p.x, -50, 105, "#9fb23f", 0.32 * k, 0.8); ctx.globalCompositeOperation = "source-over";
      if (clock % 5 === 0) addBit("ember", p.x + rand(-55, 55), -rand(5, 90), rand(-0.4, 0.4), rand(-1, -0.2), 34, 2.4, "#c4e05a");
    } else {
      const k = clamp(1 - p.t / p.life, 0, 1), tall = 84 * (0.55 + 0.45 * k);
      ctx.globalCompositeOperation = "lighter";
      glow(p.x, -20, 110, look.glow, 0.8 * k + 0.2, 0.7);
      ctx.globalCompositeOperation = "source-over";
      for (let i = 0; i < 5; i++) { // slabs of floor thrown up by the wave
        const bx = p.x + (i - 2) * 20, h = tall * (1 - Math.abs(i - 2.4) * 0.22) + Math.sin(clock * 0.9 + i * 2) * 6;
        ctx.fillStyle = i % 2 ? "#2a1c18" : "#3a2620"; ctx.strokeStyle = look.glow; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bx - 13, 4); ctx.lineTo(bx + p.dir * 9 - 5, -h); ctx.lineTo(bx + p.dir * 9 + 6, -h * 0.8); ctx.lineTo(bx + 14, 4); ctx.closePath(); ctx.stroke(); ctx.fill();
      }
      ctx.globalCompositeOperation = "lighter"; for (let i = 0; i < 4; i++) flame(ctx, p.x + (i - 1.5) * 24, 6, 36, { char: p.char, seed: i * 4 + 1, time: clock * 1.4, alpha: 0.4 + 0.6 * k, tall: 0.6 + 0.6 * k, lean: -p.dir * 0.2 }); ctx.globalCompositeOperation = "source-over"; if (clock % 6 === 0) scorch(p.x - p.dir * 40, 24, p.char, 60);
      if (clock % 2 === 0) { addBit("ember", p.x + rand(-30, 30), -rand(10, 60), rand(-1, 1), rand(-5, -1), 26, 3.5, look.glow); dust(p.x, 1, 2); }
    }
  }
}

// ===== 8. Camera and scene ==================================================

const cam = { x: 800, y: 0, z: 1.1, turn: 0, tilt: 0, kick: 0 };
let views = [], punch = 0, dim = 0, bars = 0, koFlash = 0, clock = 0, showBoxes = false;

// The flat effects are laid over the 3D picture. When the camera swings round (cam.turn, cam.tilt) they are squeezed the same way.
function world() { ctx.translate(W / 2, GROUND - 250); ctx.scale(cam.z * Math.cos(cam.turn), cam.z * Math.cos(cam.tilt)); ctx.translate(-cam.x, 250 / cam.z - cam.y); }

const casting = s => {
  for (let i = 0; i < 2; i++) {
    const f = s.f[i];
    if (f.st === "attack" && f.move === "special" && f.t < 3 && s.freeze > 0) return i;
  }
  return -1;
};
const inVersus = s => s.phase === "intro" && s.round === 1 && s.pt < Sim.VERSUS_TICKS;

// Keeps the camera inside the arena. A picture wider than the arena stays in the middle of it.
const inYard = (x, half, more = 40) => (half - more > Sim.WORLD_W / 2 ? Sim.WORLD_W / 2 : clamp(x, half - more, Sim.WORLD_W - half + more));

function updateCamera(s) {
  if (inVersus(s)) { cam.x = 800; cam.y = 0; cam.z = 1.25; return; }
  const enters = Sim.entranceOf(s);
  if (enters >= 0) {
    const f = s.f[enters], e = arriving(s), t = entranceTime(s), close = staring(s); let [x, y, z] = entranceCamera(f.char, t); z *= 1.14;
    bars += (1 - bars) * 0.16;
    if (close >= 0 && game.eyes) { // a hard cut to the face, then slowly closer
      cam.z = 5.6 + 0.9 * close; cam.x = game.eyes[0] - f.face * 12; cam.y = game.eyes[1] + (GROUND - H / 2 + 40) / cam.z; dim = 0.9; return;
    }
    punch = calm || t > e.blow + 30 ? 0 : t >= e.blow ? 1 - (t - e.blow) / 30 : 0; z *= 1 + 0.16 * punch;
    cam.x = inYard(f.x + f.face * x, W / 2 / z); cam.y = y; cam.z = z; dim = t < e.blow ? 0.74 : dim + (0.22 - dim) * 0.25; return;
  }
  if (s.phase === "finisher") {
    const f = s.f[s.winner]; let [x, y, z] = scriptCamera(FINISHERS[f.char].camera, finishTime(s)); const apart = views[1 - s.winner].body.pieces; if (apart) { const k = smooth(unit((finishTime(s) - CUTS[f.char].at - 3) / 14)), mid = apart.reduce((sum, q) => sum + q.c.x + q.x, 0) / apart.length; x = lerp(x, (mid - f.x) * f.face * 0.75 + x * 0.25, k); z *= 1 + 0.26 * k; y = lerp(y, y * 0.6, k); } // closer to the pieces
    punch = calm ? 0 : bracing(s) || punch * 0.8; z *= 1 + 0.22 * punch; cam.x = inYard(f.x + f.face * x, W / 2 / z); cam.y = y; cam.z = z; dim += ((finishTime(s) > FINISHERS[f.char].blow ? 0.2 : 0.5) - dim) * 0.2; bars += (1 - bars) * 0.3; return;
  }
  const [a, b] = s.f, who = casting(s), wait = s.phase === "finish", koing = s.phase === "ko" && s.pt < Sim.KO_SLOW_TICKS && s.winner >= 0, winner = s.phase === "ko" && (s.pt > Sim.KO_SLOW_TICKS + 15 || s.finished) && s.winner >= 0;
  let x = (a.x + b.x) / 2, z = clamp(1230 / (Math.abs(a.x - b.x) + 385), 1.03, 1.8), y = Math.min(0, Math.min(a.y, b.y) * 0.3 + 30), speed = 0.09;
  z = Math.max(1.03, Math.min(z, 485 / (200 - Math.min(a.y, b.y) * 0.7))); // pull back so a jump stays below the health bars
  if (who >= 0) { x = s.f[who].x + s.f[who].face * 40; z = calm ? z : 2.05; y = -18; speed = 0.22; }
  else if (koing) { x = lerp(x, s.f[1 - s.winner].x, 0.5); z = calm ? z : 1.9; y = -14; speed = 0.07; }
  else if (wait) { z = calm ? z : Math.min(z, 1.6); speed = 0.05; }
  else if (winner) { x = (views[s.winner].stand || s.f[s.winner]).x; z = calm ? z : 1.95; y = -16; speed = 0.06; }
  cam.x += (x - cam.x) * speed; cam.y += (y - cam.y) * speed; cam.z += (z - cam.z) * speed;
  const half = W / 2 / cam.z;
  cam.x = inYard(cam.x, half);
  dim += ((who >= 0 ? 0.72 : koing ? 0.45 : wait ? 0.5 : s.finished ? 0.25 : 0) - dim) * 0.18;
  bars += ((who >= 0 || koing ? 1 : 0) - bars) * 0.16;
}

/*
 * The camera swings round the fighters. In the fight only a little, leaning to the side they have gone to, with a knock from every
 * blow. For entrances, specials and the end of a round it goes further. The arena's layers stand at different depths, so they slide
 * past each other as it moves.
 */
function swing(s) {
  cam.kick *= 0.84; if (calm) { cam.turn = cam.tilt = 0; return; }
  const enters = Sim.entranceOf(s), who = casting(s), koing = s.phase === "ko" && s.pt < Sim.KO_SLOW_TICKS && s.winner >= 0, winner = s.phase === "ko" && !koing && s.winner >= 0;
  let turn = clamp((cam.x - 800) / 800, -1, 1) * 0.085 + Math.sin(clock * 0.0085) * 0.035, tilt = 0.012, speed = 0.035;
  if (inVersus(s)) { turn = tilt = 0; speed = 1; }
  else if (enters >= 0) {
    const f = s.f[enters], t = entranceTime(s), blow = arriving(s).blow; if (staring(s) >= 0) { cam.turn = cam.tilt = 0; return; } // face to face
    turn = f.face * (t < blow ? lerp(-0.2, 0.06, smooth(unit(t / blow))) : lerp(0.17, 0.05, slide(unit((t - blow) / 90)))); tilt = -0.02; speed = 1;
  } else if (s.phase === "finisher") {
    const f = s.f[s.winner], t = finishTime(s), blow = FINISHERS[f.char].blow; turn = f.face * (t < blow ? lerp(-0.13, 0.1, smooth(unit(t / blow))) : lerp(0.15, -0.05, smooth(unit((t - blow) / 110)))); tilt = 0.015; speed = s.pt < 18 ? 1 : 0.2;
  } else if (who >= 0) { turn = s.f[who].face * -0.17; tilt = -0.02; speed = 0.16; }
  else if (koing) { turn = s.f[s.winner].face * 0.17; tilt = 0.02; speed = 0.05; }
  else if (winner) { turn = Math.sin(s.pt * 0.012) * 0.17; tilt = 0; speed = 0.04; }
  cam.around = speed === 1 ? turn : lerp(cam.around ?? 0, turn, speed); cam.tilt = lerp(cam.tilt, tilt, speed); cam.turn = clamp(cam.around + cam.kick, -0.22, 0.22);
}

function drawFight(s, alpha) {
  const versus = inVersus(s);
  hideBodies();
  if (versus) { drawVersus(s); return; }
  const sx = shake > 0.4 && !calm ? rand(-shake, shake) : 0, sy = shake > 0.4 && !calm ? rand(-shake, shake) * 0.7 : 0;
  const enters = Sim.entranceOf(s);
  for (let i = 0; i < 2; i++) placeFighter(views[i].stand || s.f[i], views[i], alpha);
  let l = lights[lights.length - 1]; const shot = s.shots.find(p => p.y !== undefined && p.kind !== "shield"); // fire in the air lights up whoever it flies past
  if (shot && (!l || l.life / l.max * l.r < 110)) l = { x: shot.x, y: shot.y, r: 210, color: shot.kind === "flame" ? fireColor(shot.char) : views[shot.own].look.glow, life: 1, max: 1 };
  // The arena burns higher from round to round, and when somebody is nearly beaten
  const low = s.phase === "fight" && s.f.some(f => f.hp < CHARS[f.char].hp * 0.25);
  world3d.heat = lerp(world3d.heat, game.show ? 0.85 : clamp(0.3 + (s.round - 1) * 0.35 + (low ? 0.4 : 0), 0, 1), 0.02);
  world3d.render(cam, clock, { dim, flash: l && { ...l, power: l.life / l.max * l.r / 330 }, shakeX: sx, shakeY: sy });

  ctx.save();
  ctx.translate(sx, sy);
  const who = casting(s);
  ctx.save();
  world();
  ctx.globalCompositeOperation = "lighter";
  for (const l of lights) { const t = l.life / l.max; glow(l.x, l.y, l.r * 0.7, l.color, t * 0.2); glow(l.x, 8, l.r, l.color, t * 0.2, 0.16); }
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 2; i++) { drawTrail(s.f[i], views[i], views[i].sx, views[i].sy); drawAura(views[i].stand || s.f[i], views[i]); }
  if (enters >= 0) paintEntrance(s, enters);
  if (s.phase === "finisher" || s.finished) paintFinisher(s);
  drawPatches();
  drawShots(s, clock);
  drawBits();
  drawBlasts();
  drawPopups();
  if (showBoxes) drawBoxes(s);
  ctx.restore();
  ctx.restore();
  if (who >= 0 && !calm && !game.show) speedLines(views[who].look.glow);
  if (!calm && bracing(s) > 0) speedLines(views[s.winner].look.glow);
  world3d.stark(!calm && (landing(s) || enters >= 0 && entranceTime(s) === arriving(s).blow));
  if (koFlash > 0) { ctx.globalAlpha = calm ? 0.15 : koFlash / 20 * 0.62; ctx.fillStyle = "#c01810"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (bars > 0.01) { ctx.fillStyle = "#050306"; ctx.fillRect(0, 0, W, 54 * bars); ctx.fillRect(0, H - 54 * bars, W, 54 * bars + 1); }
  if (!game.show) drawCallFire(game.auth || s);
  if (enters >= 0) nameCard(s, enters);
  if (s.phase === "finisher") {
    finisherCard(s);
    if (s.pt < 18) { ctx.globalAlpha = 1 - s.pt / 18; ctx.fillStyle = "#050306"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } // a cut to black, while the two are put in their places
  }
}

function speedLines(color) {
  const far = Math.hypot(W, H) / 2 + 160, sx = W / 1280, sy = H / 720;
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = color;
  for (let i = 0; i < 44; i++) {
    const a = rand(0, TAU), r = rand(330, 460), w = rand(0.004, 0.014);
    ctx.globalAlpha = rand(0.08, 0.32);
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.4 * sx, Math.sin(a) * r * 0.8 * sy); ctx.lineTo(Math.cos(a - w) * far * sx, Math.sin(a - w) * far * sy); ctx.lineTo(Math.cos(a + w) * far * sx, Math.sin(a + w) * far * sy); ctx.fill();
  }
  ctx.restore();
}

function drawBoxes(s) {
  const rect = (b, color) => { ctx.fillStyle = rgba(color, 0.25); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.fillRect(b.l, b.t, b.r - b.l, b.b - b.t); ctx.strokeRect(b.l, b.t, b.r - b.l, b.b - b.t); };
  for (const f of s.f) { Sim.hurtBoxes(f).forEach(b => rect(b, "#5fd38a")); const h = Sim.hitBox(f); if (h) rect(h, "#ff4438"); }
  for (const p of s.shots) { const b = Sim.shotBox(p); if (b) rect(b, "#ff4438"); }
}

// Sets the lettering for a fighter's name: large, or as large as fits when the name is long.
function nameFont(ctx, name, size, room = 530) {
  ctx.font = `700 ${size}px ${DISPLAY}`;
  const wide = ctx.measureText(name).width; if (wide > room) ctx.font = `700 ${Math.floor(size * room / wide)}px ${DISPLAY}`;
}
// Two fighters, face to face, before round one.
const slide = t => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
function drawVersus(s) {
  const t = s.pt, inn = slide(t / 34), out = clamp((t - Sim.VERSUS_TICKS + 14) / 14, 0, 1);
  const apart = 262 + OX * 0.4; // further from each other on a wide screen
  for (let i = 0; i < 2; i++) { const side = i ? 1 : -1; views[i].sx = 800 + side * apart; world3d.place(views[i].body, 800 + side * (apart + (1 - inn) * (520 + OX) - t * 0.12), -96, -side, -0.12, 2.15); }
  world3d.render(cam, clock, { dim: 0.86, fill: 1.2 });
  ctx.save(); world(); for (const v of views) burningEyes(v, {}, unit((t - 26) / 12), -1); ctx.restore();
  ctx.save(); ctx.translate(OX, OY); const below = H - OY; // counted from the usual 1280x720 in the middle
  const low = ctx.createLinearGradient(0, 470, 0, 665); low.addColorStop(0, "rgba(5,3,6,0)"); low.addColorStop(0.8, "rgba(5,3,6,.97)"); ctx.fillStyle = low; ctx.fillRect(-OX, 470, W, 200);
  ctx.fillStyle = "#050306"; ctx.fillRect(-OX, -OY, W, 60 + OY); ctx.fillRect(-OX, 660, W, below - 660);
  // A sword cut splits the screen, and burns
  const cut = slide((t - 12) / 20), n = lavish() ? 13 : 7; ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; if (k < cut) flame(ctx, lerp(720, 560, k) + 6, lerp(60, 660, k) + 14, 34 + (i * 37 % 20), { char: s.f[i % 2].char, seed: i * 3, time: clock, alpha: 0.85 * Math.min(1, (cut - k) * 5) }); }
  for (const [w, c, a] of [[26, "#ff3a1c", 0.25], [9, "#ff6a3c", 0.6], [2.5, "#fff0dc", 1]]) { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(720, 60); ctx.lineTo(lerp(720, 640 + w, cut), lerp(60, 360, cut)); ctx.lineTo(lerp(720, 560, cut), lerp(60, 660, cut)); ctx.lineTo(lerp(720, 640 - w, cut), lerp(60, 360, cut)); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 2; i++) {
    const c = CHARS[s.f[i].char], side = OX - Math.max(EDGE, OX * 0.35), x = i ? 1220 + side + (1 - inn) * 500 : 60 - side - (1 - inn) * 500;
    ctx.textAlign = i ? "right" : "left"; ctx.shadowColor = "#000"; ctx.shadowBlur = 20;
    nameFont(ctx, c.name, 118); ctx.fillStyle = emberText(ctx, (i ? 604 : 176) - 80, 90); ctx.fillText(c.name, x, i ? 604 : 176);
    ctx.fillStyle = views[i].look.glow; ctx.font = `700 27px ${BODY}`; ctx.fillText(c.title, x + (i ? -4 : 4), i ? 638 : 210);
    if (game.label[i]) { ctx.fillStyle = "#e4d6c2"; ctx.font = `500 ${thumbs.on ? 26 : 21}px ${BODY}`; ctx.fillText(game.label[i], x + (i ? -4 : 4), i ? 504 : 88); }
    ctx.shadowBlur = 0;
  }
  drawVs(640, 352, slide((t - 24) / 14), 120);
  if (game.wins && game.wins[0] + game.wins[1]) { // the score between two players who keep meeting
    ctx.globalAlpha = slide((t - 34) / 14); ctx.textAlign = "center"; ctx.shadowColor = "#000"; ctx.shadowBlur = 18; ctx.font = `700 84px ${DISPLAY}`; ctx.fillStyle = BONE; ctx.fillText(game.wins[0], 534, 566); ctx.fillText(game.wins[1], 648, 566); // one on each side of the cut ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (out > 0) { ctx.fillStyle = `rgba(5,3,6,${out})`; ctx.fillRect(0, 0, W, H); }
}
// Bone on top, burning underneath: the color of every big word in the game
function emberText(c, y, h) { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "#fffaf0"); g.addColorStop(0.42, "#f6dfb4"); g.addColorStop(0.72, "#ff9a3e"); g.addColorStop(1, "#d3301a"); return g; }
function drawVs(x, y, pop, size) {
  if (pop <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.globalCompositeOperation = "lighter"; glow(0, 0, size * 1.7, "#ff5a1c", 0.5 * pop);
  for (let i = -2; i < 3; i++) flame(ctx, i * size * 0.24, size * 0.42, size * (0.52 - Math.abs(i) * 0.1), { seed: i * 5 + 11, time: clock, alpha: pop });
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = pop; ctx.textAlign = "center"; ctx.lineJoin = "round";
  ctx.font = `700 ${size * (1 + (1 - pop) * 1.3)}px ${DISPLAY}`; ctx.lineWidth = size * 0.1; ctx.strokeStyle = "#1a0605"; ctx.strokeText("vs", 0, size * 0.3); ctx.fillStyle = emberText(ctx, -size * 0.2, size * 0.55); ctx.fillText("vs", 0, size * 0.3);
  ctx.restore();
}

// ===== 9. HUD ===============================================================

// Everything sits along the top, so the bottom corners are free for thumbs.
const hudCombo = [{ life: 0 }, { life: 0 }], hudLag = [1, 1];

function updateHud(s) {
  for (let i = 0; i < 2; i++) {
    const f = s.f[i], hp = f.hp / CHARS[f.char].hp, c = hudCombo[i];
    if (hp > hudLag[i]) hudLag[i] = hp;
    else if (f.st !== "hit" && !s.freeze) hudLag[i] += (hp - hudLag[i]) * 0.08; // the pale bar catches up after a combo
    if (c.life > 0) c.life--;
    c.pop = (c.pop || 0) * 0.82;
  }
}

const faces = CHARS.map(c => Object.assign(new Image(), { src: `portraits/${c.id}.webp` }));

// The display layer is a separate canvas that is only redrawn when something on it changed.
function drawHud(s, official) {
  const scene = s && s.phase === "finisher", hide = !s || scene || inVersus(s) || Sim.entranceOf(s) >= 0;
  const count = game && game.hold && screen === null ? Math.max(1, pauseLeft()) : 0; // an online pause is about to end
  const key = count + (scene ? JSON.stringify(announcing(s)) : hide ? "none" : JSON.stringify([s.f.map((f, i) => [f.char, f.hp, Math.round(hudLag[i] * 300), Math.round(f.meter * 2), Math.round(f.guard), f.wins, views[i].flash > 0, views[i].nometer, views[i].cold, Math.ceil(f.heat / 4), f.hp / CHARS[f.char].hp < 0.25 && clock % 30 < 15]),
    hudCombo.map(c => c.life > 0 && [c.count, c.dmg, Math.round((c.pop || 0) * 12), Math.min(20, c.life)]), Math.ceil(official.time / 60), game.label, game.mode === "online" && [Math.round(net.ping / 5), game.stalled], announcing(official), faces.filter(f => f.complete).length, document.fonts.status]));
  if (key === hudKey) return;
  hudKey = key; ctx = hudCtx;
  ctx.setTransform(hudCanvas.width / W, 0, 0, hudCanvas.height / H, 0, 0); ctx.clearRect(0, 0, W, H);
  if (!hide) paintHud(s, official); else if (scene) { ctx.textBaseline = "alphabetic"; announce(s); }
  if (count) { ctx.save(); ctx.textAlign = "center"; ctx.shadowColor = "#000"; ctx.shadowBlur = 24; ctx.font = `700 200px ${DISPLAY}`; ctx.fillStyle = BONE; ctx.fillText(count, W / 2, 420 + OY); ctx.restore(); }
  ctx = fxCtx;
}
const FIGHT_SIGN = 36, KO_CALL = 16; // how long "Fight" stays up, and how long after the final blow "K.O." lands
// Changes while a big announcement is moving, then holds still
function announcing(s) {
  if (s.phase === "intro") return ["i", s.round, Math.min(11, s.pt - Sim.roundCall(s))];
  if (s.phase === "fight") return s.pt < FIGHT_SIGN && ["f", Math.min(s.pt, 7)];
  if (s.phase === "finish") return ["e", Math.min(s.pt, 9)];
  if (s.phase === "finisher") return ["x", clamp(s.pt - blowTick(s), 0, 22), s.pt >= blowTick(s) + 76];
  return [s.phase, Math.max(KO_CALL, Math.min(s.pt, KO_CALL + 8)), s.pt < 118 ? 0 : Math.min(s.pt - 117, 13)];
}
// The health bars are made of what the arena is made of: gold and fire, ice, or storm-dark iron.
// frame: metal from top to bottom. bar: from the full end to the empty end. moon: the clock. A nearly empty bar is red everywhere.
const HUD = {
  temple: { frame: ["#ffe9b8", "#c98f45", "#7a4a1e", "#e2ab62"], bar: ["#ffb04a", "#ee4a24", "#a3140f"], lost: "#fff0cc", ink: "#120809", moon: ["#c8351f", "#5c100c", "#1c0606"], won: "#ff4a26", full: "#ffe0a0", empty: "#8a6a42" },
  bridge: { frame: ["#f6fcff", "#8db3ca", "#3b5c74", "#bfe0f0"], bar: ["#c4f3ff", "#3aa6e4", "#124a8c"], lost: "#ffffff", ink: "#060c14", moon: ["#5f9cc4", "#1f4a6c", "#081522"], won: "#6fd2ff", full: "#e2f6ff", empty: "#56758a" },
  peak: { frame: ["#efeaff", "#8a84b2", "#413d62", "#b8b2de"], bar: ["#e2d8ff", "#7b68ee", "#35259c"], lost: "#fff6d8", ink: "#0a0814", moon: ["#6b5cc6", "#2d2566", "#0c0920"], won: "#a996ff", full: "#ece6ff", empty: "#625d86" },
};
let skin = HUD.temple;
function gold(y, h) { const g = ctx.createLinearGradient(0, y, 0, y + h); [0, 0.35, 0.6, 1].forEach((at, i) => g.addColorStop(at, skin.frame[i])); return g; }
function shape(points) { ctx.beginPath(); for (const [x, y] of points) ctx.lineTo(x, y); ctx.closePath(); }
const FIRE_ICON = new Path2D("M17 2c1 6 8 9 8 17a9 9 0 0 1-18 1c0-4 2-6 3-9 1.5 1 2 2.5 2 4 3-3 5-7 5-13zm-1 16c-1 3-3 4-3 6.5a3.2 3.2 0 0 0 6.4 0C19.4 22 17 21 16 18z");

function paintHud(s, official) {
  skin = HUD[ARENAS[game.arena || 0].id];
  const big = thumbs.on ? 1.3 : 1; // small words are larger on a phone
  ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  const shadeTop = ctx.createLinearGradient(0, 0, 0, 170); shadeTop.addColorStop(0, "rgba(5,3,5,.85)"); shadeTop.addColorStop(1, "rgba(5,3,5,0)"); ctx.fillStyle = shadeTop; ctx.fillRect(0, 0, W, 170);
  const mid = W / 2 - EDGE; // the bars reach from the edges of the screen to the clock, however wide it is
  for (let i = 0; i < 2; i++) {
    const f = s.f[i], c = CHARS[f.char], v = views[i], hp = f.hp / c.hp, low = hp < 0.25, own = OWN_FIRE[f.char] ? OWN_FIRE[f.char][1] : "#ff7a22";
    ctx.save();
    if (i) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.translate(EDGE, 0);

    // Health, full side towards the clock
    const x = 104, y = 24, w = mid - 178, h = 34, slant = 16, right = x + w;
    shape([[x - 20, y - 6], [right + 2, y - 6], [right + slant + 11, y + h / 2 + 2], [right + slant + 2, y + h + 6], [x - 20, y + h + 6]]); ctx.fillStyle = gold(y - 6, h + 12); ctx.fill();
    shape([[x - 20, y - 2], [right, y - 2], [right + slant + 5, y + h / 2 + 2], [right + slant - 1, y + h + 2], [x - 20, y + h + 2]]); ctx.fillStyle = skin.ink; ctx.fill();
    const bar = (from, to, fill) => { if (to <= from) return; const l = x + w * (1 - to), r = x + w * (1 - from); shape([[l, y], [r, y], [r + slant, y + h], [l + slant, y + h]]); ctx.fillStyle = fill; ctx.fill(); };
    ctx.save(); shape([[x, y], [right, y], [right + slant, y + h], [x, y + h]]); ctx.clip();
    bar(0, hudLag[i], skin.lost);
    const g = ctx.createLinearGradient(x, 0, right, 0); if (low) { g.addColorStop(0, "#ff5a2c"); g.addColorStop(1, "#ff2a18"); } else { [0, 0.45, 1].forEach((at, n) => g.addColorStop(at, skin.bar[n])); }
    bar(0, hp + (hp >= 1 ? 0.05 : 0), g);
    const sheen = ctx.createLinearGradient(0, y, 0, y + h); sheen.addColorStop(0, "rgba(255,255,255,.42)"); sheen.addColorStop(0.4, "rgba(255,255,255,.05)"); sheen.addColorStop(0.5, "rgba(0,0,0,0)"); sheen.addColorStop(1, "rgba(10,0,8,.5)"); bar(0, hp + (hp >= 1 ? 0.05 : 0), sheen);
    ctx.fillStyle = "rgba(20,5,5,.55)"; for (let k = 1; k < 4; k++) { const q = x + w * k / 4; shape([[q, y], [q + 2, y], [q + slant + 2, y + h], [q + slant, y + h]]); ctx.fill(); }
    ctx.restore();

    // Special meter: two bars, one special each
    const jig = v.nometer > 0 && !calm ? Math.sin(v.nometer * 1.6) * 5 : 0;
    for (let k = 0; k < 2; k++) {
      const mw = 118, mh = 13, sl = 6, mx = 126 + k * (mw + 10) + jig, my = 72, full = clamp(f.meter / Sim.SPECIAL_COST - k, 0, 1);
      const cell = (u, o = 0) => shape([[mx - o, my - o], [mx + mw * u + o, my - o], [mx + mw * u + sl + o, my + mh + o], [mx + sl - o, my + mh + o]]);
      cell(1, 2); ctx.fillStyle = full === 1 ? skin.full : skin.empty; ctx.fill(); cell(1); ctx.fillStyle = v.nometer > 0 ? "#7a1410" : skin.ink; ctx.fill();
      if (full > 0) { const g = ctx.createLinearGradient(0, my, 0, my + mh); g.addColorStop(0, full === 1 ? "#ffffff" : v.look.glow); g.addColorStop(full === 1 ? 0.45 : 0.3, v.look.glow); g.addColorStop(1, v.look.card); ctx.save(); if (full === 1) { ctx.shadowColor = v.look.glow; ctx.shadowBlur = 18 * hudCanvas.width / W; } else ctx.globalAlpha = 0.75; cell(full); ctx.fillStyle = g; ctx.fill(); ctx.restore(); }
    }
    // Guard appears once it has been worn down
    if (f.guard < Sim.MAX_GUARD) { ctx.fillStyle = skin.ink; ctx.fillRect(mid - 240, 73, 170, 10); ctx.fillStyle = f.guard < 35 ? "#ff9a4a" : "#e4d6c2"; ctx.fillRect(mid - 70 - 168 * f.guard / 100, 75, 168 * f.guard / 100, 6); }

    // Portrait: a cut stone in a gold frame
    const px = 18, py = 12, ps = 92, cutted = o => shape([[px + 16 - o * 0.6, py - o], [px + ps + o, py - o], [px + ps + o, py + ps - 16 + o * 0.6], [px + ps - 16 + o * 0.6, py + ps + o], [px - o, py + ps + o], [px - o, py + 16 - o * 0.6]]);
    cutted(6); ctx.fillStyle = low && clock % 30 < 15 ? "#ff4a2c" : gold(py - 6, ps + 12); ctx.fill(); cutted(2); ctx.fillStyle = skin.ink; ctx.fill();
    ctx.save(); cutted(0); ctx.clip(); const back = ctx.createLinearGradient(0, py, 0, py + ps); back.addColorStop(0, v.look.card); back.addColorStop(1, skin.ink); ctx.globalAlpha = 0.6; ctx.fillStyle = back; ctx.fillRect(px, py, ps, ps); ctx.globalAlpha = 1;
    if (faces[f.char].complete && faces[f.char].naturalWidth) ctx.drawImage(faces[f.char], px, py, ps, ps);
    if (v.flash > 0) { ctx.fillStyle = "rgba(220,40,20,.55)"; ctx.fillRect(px, py, ps, ps); }
    ctx.restore();
    // How hot the hands are: full means fire can be thrown
    const bx = 36, by = 118, hot = clamp(1 - f.heat / c.fire.cool, 0, 1), ready = hot >= 1, r = 21;
    ctx.beginPath(); ctx.arc(bx, by, r + 4, 0, TAU); ctx.fillStyle = v.cold > 0 ? "#ff3a20" : gold(by - r, r * 2); ctx.fill(); ctx.beginPath(); ctx.arc(bx, by, r + 1, 0, TAU); ctx.fillStyle = skin.ink; ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.arc(bx, by, r, -Math.PI / 2, -Math.PI / 2 + TAU * hot); ctx.closePath(); ctx.fillStyle = own; ctx.globalAlpha = ready ? 0.9 : 0.4; ctx.fill(); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(bx - 16, by - 17); ctx.fillStyle = ready ? "#fff8e8" : "#8f7d6b"; ctx.fill(FIRE_ICON); ctx.restore();

    // Rounds won: small moons
    for (let k = 0; k < Sim.WINS_NEEDED; k++) { const mx = mid - 84 - k * 30, my = 105; ctx.beginPath(); ctx.arc(mx, my, 11, 0, TAU); ctx.fillStyle = gold(my - 11, 22); ctx.fill(); ctx.beginPath(); ctx.arc(mx, my, 8, 0, TAU); ctx.fillStyle = k < f.wins ? skin.won : skin.ink; ctx.fill(); if (k < f.wins) { ctx.globalCompositeOperation = "lighter"; glow(mx, my, 28, skin.won, 0.8); ctx.globalCompositeOperation = "source-over"; } }
    ctx.restore();

    ctx.textAlign = i ? "right" : "left"; const tx = i ? W - 126 - EDGE : 126 + EDGE;
    ctx.save(); ctx.shadowColor = "#000"; ctx.shadowBlur = 8 * hudCanvas.width / W;
    ctx.fillStyle = BONE; ctx.font = `700 40px ${DISPLAY}`; ctx.fillText(c.name, tx, 119);
    const nameWidth = ctx.measureText(c.name).width + 12;
    ctx.font = `500 ${18 * big}px ${BODY}`; ctx.fillStyle = "#e0d2be"; ctx.fillText(game.label[i] || "", i ? tx - nameWidth : tx + nameWidth, 118);
    if (game.streaks && game.streaks[i] > 1) { const gap = nameWidth + (game.label[i] ? ctx.measureText(game.label[i]).width + 12 : 0); ctx.font = `700 ${18 * big}px ${BODY}`; ctx.fillStyle = "#ffb45a"; ctx.fillText(`${game.streaks[i]} in a row`, i ? tx - gap : tx + gap, 118); }
    if (f.meter >= Sim.SPECIAL_COST) { ctx.shadowColor = v.look.glow; ctx.font = `700 ${19 * big}px ${BODY}`; ctx.fillStyle = "#fff6ea"; ctx.fillText(c.special, i ? tx : tx, 118 + 25 * big); }
    ctx.restore();

    const k = hudCombo[i];
    if (k.life > 0) {
      ctx.globalAlpha = Math.min(1, k.life / 20); ctx.strokeStyle = "rgba(20,5,5,.9)"; ctx.lineWidth = 10;
      const cx = i ? W - 34 - EDGE : 34 + EDGE, size = 96 * (1 + k.pop * 0.35); ctx.font = `700 ${size}px ${DISPLAY}`; ctx.strokeText(`${k.count} hits`, cx, 246); ctx.fillStyle = emberText(ctx, 246 - size * 0.62, size * 0.72); ctx.fillText(`${k.count} hits`, cx, 246);
      ctx.lineWidth = 5; ctx.font = `700 ${24 * big}px ${BODY}`; ctx.strokeText(`${k.dmg} damage`, cx, 282); ctx.fillStyle = BONE; ctx.fillText(`${k.dmg} damage`, cx, 282);
      ctx.globalAlpha = 1;
    }
  }
  // The clock is the moon of the arena, and red in the last ten seconds
  const left = Math.max(0, Math.ceil(official.time / 60)), late = left <= 10;
  ctx.beginPath(); ctx.arc(W / 2, 54, 51, 0, TAU); ctx.fillStyle = gold(3, 102); ctx.fill();
  const moon = ctx.createRadialGradient(W / 2 - 14, 38, 6, W / 2, 54, 48); moon.addColorStop(0, late ? "#ff6a3c" : skin.moon[0]); moon.addColorStop(0.7, late ? "#c01a10" : skin.moon[1]); moon.addColorStop(1, late ? "#1c0606" : skin.moon[2]); ctx.beginPath(); ctx.arc(W / 2, 54, 46, 0, TAU); ctx.fillStyle = moon; ctx.fill();
  ctx.save(); ctx.shadowColor = "#000"; ctx.shadowBlur = 10; ctx.textAlign = "center"; ctx.fillStyle = "#fff6e6"; ctx.font = `700 66px ${DISPLAY}`; ctx.fillText(left, W / 2, 76); ctx.restore();
  if (game.mode === "online") {
    ctx.textAlign = "center"; ctx.font = `500 ${16 * big}px ${BODY}`; ctx.fillStyle = net.ping > 150 ? "#ffb06a" : "#d3c6b5"; ctx.fillText(`${Math.round(net.ping)} ms`, W / 2, thumbs.on ? 210 : 172);
    if (game.stalled) { ctx.font = `700 40px ${DISPLAY}`; ctx.fillStyle = BONE; ctx.fillText("Waiting for the connection", W / 2, 340 + OY); }
  }
  announce(official);
}

// What the big words say right now, and how far they have come in, from 0 to 1
function calling(s) {
  let text = "", t = 0;
  if (s.phase === "intro") { const pt = s.pt - Sim.roundCall(s); if (pt < 0 || inVersus(s) || Sim.entranceOf(s) >= 0) return null; [text, t] = [isFinal(s) ? "Final round" : `Round ${s.round}`, pt / 10]; }
  else if (s.phase === "fight" && s.pt < FIGHT_SIGN) [text, t] = ["Fight", (s.pt + 1) / 6]; // appears, and is called, in the instant you can move
  else if (s.phase === "finish") { if (s.pt > 0) [text, t] = ["End it!", s.pt / 8]; }
  else if (s.phase === "finisher") { const pt = s.pt - blowTick(s); if (pt > 14 && pt < 76) return { text: "K.O.", t: clamp((pt - 14) / 6, 0, 1), y: OY + (thumbs.on ? 270 : 190), size: 160 }; }
  else if (s.phase === "ko") {
    const timeUp = s.f[0].hp > 0 && s.f[1].hp > 0;
    if (s.pt > KO_CALL && s.pt < 118 && !s.finished) [text, t] = [timeUp ? "Time" : s.winner < 0 ? "Double K.O." : "K.O.", (s.pt - KO_CALL) / 6];
    else if (s.pt >= 118) [text, t] = [s.winner < 0 ? "Draw" : `${CHARS[s.f[s.winner].char].name} wins`, (s.pt - 118) / 12];
  }
  // The winner's name goes low, but above the fighters on phones, where the buttons are
  if (s.phase === "finish" && text) return { text, t: clamp(t, 0, 1), y: OY + 236, size: 150, hint: finishHint(s) };
  return text && { text, t: clamp(t, 0, 1), y: OY + (s.phase === "ko" && s.pt >= 118 ? (thumbs.on ? 262 : 572) : 280), size: text.length > 12 ? 128 : text.length > 8 ? 160 : 210 };
}
function announce(s) {
  const now = calling(s); if (!now) return; const { text, t, y, size } = now;
  ctx.save();
  ctx.translate(W / 2, y); ctx.scale(1.5 - 0.5 * t, 1.5 - 0.5 * t); ctx.globalAlpha = t;
  ctx.font = `700 ${size}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  ctx.shadowColor = "#000"; ctx.shadowBlur = 30 * hudCanvas.width / W; ctx.lineWidth = size * 0.09; ctx.strokeStyle = "#1a0605"; ctx.strokeText(text, 0, 0); ctx.shadowBlur = 0;
  ctx.fillStyle = emberText(ctx, -size * 0.36, size * 0.7); ctx.fillText(text, 0, 0);
  if (now.hint) { ctx.font = `700 ${thumbs.on ? 38 : 30}px ${BODY}`; ctx.shadowBlur = 14; ctx.fillStyle = BONE; ctx.fillText(now.hint, 0, size * 0.62); }
  ctx.restore();
}
// The words stand in fire. This is drawn under the display layer, so it can move while the words hold still.
function drawCallFire(s) {
  const now = calling(s); if (!now) return; const { text, t, y, size } = now;
  ctx.font = `700 ${size}px ${DISPLAY}`; const w = ctx.measureText(text).width, n = Math.max(3, Math.round(w / (lavish() ? 46 : 95)));
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) flame(ctx, W / 2 + (i / (n - 1) - 0.5) * w, y + size * 0.34, size * (0.36 + (i * 7 % 5) * 0.035), { seed: i * 3 + 1, time: clock, alpha: t * 0.95 });
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
}

// ===== 10. Fight control ====================================================

let game = null;   // the running fight, or null
let paused = false;

function newFight(mode, chars, extra = {}) {
  if (extra.arena !== undefined) goTo(extra.arena);
  clearEffects();
  hideBodies();
  views = chars.map((c, i) => makeView(c, i, i === 1 && chars[0] === c));
  hudCombo.forEach(c => (c.life = 0)); hudLag.fill(1);
  koFlash = 0; dim = bars = 0; paused = false; audio.clear();
  game = { mode, s: Sim.createMatch(chars[0], chars[1], extra.quick), seen: new Set(), phaseKey: "", label: ["", ""], ...extra };
  for (let i = 0; i < 2; i++) { const f = game.s.f[i]; views[i].px = f.x; views[i].py = f.y; }
  cam.x = 800; cam.y = 0; cam.z = 1.25;
}

function rememberPositions() {
  for (let i = 0; i < 2; i++) { views[i].px = game.s.f[i].x; views[i].py = game.s.f[i].y; }
}
function snapJumps() { // teleports should not slide across the screen
  for (let i = 0; i < 2; i++) { const f = game.s.f[i], v = views[i]; if (Math.abs(f.x - v.px) > 60) { v.px = f.x; v.py = f.y; } }
}

function tickFight() {
  if (game.mode === "online") return tickOnline();
  const s = game.s;
  let a, b;
  if (game.mode === "ai") { a = readSolo() | skipBit(); b = game.ai[1](s, 1); }
  else { a = readPlayer(0) | skipBit(); b = readPlayer(1); }
  rememberPositions();
  const events = Sim.step(s, a, b);
  snapJumps();
  events.forEach(showEvent);
  watchPhase(s);
}

const isFinal = s => s.f.every(f => f.wins === Sim.WINS_NEEDED - 1); // whoever takes this round takes the match
const flawless = s => s.winner >= 0 && s.f[s.winner].hp === CHARS[s.f[s.winner].char].hp;

// Lines that come a moment after a phase begins: the round, once the winner of the last one has been named, and the winner, once the slow motion ends
function callLines(s) {
  let line = "", key = "", sting = false;
  const start = Sim.roundCall(s) + (s.round === 1 ? 0 : 4), finish = s.f.some(f => f.hp <= 0);
  if (s.phase === "intro" && s.pt >= start) { line = isFinal(s) ? "Final Round" : `Round ${s.round}`; key = `round${s.round}`; }
  else if (finish && s.phase === "ko" && s.pt >= KO_CALL && s.pt < 60) { line = flawless(s) ? "K.O.! Perfect!" : "K.O.!"; key = `ko${s.round}`; } // after the crash of the blow, so neither hides the other
  else if (s.phase === "ko" && s.pt >= 118) { line = s.winner < 0 ? "Draw!" : `${CHARS[s.f[s.winner].char].name} Wins!`; key = `win${s.round}`; sting = true; }
  else if (s.phase === "finish" && s.pt >= 1) { line = "End it!"; key = "end"; }
  else if (s.phase === "finisher" && s.pt >= blowTick(s) + 9) { line = flawless(s) ? "K.O.! Perfect!" : "K.O.!"; key = `ko${s.round}`; }
  if (!line || game.said === key) return;
  game.said = key; if (key.startsWith("ko")) audio.koCall();
  speakAnnouncer(line, { sting });
}

// Reacts when the fight moves on: new round, fight, knockout, match over.
function watchPhase(s) {
  const key = `${s.round}:${s.phase}:${inVersus(s)}`;
  if (key === game.phaseKey) return;
  game.phaseKey = key;
  if (s.phase === "intro") { inVersus(s) ? audio.play("versus", { delay: 0.1 }) : audio.round(); hudLag.fill(1); }
  else if (s.phase === "fight") { audio.play("fight"); speakAnnouncer("Fight!"); }
  else if (s.phase === "finish") { audio.play("ko", { volume: 0.7 }); koFlash = 12; shake = 18; }
  else if (s.phase === "finisher") audio.play("gong", { vary: 0 });
  else if (s.phase === "ko" && s.finished) return; // it was called when the finishing blow landed
  else if (s.phase === "ko") {
    const finish = s.f.some(f => f.hp <= 0);
    audio.ko(finish ? Sim.KO_SLOW_TICKS / 60 : 0);
    if (finish) { koFlash = 24; shake = 30; }
  } else if (s.phase === "over") {
    showResult(s);
  }
}

function showResult(s) {
  const w = s.matchWinner, name = w < 0 ? "" : CHARS[s.f[w].char].name;
  let title;
  if (w < 0) title = "Draw";
  else if (game.mode === "local") title = `Player ${w + 1} wins`;
  else title = w === (game.mode === "online" ? game.me : 0) ? "Victory" : "Defeat";
  $("resultTitle").textContent = title;
  $("resultText").textContent = w < 0 ? "Neither fighter could finish it." : `${name} takes the match ${s.f[w].wins} to ${s.f[1 - w].wins}.`;
  game.wish = ""; showSeries();
  show("result");
  document.querySelector('[data-act="rematch"]').focus();
}

// Online, under the result: the score between you two, the streak, and what each of you wants next
const inARow = n => `${n} wins in a row`;
const bestStreak = n => { let best = 0; try { best = Number(localStorage.getItem("bestStreak")) || 0; if (n > best) localStorage.setItem("bestStreak", (best = n)); } catch { /* not remembered */ } return best; };
function showSeries() {
  const online = game.mode === "online", me = game.me, counted = online && net.room && net.room.phase === "over"; // the server's count comes a moment after the last blow
  $("series").hidden = !counted; $("wishText").hidden = !online;
  const again = document.querySelector('[data-act="rematch"]'), change = document.querySelector('[data-act="change"]'), theirs = counted ? net.room.rematch[1 - me] : "";
  again.disabled = game.wish === "again"; change.disabled = game.wish === "change";
  if (!online) return;
  const wish = game.wish ? `Waiting for your opponent${theirs ? "" : " to answer"}` : theirs === "again" ? "Your opponent wants a rematch" : theirs === "change" ? "Your opponent wants to change fighter and go again" : "";
  if ($("wishText").textContent !== wish) { $("wishText").textContent = wish; if (theirs && !game.wish) audio.play("gong", { vary: 0 }); }
  if (!counted) return;
  const { wins, streaks } = net.room, mine = streaks[me], other = streaks[1 - me], before = game.streaks[me], best = bestStreak(mine);
  $("seriesScore").textContent = `${wins[me]} : ${wins[1 - me]}`;
  $("seriesText").textContent = mine > 1 ? inARow(mine) + (mine === best && mine > 2 ? ", your best yet" : "") : other > 1 ? `Your opponent has ${inARow(other)}` : before > 1 && !mine ? `Your run of ${before} wins is over` : "Matches won, you and your opponent";
  const call = { 3: "Three in a row!", 5: "Unstoppable!", 10: "Legendary!" }[Math.max(mine, other)];
  if (call && !game.praised) { game.praised = true; setTimeout(() => { if (screen === "result") speakAnnouncer(call, { sting: true }); }, 500); }
}

// ===== 11. Entrances ========================================================
// The acting is in entrances.js. This runs it: moves the body, sets off its events, and paints what goes with it.

const entranceTick = s => s.pt - Sim.VERSUS_TICKS - Sim.entranceOf(s) * Sim.ENTRANCE_TICKS;
// The scenes are 300 frames. Time nearly stands still while the eyes are close, slows down before the blow and stops as it lands.
// Each step: ticks of the game, and frames of the scene that go by in them. Together they are 60 ticks longer than the scene.
const STARE = [36, 4], BRACE = [16, 6], LAND = 10, AFTER = [16, 8];
function arriveTime(pt, { stare, blow }) {
  let at = 0;
  for (const [ticks, frames] of [[stare, stare], STARE, [blow - stare - STARE[1] - BRACE[1], blow - stare - STARE[1] - BRACE[1]], BRACE, [LAND, 0], AFTER]) { if (pt < ticks) return at + frames * pt / ticks; pt -= ticks; at += frames; }
  return at + pt;
}
const arriving = s => ENTRANCES[s.f[Sim.entranceOf(s)].char];
const entranceTime = s => arriveTime(entranceTick(s), arriving(s));
const staring = s => { const k = (entranceTick(s) - arriving(s).stare) / STARE[0]; return k >= 0 && k < 1 ? k : -1; }; // from 0 to 1 while the camera is at the eyes

// Whole turns made on the way in must not be unwound again
function unwind(v, char) { v.pose[10] = nearest(v.pose[10], IDLE[char][10]); v.pose[11] = nearest(v.pose[11], 0); }

function playEntrance(s) {
  if (s.phase === "finisher" || s.finished) return; // these bodies are on a stage of their own
  const who = Sim.entranceOf(s), on = game.entrance;
  if (who < 0) {
    if (on) { game.entrance = null; world3d.stark(false); if (on.t < SCENE - 12) { audio.clear(); announcer.stop(); clearEffects(); } }
    for (const [i, v] of views.entries()) if (v.stand || v.away) { v.stand = v.scene = null; v.away = false; v.spin = 0; v.lastX = null; unwind(v, s.f[i].char); }
    return;
  }
  const t = entranceTime(s);
  if (!on || on.who !== who) { if (on && on.t < SCENE - 12) { audio.clear(); announcer.stop(); } if (on) clearEffects(); game.entrance = { who, t: -1, done: new Set() }; }
  const now = game.entrance, f = s.f[who], v = views[who], other = views[1 - who], scene = entranceAt(f.char, t, IDLE[f.char], v.body.d), x = f.x + f.face * scene.x;
  const near = staring(s); if (near >= 0) { scene.pose = [...scene.pose]; scene.pose[1] = lerp(scene.pose[1], clamp(4 - scene.pose[0], -62, 40), smooth(unit(near / 0.45))); } // the head comes up while the eyes catch fire
  if (!v.stand) { v.px = x; v.py = -scene.y; v.lastX = null; } else { v.px = v.stand.x; v.py = v.stand.y; }
  if (Math.abs(v.px - x) > 60) { v.px = x; v.py = -scene.y; }
  v.stand = { ...f, x, y: -scene.y, vx: scene.walk ? f.face : 0, st: scene.walk ? "walk" : t > SCENE - 14 ? "idle" : "scene" }; v.scene = t > SCENE - 14 ? null : scene; v.away = false;
  if (!v.scene) unwind(v, f.char);
  if (other.stand) { other.stand = other.scene = null; other.lastX = null; other.spin = 0; unwind(other, s.f[1 - who].char); }
  other.away = who === 0; // the second fighter has not arrived yet
  const e = ENTRANCES[f.char], fx = stageHand(v, f);
  e.events.forEach(([at, run], i) => { if (at <= t && at > t - 12 && !now.done.has(i)) { now.done.add(i); run(fx); } });
  // Out of the dark: a shadow edged in the fighter's own light, until the blow lights the hall
  const shade = t < e.stare ? 0.86 : t < e.blow ? lerp(0.6, 0.25, (t - e.stare) / (e.blow - e.stare)) : 0;
  if (shade > scene.tint[1]) scene.tint = [(e.shade ??= `rgb(${[1, 3, 5].map(i => Math.round(parseInt(v.look.glow.slice(i, i + 2), 16) * 0.13))})`), shade];
  if (t > 4 && t < e.blow && clock % (t > e.stare ? 2 : 4) === 0) fx.embers(1, 90, 1.4); // power gathers
  const close = staring(s);
  if (close >= 0 && !now.stared) { now.stared = true; audio.play("thump", { volume: 1.4, to: audio.fight }); audio.play("thump", { volume: 1.1, delay: 0.26, to: audio.fight }); audio.call(CHARS[f.char].id, { pan: 0 }); }
  if (t >= e.blow && !now.blown) {
    now.blown = true; now.from = x; koFlash = 3; shake = Math.max(shake, 34); world3d.heat = 1;
    audio.play("boom", { volume: 1.4, to: audio.fight }); audio.play("thunder", { volume: 0.9, delay: 0.1, to: audio.fight });
  }
  if (now.blown) for (let i = 1; i <= 4; i++) if (t > e.blow + i * 3 && !now.done.has(`wave${i}`)) { now.done.add(`wave${i}`); shockwave(now.from, f.char, v.look.glow, x, i, 0.5); }
  if (t > e.blow + 6 && !now.named) { now.named = true; speakAnnouncer(`${CHARS[f.char].name}!`, { sting: true }); }
  now.t = t;
}

// The effects an entrance can ask for, all centered on the fighter
function stageHand(v, f, spot = v.stand, color = v.look.glow) {
  const { x, y } = spot, id = CHARS[f.char].id, pan = sideOf(x), many = n => Math.ceil(n * (calm ? 0.4 : 1));
  return {
    sound: (name, volume = 1) => audio.play(name, { volume, pan, to: audio.fight }), call: () => audio.call(id, { pan }), strike: () => audio.strike(id, { pan }),
    shake: n => { shake = Math.max(shake, n); }, flash: (r, life) => flash(x, y - 90, r, color, life),
    ring: (r, up = -90) => ring(x, y + up, r, color), floor: r => ring(x, 0, r, color, true), dust: (n, wide = 3) => dust(x, many(n), wide),
    sparks: (n, up) => { sparks(x, y - up, 1, many(n) >> 1, 15, color); sparks(x, y - up, -1, many(n) >> 1, 15, color); },
    embers: (n, wide = 60, force = 2) => { for (let i = 0; i < many(n); i++) addBit("ember", x + rand(-wide, wide), y - rand(0, 170), rand(-force, force), rand(-force, -0.3), rand(24, 56), rand(1.5, 4.5), color); },
    smoke: (n, shade, high = 170) => { for (let i = 0; i < many(n); i++) addBit("dust", x + rand(-34, 34), y - rand(0, high), rand(-1.6, 1.6), rand(-1.6, 0), rand(30, 60), rand(16, 34), shade); },
    rocks: n => { for (let i = 0; i < many(n); i++) addBit("rock", x + rand(-60, 60), -2, rand(-10, 10), rand(-15, -4), rand(40, 70), rand(3, 9), i % 2 ? "#2a1c18" : "#4a3228"); },
    inward: (n, r = 240, up = 100) => { for (let i = 0; i < many(n); i++) { const a = rand(0, TAU), q = rand(0.6, 1) * r; addBit("ember", x + Math.cos(a) * q, Math.min(-2, y - up + Math.sin(a) * q * 0.7), -Math.cos(a) * q / 24, -Math.sin(a) * q * 0.7 / 24, 23, rand(1.6, 3.6), color); } },
    snow: n => { for (let i = 0; i < many(n); i++) addBit("ember", x + rand(-190, 190), -rand(40, 300), rand(-1.4, -0.2), rand(0.6, 2), rand(50, 90), rand(1.2, 3), i % 3 ? "#dff4ff" : "#8fd8ff"); },
    fog: n => { for (let i = 0; i < many(n); i++) addBit("dust", x + rand(-190, 190), -rand(0, 120), rand(-1, 1), rand(-0.4, 0.1), rand(60, 100), rand(26, 50), i % 3 ? "#4b5a1c" : "#1c2410"); },
    hurt: () => { v.pain = 1; v.flash = 5; }, burn: char => { v.burning = 170; v.burnt = char; }, blast: (r, up, char = -1) => blast(x, y - up, r, char, 32),
    breath: n => { const j = v.joints.head; for (let i = 0; i < many(n); i++) addBit("ember", x + (j.x + 16) * f.face, y + j.y + 8, f.face * rand(5, 11), rand(-1.6, 1.8), rand(14, 24), rand(2, 7), i % 3 ? "#dff4ff" : "#8fd8ff"); },
    clearFog: () => { for (const b of bits) if (b.kind === "dust") { b.vx = Math.sign(b.x - x || 1) * rand(12, 24); b.life = Math.min(b.life, 26); } },
    fireRing: (n, r) => { for (let i = 0; i < many(n); i++) { const a = rand(0, TAU); addBit("ember", x + Math.cos(a) * r, Math.sin(a) * r * 0.16, rand(-0.3, 0.3), rand(-3.4, -1), rand(18, 38), rand(5, 13), i % 3 ? "#ff7a22" : "#ffd070"); } },
    hands: n => { for (const k of ["haF", "haB"]) for (let i = 0; i < n; i++) addBit("ember", x + v.joints[k].x * f.face, y + v.joints[k].y, rand(-0.5, 0.5), rand(-0.8, 0.2), rand(16, 34), rand(5, 10), i % 2 ? "#ff7a22" : "#ffc060"); },
    tip: n => { const j = v.joints && v.joints.haF, L = v.body.d.weapon.long, a = v.body.blade; if (j) sparks(x + (j.x + Math.sin(a) * L) * f.face, Math.min(-1, j.y + Math.cos(a) * L), -f.face, n, 9, "#ffb060"); },
    snort: () => { const j = v.joints.head; for (let i = 0; i < 10; i++) addBit("dust", x + (j.x + 14) * f.face, y + j.y + 6, f.face * rand(2, 6), rand(0, 2), rand(20, 34), rand(7, 13), "#cfc3b3"); },
  };
}

// The light a script can paint around a fighter
function painter(f, v, home, color = v.look.glow) {
  const x = v.sx, y = v.sy, hand = k => [x + v.joints[k].x * f.face, y + v.joints[k].y], lit = run => { ctx.globalCompositeOperation = "lighter"; run(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; };
  return {
    x, home, up: -y, face: f.face, color, hand, between: (a, b) => { const p = hand(a), q = hand(b); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; },
    tip: (l, other) => { const p = v.body.tip(l, other), a = v.spin * Math.PI / 180; return [x + (p.x * Math.cos(a) - p.z * Math.sin(a)) * f.face, y - p.y - v.hop]; },
    shield: (sx, sy, turn) => { lit(() => { glow(sx, sy, 84, color, 0.5); glow(sx, 0, 80, color, 0.25, 0.16); }); ctx.save(); ctx.globalAlpha = 1; ctx.translate(sx, sy); ctx.rotate(turn); ctx.drawImage(shieldPicture(), -44, -48, 88, 96); ctx.restore(); },
    glow: (gx, gy, r, a, c = color) => lit(() => glow(gx, gy, r, c, a)),
    bolt: (x0, y0, x1, y1, w) => lit(() => zigzag(x0, y0, x1, y1, f.char === 6 ? "#a9c8ff" : color, w, 0.1)),
    orb: (ox, oy, r) => { ctx.fillStyle = "#050806"; ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, q = r * (1 + 0.13 * Math.sin(a * 5 + clock * 0.4)); ctx.lineTo(ox + Math.cos(a) * q, oy + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); ctx.stroke(); },
    bomb: (bx, by, a) => { const m = ctx.createRadialGradient(bx - 4, by - 5, 1, bx, by, 12); m.addColorStop(0, "#a08c7e"); m.addColorStop(0.5, "#3a2e2a"); m.addColorStop(1, "#120d0d"); ctx.fillStyle = m; ctx.strokeStyle = "#8a7668"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, by, 11, 0, TAU); ctx.fill(); ctx.stroke(); lit(() => glow(bx + Math.cos(a) * 13, by + Math.sin(a) * 13, 13, "#ffc060", 1)); },
    vial: (vx, vy, k) => { ctx.globalAlpha = k; ctx.fillStyle = "#c4e05a"; ctx.beginPath(); ctx.ellipse(vx, vy - 4, 4, 6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = "#e8e0d0"; ctx.fillRect(vx - 1.6, vy - 16, 3.2, 7); ctx.globalAlpha = 1; },
    // One stroke of a blade, thin at both ends
    cut: (cx, cy, angle, long, k) => { if (k <= 0) return; lit(() => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); for (const [w, c, a] of [[15, color, 0.35], [6, color, 0.7], [2.4, "#ffffff", 1]]) { ctx.globalAlpha = a * k; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-long / 2, 0); ctx.lineTo(0, -w * k); ctx.lineTo(long / 2, 0); ctx.lineTo(0, w * k); ctx.fill(); } ctx.restore(); }); },
    moon: (mx, my, r, turn, k) => { if (k <= 0) return; lit(() => { glow(mx, my, r * 1.5, color, 0.4 * k); ctx.save(); ctx.translate(mx, my); ctx.rotate(turn); ctx.globalAlpha = k; const m = ctx.createLinearGradient(-r, 0, r, 0); m.addColorStop(0, "#ffffff"); m.addColorStop(0.6, color); m.addColorStop(1, rgba(color, 0)); ctx.fillStyle = m; ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 0.42, Math.PI * 1.58); ctx.quadraticCurveTo(-r * 1.3, 0, r * Math.cos(Math.PI * 0.42), r * Math.sin(Math.PI * 0.42)); ctx.fill(); ctx.restore(); }); },
    sigil: (sx, sy, r, t, k, flat = 1) => sigil(sx, sy, r, t * 0.035 * f.face, color, k, flat), pillar: (px, half, k, t) => pillar(px, half, color, k, t),
    // A hole in the floor (flat) or in the air. Drawn over whatever goes through it
    hole: (hx, hy, r, t, flat = 1) => { if (r < 2) return; lit(() => glow(hx, hy, r * 1.9, color, 0.4, flat < 1 ? 0.3 : 1)); hole(hx, hy, r, t * 0.06 * f.face, color, flat); },
    // A black sun: darkness with a burning edge
    sun: (ox, oy, r, c) => { if (r < 2) return; lit(() => { glow(ox, oy, r * 2.4, c, 0.75); for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + clock * 0.02; flame(ctx, ox + Math.cos(a) * r * 0.86, oy + Math.sin(a) * r * 0.86, r * 0.42, { char: f.char, seed: i * 3, time: clock * 1.3, lean: a + Math.PI / 2, alpha: 0.9 }); } }); const k = ctx.createRadialGradient(ox, oy, r * 0.5, ox, oy, r); k.addColorStop(0, "#020403"); k.addColorStop(0.86, "rgba(2,5,4,.96)"); k.addColorStop(1, "rgba(2,5,4,0)"); ctx.fillStyle = k; ctx.beginPath(); ctx.arc(ox, oy, r, 0, TAU); ctx.fill(); lit(() => { ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(ox, oy, r * (0.95 + 0.02 * Math.sin(clock * 0.4)), 0, TAU); ctx.stroke(); }); },
    // A column of fire out of the ground
    geyser: (gx, high, k, char = 2) => { if (high < 8 || k <= 0) return; lit(() => { const n = lavish() ? 10 : 6; glow(gx, 0, 190, "#ff5a1a", k, 0.3); glow(gx, -high * 0.45, high * 0.6, "#ff6a22", 0.4 * k, 1.2); for (let i = 0; i < n; i++) { const u = i / n; flame(ctx, gx + Math.sin(clock * 0.35 + i * 2) * (14 + 26 * u), 14 - high * u * 0.8, 74 - 18 * u, { char, seed: i * 3, time: clock * 1.8, alpha: k * (1 - u * 0.45), tall: 1.3 }); } }); },
    // Wings of fire, spread or swept back
    wings: (k, t, swept) => { if (k <= 0) return; const [cx, cy] = hand("chest"), n = lavish() ? 9 : 6, beat = Math.sin(t * 0.16) * 0.22; lit(() => { glow(cx, cy, 190 * k, color, 0.55); for (const side of [-1, 1]) for (let i = 1; i <= n; i++) { const u = i / n, a = swept ? -f.face * (1.9 - side * 0.5) - side * 0.12 * u : side * (1.05 + 0.55 * u - beat), r = 210 * u * k; flame(ctx, cx + Math.sin(a) * r, cy - Math.cos(a) * r * 0.8 + (swept ? 0 : 60 * u * u), (62 - 26 * Math.abs(u - 0.45)) * k, { char: 9, seed: i * 3 + side, time: clock * 1.6, lean: swept ? -f.face * 1.6 : side * (0.5 + 0.5 * u), alpha: 0.95, tall: 1.25 }); } }); },
    // One great spear of ice out of the floor, leaning over by `lean`
    spear: (gx, lean, high, k) => { if (k <= 0.02) return; const h = high * k, w = high * 0.085, tip = gx + lean * k, g = ctx.createLinearGradient(gx, 6, tip, -h); g.addColorStop(0, "rgba(52,110,160,.82)"); g.addColorStop(0.6, "rgba(140,210,245,.86)"); g.addColorStop(1, "#f4fdff"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(gx - w, 8); ctx.lineTo(gx - w * 0.7 + lean * k * 0.6, -h * 0.62); ctx.lineTo(tip, -h); ctx.lineTo(gx + w * 0.8 + lean * k * 0.5, -h * 0.5); ctx.lineTo(gx + w, 8); ctx.fill(); ctx.fillStyle = "rgba(20,60,100,.35)"; ctx.beginPath(); ctx.moveTo(tip, -h); ctx.lineTo(gx + w * 0.8 + lean * k * 0.5, -h * 0.5); ctx.lineTo(gx + w, 8); ctx.lineTo(gx + w * 0.1, 8); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(tip, -h); ctx.lineTo(gx + w * 0.1, 8); ctx.stroke(); lit(() => glow(gx, 0, high * 0.5, color, 0.4 * k, 0.3)); },
    // Ice grown up out of the floor, around someone standing at gx
    ice: (gx, k, t) => { if (k <= 0) return; for (const [ox, high, lean, w] of [[-52, 58, -24, 13], [46, 66, 22, 14], [-34, 96, -13, 15], [30, 88, 12, 15], [-74, 34, -26, 11], [70, 38, 26, 12], [-12, 46, -4, 14], [12, 38, 6, 13]]) { const h = high * k, x0 = gx + ox * (0.6 + 0.4 * k), g = ctx.createLinearGradient(x0, 4, x0 + lean * k, -h); g.addColorStop(0, "rgba(70,130,175,.5)"); g.addColorStop(0.6, "rgba(150,215,245,.74)"); g.addColorStop(1, "rgba(240,252,255,.94)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - w, 5); ctx.lineTo(x0 - w * 0.55 + lean * k * 0.6, -h * 0.66); ctx.lineTo(x0 + lean * k, -h); ctx.lineTo(x0 + w * 0.7 + lean * k * 0.55, -h * 0.55); ctx.lineTo(x0 + w, 5); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0 + lean * k, -h); ctx.lineTo(x0 + w * 0.12, 4); ctx.stroke(); } lit(() => glow(gx, 0, 130 * k, "#8fdcff", 0.4 + 0.08 * Math.sin(t * 0.1), 0.24)); },
  };
}

function paintEntrance(s, who) {
  const f = s.f[who], v = views[who], e = ENTRANCES[f.char], t = entranceTime(s), now = game.entrance; if (!v.joints || !now) return;
  if (now.blown) brokenFloor(now.from, slide((t - e.blow) / 8), 1 - 0.6 * unit((t - e.blow - 20) / 60), v.look.glow);
  if (v.hidden) { now.gaze = []; return; }
  if (e.draw && staring(s) < 0) { ctx.save(); e.draw(t, painter(f, v, f.x)); ctx.restore(); }
  burningEyes(v, now, t < e.blow ? 1 : 1 - 0.7 * unit((t - e.blow) / 50), staring(s));
}

// Eyes that burn in the dark and leave a streak of light behind when the head moves
function burningEyes(v, now, k, close) {
  const eyes = v.body.eyes(), color = v.look.glow; game.eyes = [(eyes[0][0] + eyes[1][0]) / 2, (eyes[0][1] + eyes[1][1]) / 2];
  const lit = eyes.filter(e => e[2] > 0.12), was = (now.gaze ??= []); if (close >= 0) k = slide(close / 0.3);
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
  if (lit.length && close < 0) {
    const [x, y] = lit[0]; if (was.length && Math.hypot(was[0][0] - x, was[0][1] - y) > 70) was.length = 0;
    if (!was.length || was[0][2] !== clock) was.unshift([x, y, clock]); if (was.length > 12) was.pop();
    ctx.strokeStyle = color; for (let i = 1; i < was.length; i++) { const u = 1 - i / was.length; ctx.globalAlpha = 0.8 * u * k; ctx.lineWidth = 3.4 * u; ctx.beginPath(); ctx.moveTo(was[i - 1][0], was[i - 1][1]); ctx.lineTo(was[i][0], was[i][1]); ctx.stroke(); }
  }
  for (const [x, y, turn] of lit) {
    const a = k * unit(turn * 3), beat = 1 + 0.08 * Math.sin(clock * 0.5); glow(x, y, (close < 0 ? 15 : 22) * beat, color, 0.75 * a); glow(x, y, 6, "#ffffff", 0.9 * a);
    if (close >= 0) { const long = 60 * a * (0.8 + 0.2 * beat); glow(x, y, long, color, 0.75 * a, 0.05); }
  }
  ctx.restore();
}

// The fighter's name across the bottom, and how to move on
function nameCard(s, who) {
  const f = s.f[who], c = CHARS[f.char], t = entranceTime(s), hit = unit((t - ENTRANCES[f.char].blow - 1) / 7), k = hit * clamp((SCENE - t) / 14, 0, 1), x = who ? W - 70 - EDGE : 70 + EDGE, big = 1 + 0.9 * (1 - hit) ** 2;
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = who ? "right" : "left";
  if (k > 0) {
    ctx.globalAlpha = k; ctx.shadowColor = "#000"; ctx.shadowBlur = 16;
    ctx.save(); ctx.translate(who ? W - 210 - EDGE : 210 + EDGE, H - 120); ctx.scale(1, 0.24); ctx.shadowBlur = 0; const g = ctx.createRadialGradient(0, 0, 90, 0, 0, 560); g.addColorStop(0, "rgba(5,3,6,.86)"); g.addColorStop(0.55, "rgba(5,3,6,.6)"); g.addColorStop(1, "rgba(5,3,6,0)"); ctx.fillStyle = g; ctx.fillRect(-560, -560, 1120, 1120); ctx.restore(); // dark behind the name, whatever burns there
    ctx.save(); ctx.translate(x, H - 118); ctx.scale(big, big); // stamped onto the picture by the blow
    nameFont(ctx, c.name, 124); ctx.fillStyle = emberText(ctx, -82, 94); ctx.fillText(c.name, 0, 0);
    ctx.fillStyle = views[who].look.glow; ctx.font = `700 25px ${BODY}`; ctx.fillText(c.title, who ? -3 : 3, 34); ctx.restore();
  }
  ctx.globalAlpha = 0.85; ctx.shadowBlur = 0; ctx.fillStyle = "#e0d2be"; ctx.font = `500 ${thumbs.on ? 26 : 18}px ${BODY}`; ctx.textAlign = "center"; ctx.fillText(thumbs.on ? "Tap to skip" : "Press an attack button, Enter or click to skip", W / 2, H - 20);
  ctx.restore();
}

// ===== 12. Finishing moves ==================================================
// The acting is in finishers.js. The rules only say that the winner pressed special in time, and how long it takes.

// The scenes are written for 300 frames. Around the blow they run slower, and stand still while it lands. SLOW: ticks of the game before
// the blow, for the stillness and after it, and how many frames of the scene go by in the two slow parts.
const SCENE = 300, SLOW = { into: 36, scene: 12, still: 12, out: 36, rest: 14 };
function sceneTime(pt, blow) {
  const start = blow - SLOW.scene; if (pt < start) return pt;
  pt -= start; if (pt < SLOW.into) return start + SLOW.scene * pt / SLOW.into;
  pt -= SLOW.into; if (pt < SLOW.still) return blow;
  pt -= SLOW.still; if (pt < SLOW.out) return blow + SLOW.rest * pt / SLOW.out;
  return blow + SLOW.rest + pt - SLOW.out;
}
const finisherOf = s => FINISHERS[s.f[s.winner].char];
const finishTime = s => (s.phase === "finisher" ? Math.min(sceneTime(s.pt, finisherOf(s).blow), SCENE - 1) : SCENE - 1);
const bracing = s => (s.phase === "finisher" && finishTime(s) <= finisherOf(s).blow ? clamp((s.pt - finisherOf(s).blow + SLOW.scene) / SLOW.into, 0, 1) : 0); // from 0 to 1 while the blow is coming
const blowTick = s => finisherOf(s).blow - SLOW.scene + SLOW.into; // when it lands, in ticks of the game
const landing = s => s.phase === "finisher" && finishTime(s) === finisherOf(s).blow;

// The blow tears the hall up: a wave of fire and stone runs out from the loser to both sides, and rocks come down from the roof
function shockwave(x, char, color, safe, n, big) {
  const many = calm ? 0.4 : 1;
  for (const side of [-1, 1]) {
    const at = x + side * n * 118; if (at < 10 || at > Sim.WORLD_W - 10 || Math.abs(at - safe) < 95) continue;
    blast(at, -46 - big * 20, (120 + 26 * n) * big, char, 24); scorch(at, 34 * big, char, 130);
    for (let i = 0; i < 9 * many; i++) addBit("rock", at + rand(-40, 40), -2, side * rand(1, 9), rand(-17, -6), rand(40, 70), rand(3, 9), i % 2 ? "#2a1c18" : "#4a3228");
    for (let i = 0; i < 7 * many; i++) addBit("ember", at + rand(-50, 50), -rand(0, 90), side * rand(1, 7), rand(-9, -2), rand(26, 50), rand(2, 6), color);
  }
  ring(x, 0, (220 + n * 150) * big, color, true); shake = Math.max(shake, (46 - n * 6) * big);
  for (let i = 0; i < 5 * many; i++) addBit("rock", x + rand(-560, 560), -rand(520, 700), rand(-1, 1), rand(4, 9), rand(60, 90), rand(3, 10), "#2a1c18");
}

function playFinisher(s) {
  if (s.phase !== "finisher" && !s.finished) {
    if (game.finisher) { world3d.stark(false); game.finisher = null; clearEffects(); for (const [i, v] of views.entries()) { v.stand = v.scene = null; v.spin = 0; v.lastX = null; v.body.heal(); unwind(v, s.f[i].char); } } // the server knew better: it was not pressed in time
    return;
  }
  const w = s.winner, f = s.f[w], o = s.f[1 - w], v = views[w], u = views[1 - w], e = FINISHERS[f.char], t = finishTime(s), done = s.finished;
  if (!game.finisher) { game.finisher = { done: new Set() }; clearEffects(); popups = []; }
  const act = (v, f, scene, x, st) => {
    if (!v.stand || Math.abs(v.stand.x - x) > 60) { v.px = x; v.py = -scene.y; v.lastX = null; } else { v.px = v.stand.x; v.py = v.stand.y; }
    v.stand = { ...f, x, y: -scene.y, vx: scene.walk ? f.face : 0, st }; v.scene = scene; v.ox = v.oy = 0;
  };
  const a = finisherAt(f.char, t, IDLE[f.char], v.body.d), b = beatenAt(f.char, o.char, t, IDLE[o.char], u.body.d);
  act(v, f, a, f.x + f.face * a.x, a.walk ? "walk" : "scene"); act(u, o, b, o.x + f.face * b.x, t >= e.blow ? "ko" : "scene");
  if (u.body.pieces) fly(u, done ? 1 : t - (game.finisher.last ?? t), v.look.glow); game.finisher.last = t; // once cut, the pieces go on after the scene too
  if (done) { if (!game.finisher.over) { game.finisher.over = true; unwind(v, f.char); v.spin = 0; } v.scene = null; v.stand.st = f.st; v.stand.y = 0; return; } // the winner is free again, the loser stays down
  const fx = stageHand(v, f), on = stageHand(u, o, u.stand, v.look.glow); on.home = stageHand(u, o, { x: o.x, y: 0 }, v.look.glow); // everything in the color of the one who does it
  on.hurt = () => { u.pain = 1; u.flash = 5; game.finisher.hits = (game.finisher.hits || 0) + 1; game.finisher.pop = 1; };
  e.events.forEach(([at, run], i) => { if (at <= t && at > t - 12 && !game.finisher.done.has(i)) { game.finisher.done.add(i); run(fx, on); } });
  const cut = CUTS[f.char]; if (t >= cut.at && !u.body.pieces && u.joints) cutApart(u, cut, f.face, v.look.glow);
  const run = game.finisher, waves = (from, n, x, big) => { for (let i = 1; i <= n; i++) if (t > from + i * 3 && !run.done.has(`${from}:${i}`)) { run.done.add(`${from}:${i}`); on.hurt(); shockwave(x, f.char, v.look.glow, v.stand.x, i, big); } };
  if (t >= e.blow && !run.blow) { run.blow = true; run.from = u.stand.x; audio.ko(0); koFlash = 4; audio.play("boom", { volume: 1.5, to: audio.fight }); audio.play("thunder", { volume: 1.1, delay: 0.12, to: audio.fight }); }
  if (run.blow) waves(e.blow, 5, run.from, 1);
  if (e.crater > e.blow && t >= e.crater) waves(e.crater, 3, run.landed ??= u.stand.x, 0.7);
  if (t > 16 && t < e.blow && clock % (t > e.blow * 0.6 ? 2 : 4) === 0) fx.embers(1, 80, 1.6); // power gathers around the winner
  if (t > e.blow + 24 && clock % 5 === 0 && !u.hidden) { on.smoke(1, "#1a1210", 30); on.embers(1, 80, 0.8); } // and the loser smolders
}

// What a body is like inside: [color, light of its own, color of the drops]
const FLESH = ["#6e0c0a", "#000000", "#8f120c"], INSIDE = { 2: ["#b03408", "#ff5a10", "#ff8a35"], 12: ["#15161c", "#9aa4c8", "#e8ecff"], 13: ["#2fae55", "#0c5a26", "#4dff8a"] };


function cutApart(u, cut, dir, glowing) {
  const [inside, light, drops] = INSIDE[u.char] || FLESH, power = cut.power ?? 1, own = u.body.d, lines = cut.lines(own);
  u.drops = drops; u.life = 0;
  const high = clamp(1 - u.sy / -260, 0.35, 1); // already up in the air: not much further, or nobody would see them
  u.body.cutUp(lines.map(q => ({ ...q, vx: dir * (q.out || 0) * 0.7 * power, vy: (q.up || 0) * 0.72 * high * power, vz: (q.near || 0) * power, spin: -dir * (q.turn || 0) * power, wait: q.wait || 0 })), inside, light);
  for (const q of u.body.pieces) spray(q.c.x, -q.c.y, 14, 9, drops);
  audio.play("crunch", { volume: 1.4, to: audio.fight }); audio.play("blade", { volume: 1, to: audio.fight });
}
function spray(x, y, n, speed, color) { for (let i = 0; i < n * (calm ? 0.4 : 1); i++) addBit("ink", x + rand(-8, 8), Math.min(-2, y + rand(-8, 8)), rand(-speed, speed), rand(-speed, speed * 0.3), rand(24, 46), rand(1.4, 4.6), i % 3 ? color : "#5a0806"); }
function fly(u, dt, glowing) {
  u.life += dt;
  u.body.movePieces(Math.min(dt, 3), (x, hard) => { audio.play("land", { volume: Math.min(1, hard * 0.09), to: audio.fight }); dustAt(x, hard); spray(x, -6, Math.min(12, hard * 1.5), 5, u.drops); });
  if (u.life < 90 && clock % 2 === 0) for (const q of u.body.pieces) if (q.vy !== 0 && !(q.wait > 0) && q.bones[0] < 17) spray(q.c.x + q.x, -(q.c.y + q.y), 2, 2.4, u.drops);
}
const dustAt = (x, hard) => dust(x, Math.min(8, Math.round(hard)), 4);

function paintFinisher(s) {
  const w = s.winner, f = s.f[w], o = s.f[1 - w], e = FINISHERS[f.char], v = views[w], u = views[1 - w]; if (!v.joints || !u.joints) return;
  const t = finishTime(s), at = e.crater ?? e.blow, end = SCENE;
  if (t < e.blow && !v.hidden) { const k = clamp((t - 16) / (e.blow - 16), 0, 1); ctx.globalCompositeOperation = "lighter"; glow(v.sx, v.sy - 95, 150 + 60 * k + 8 * Math.sin(clock * 0.5), v.look.glow, 0.34 * k); glow(v.sx, 0, 200 * k, v.look.glow, 0.5 * k, 0.2); ctx.globalCompositeOperation = "source-over"; }
  if (at && t >= at && game.finisher) { const x = (game.finisher.crater ??= u.stand ? u.stand.x : o.x); brokenFloor(x, slide((t - at) / 9), 1 - 0.75 * clamp((t - at - 14) / (end - at - 14), 0, 1), v.look.glow); }
  if (!e.draw) return;
  ctx.save(); e.draw(t, painter(f, v, f.x), painter(o, u, o.x, v.look.glow)); ctx.restore();
}

// The floor split open where they came down: black cracks, with light in them that slowly dies
function brokenFloor(x, open, heat, color) {
  ctx.save(); ctx.translate(x, 3); ctx.scale(1, 0.24); ctx.lineCap = "round"; ctx.lineJoin = "round";
  const lines = []; for (let i = 0; i < 11; i++) { const a = i * TAU / 11 + (i * 7 % 5) * 0.09, long = (150 + (i * 53 % 110)) * open, side = i % 2 ? 0.34 : -0.3, line = [[0, 0]]; for (let k = 1; k <= 4; k++) { const r = long * k / 4, q = a + ((i * 3 + k * 5) % 7 - 3) * 0.055; line.push([Math.cos(q) * r, Math.sin(q) * r]); } lines.push(line, [line[2], [line[2][0] + Math.cos(a + side) * long * 0.36, line[2][1] + Math.sin(a + side) * long * 0.36]]); }
  const trace = () => { ctx.beginPath(); for (const l of lines) l.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke(); };
  ctx.fillStyle = "#060304"; ctx.globalAlpha = 0.75 * open; ctx.beginPath(); ctx.arc(0, 0, 62 * open, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.9; ctx.strokeStyle = "#060304"; ctx.lineWidth = 11; trace();
  ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = color; ctx.globalAlpha = 0.35 * heat; ctx.lineWidth = 14; trace(); ctx.globalAlpha = heat; ctx.lineWidth = 3.6; trace();
  ctx.restore();
}

// Its name, at the start
function finisherCard(s) {
  const f0 = s.f[s.winner], blow = FINISHERS[f0.char].blow, at = finishTime(s), dread = at <= blow ? clamp((at - 14) / (blow - 14), 0, 1) : clamp(1 - (at - blow) / 60, 0, 1); // the light closes in until the blow
  if (dread > 0) { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, Math.hypot(W, H) * 0.54); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.7, rgba("#090103", 0.55 * dread)); g.addColorStop(1, rgba("#2a0206", 0.92 * dread)); ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  const run = game.finisher, hits = run && run.hits || 0;
  if (hits > 1) { // the blows are counted on the loser's side
    const right = f0.face > 0, size = 104 * (1 + 0.4 * run.pop), hx = right ? W - 54 - EDGE : 54 + EDGE; run.pop *= 0.86;
    ctx.save(); ctx.globalAlpha = clamp((SCENE - at) / 14, 0, 1); ctx.textBaseline = "alphabetic"; ctx.textAlign = right ? "right" : "left"; ctx.lineJoin = "round"; ctx.lineWidth = 10; ctx.strokeStyle = "#120608"; ctx.font = `700 ${size}px ${DISPLAY}`;
    ctx.strokeText(`${hits} hits`, hx, 176); ctx.fillStyle = emberText(ctx, 176 - size * 0.62, size * 0.72); ctx.fillText(`${hits} hits`, hx, 176); ctx.restore();
  }
  const t = s.pt, who = s.winner, k = slide((t - 16) / 20) * clamp((112 - t) / 16, 0, 1); if (k <= 0) return;
  const f = s.f[who], left = f.face > 0, x = left ? 70 + EDGE : W - 70 - EDGE;
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = left ? "left" : "right"; ctx.globalAlpha = k; ctx.shadowColor = "#000"; ctx.shadowBlur = 16;
  nameFont(ctx, FINISHERS[f.char].name, 100); ctx.fillStyle = emberText(ctx, H - 174, 78); ctx.fillText(FINISHERS[f.char].name, x + (1 - k) * (left ? -60 : 60), H - 100);
  ctx.restore();
}

// What the winner has to press, or nothing for the one who is beaten
function finishHint(s) {
  const mine = game.mode === "local" || s.winner === (game.me || 0); if (!mine) return "";
  return `${thumbs.on ? "Tap Special" : `Press ${game.mode === "local" && s.winner === 1 ? ";" : "H"}`} for ${FINISHERS[s.f[s.winner].char].name}`;
}

// Enter, Space or a click also skip: they are passed on as a light attack
let skipPress = false;
const askSkip = () => { if (game && screen === null && Sim.entranceOf(game.s) >= 0) skipPress = true; };
addEventListener("pointerdown", e => { if (!(e.target.closest && e.target.closest("#pauseButton"))) askSkip(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) audio.setMood("away"); }); // no pictures are drawn in a hidden tab, so tick() cannot do this
addEventListener("keydown", e => { if (["Enter", "Space", "NumpadEnter"].includes(e.code) && !e.repeat) askSkip(); });
const skipBit = () => { const b = skipPress ? IN.LIGHT : 0; skipPress = false; return b; };

// ===== 13. Online ===========================================================
/*
 * Your browser does not wait for the server. It runs the fight a few frames ahead,
 * using your own presses and assuming your opponent keeps doing what they were doing.
 * When the server's version arrives, we go back to it, replay our own presses since
 * then, and smooth out any difference. That hides most of the lag.
 */
const net = { socket: null, ping: 0, room: null, lag: clamp(Number(params.get("lag")) || 0, 0, 1000) };

// Adding ?lag=100 to the address delays every message, to test bad connections.
const later = fn => (net.lag ? setTimeout(fn, net.lag) : fn());
const send = (...args) => later(() => net.socket.emit(...args));

function connect() {
  if (net.socket) return true;
  if (typeof io === "undefined") { notice("Online play needs the game server. Start it with npm start."); return false; }
  const s = (net.socket = io({ transports: ["websocket"] }));
  const on = (name, fn) => s.on(name, data => later(() => fn(data)));
  on("connect_error", () => backToMenu("Can't reach the server. Check that it is still running."));
  on("disconnect", () => { if (net.room || screen === "wait") backToMenu("The connection to the server was lost."); });
  on("problem", text => backToMenu(text));
  on("searching", () => showWait("Looking for an opponent", "", "The fight starts when someone else picks Quick match."));
  on("room", onRoom);
  on("start", onStart);
  on("snap", onSnapshot);
  on("pause", onPause);
  on("opponentLeft", ({ fled, streak }) => { net.room = null; if (fled) bestStreak(streak); backToMenu(!fled ? "Your opponent left." : `Your opponent left the fight, so the win is yours.${streak > 1 ? ` That makes ${inARow(streak)}.` : ""}`); });
  setInterval(() => {
    if (!s.connected) return;
    const t = performance.now();
    send("lag", () => later(() => { const p = performance.now() - t; net.ping = net.ping ? lerp(net.ping, p, 0.3) : p; }));
  }, 1000);
  return true;
}

function onRoom(room) {
  const before = net.room;
  net.room = room;
  if (room.phase === "waiting") showWait("Your room is ready", room.code, "Send this code to your friend. The fight starts when they join.");
  else if (room.phase === "select") { if (!before || before.phase !== "select") openSelect("online"); else drawCards(); }
  else if (room.phase === "arena") { pick.mode = "online"; if (screen !== "place") openPlaces(); else drawPlaces(); }
  else if (room.phase === "over" && screen === "result") showSeries();
}

async function onStart({ match, chars, quick, wins, streaks, arena = 0 }) {
  try { await loadFighters(chars, arena); } catch { return quit(); }
  if (!net.room) return;
  const me = net.room.slot;
  newFight("online", chars, { arena, me, match, quick, wins, streaks, auth: null, log: new Map(), theirs: 0, speed: 1, ahead: 3, stalled: false, hold: null, pauses: 2, label: me ? ["", "You"] : ["You", ""] });
  show(null);
}

const inputsFor = frame => {
  const mine = game.log.get(frame) || 0;
  return game.me === 0 ? [mine, game.theirs] : [game.theirs, mine];
};

function tickOnline() {
  if (!game.auth || game.auth.phase === "over") return;
  const s = game.s;
  game.stalled = s.frame - game.auth.frame > 45; // too far ahead of the server: hold still
  if (game.stalled) return;
  const mine = paused || screen === "help" ? 0 : readSolo() | skipBit();
  game.log.set(s.frame, mine);
  game.log.delete(s.frame - 240);
  send("input", { m: game.match, f: s.frame, b: mine });
  rememberPositions();
  const events = Sim.step(s, ...inputsFor(s.frame));
  snapJumps();
  events.forEach(showEvent);
}

/*
 * An online pause belongs to the server: it stops the fight for both and says how long that lasts, so nobody gets
 * out of step. Each player has a few pauses in a match, and every pause ends by itself.
 */
const COUNTDOWN = 3; // the last seconds are counted down over the fight
const pauseLeft = () => (game && game.hold ? Math.max(0, Math.ceil((game.hold.until - performance.now()) / 1000)) : 0);

function onPause({ m, by, left, pauses }) {
  if (!game || game.mode !== "online" || m !== game.match) return;
  game.pauses = pauses[game.me];
  game.hold = left > 0 ? { by, until: performance.now() + left } : null;
  if (game.hold && left > COUNTDOWN * 1000) { if (screen === null) openPause(); }
  else if (screen === "pause") { paused = false; show(null); } // the help, if open, closes too
  updatePause();
}

// The words and buttons of the pause screen
function updatePause() {
  if (!game || screen !== "pause") return;
  const online = game.mode === "online", mine = game.hold && game.hold.by === game.me, left = pauseLeft(), n = game.pauses;
  if (game.hold && left <= COUNTDOWN) { paused = false; return show(null); }
  const text = !online ? "" : mine ? `The fight goes on by itself in ${left} seconds. You can pause ${n ? "one more time" : "no more"} in this match.` : game.hold ? `Your opponent paused. The fight goes on within ${left} seconds.` : n ? "" : "You have used your pauses in this match, so your opponent can still hit you.";
  $("pauseTitle").textContent = online && !game.hold && !n ? "The fight goes on" : "Paused";
  if ($("pauseText").textContent !== text) $("pauseText").textContent = text;
  document.querySelector('[data-act="resume"]').hidden = !!game.hold && !mine;
}

function openPause() { paused = true; show("pause"); updatePause(); }

function onSnapshot(msg) {
  if (!game || game.mode !== "online" || msg.m !== game.match) return;
  const old = game.s, first = !game.auth;
  game.auth = msg.s;
  game.theirs = msg.held[1 - game.me];

  // Replay from the server's version up to where we were.
  const s = Sim.clone(msg.s), events = [...msg.ev];
  game.s = s;
  while (s.frame < old.frame) events.push(...Sim.step(s, ...inputsFor(s.frame)));

  for (let i = 0; i < 2; i++) {
    const v = views[i], dx = s.f[i].x - old.f[i].x, dy = s.f[i].y - old.f[i].y;
    v.px += dx; v.py += dy;
    if (!first && Math.abs(dx) < 170 && Math.abs(dy) < 170) { v.ox -= dx; v.oy -= dy; } else v.ox = v.oy = 0;
  }
  events.forEach(showEvent);
  watchPhase(game.auth);

  // Presses should reach the server 2 to 5 frames early. Run slightly faster or slower to stay there.
  game.ahead = lerp(game.ahead, msg.ahead, 0.25);
  const off = game.ahead < 2 ? 2 - game.ahead : game.ahead > 5 ? 5 - game.ahead : 0;
  game.speed = clamp(1 + off * 0.03, 0.9, 1.3);
}

// ===== 14. Screens ==========================================================

const SCREENS = ["gate", "title", "menu", "room", "wait", "select", "place", "result", "pause"];
let screen = "gate", level = 1;
function chosen(button, on) { button.classList.toggle("on", on); button.setAttribute("aria-pressed", on); } // one of a few: seen and read out as picked

function show(name) {
  screen = name;
  for (const s of SCREENS) $(s).hidden = s !== name;
  $("help").hidden = true;
  if (document.activeElement) document.activeElement.blur();
}
function notice(text) { for (const id of ["notice", "roomNotice"]) $(id).textContent = text || ""; }

function backToMenu(text) {
  net.room = null; paused = false;
  game = null; hideBodies(); pick.shown = [null, null];
  const joining = screen === "wait" && text; show(joining ? "room" : "menu"); notice(text);
}
function quit() {
  announcer.stop();
  if (net.socket && (net.room || screen === "wait")) net.socket.emit("leave");
  backToMenu("");
}

function showWait(title, code, text) {
  $("waitTitle").textContent = title; $("roomCode").textContent = code; $("waitText").textContent = text;
  $("copyLink").hidden = !code; $("copyLink").textContent = "Copy invite link";
  show("wait");
}

// ----- Fighter select -----
const ARENAS = Sim.ARENAS, goTo = n => world3d.go(ARENAS[n].id);
const pick = { mode: "ai", arena: 0, chars: [0, 3], turn: 0, locked: [false, false], shown: [null, null] };

// Makes sure these fighters have been sculpted, showing a note if it takes a moment.
async function loadFighters(chars, arena) {
  await Promise.race([goTo(arena), new Promise(ok => setTimeout(ok, 4000))]); // the arena is only a picture, so a fight does not wait for it for long
  if (chars.every(c => world3d.has(c))) return;
  $("loading").hidden = false; $("loading").textContent = "Preparing the fighters";
  try { await Promise.all(chars.map(c => world3d.ready(c))); }
  catch { $("loading").textContent = "Could not load a fighter. Is the server still running?"; await new Promise(ok => setTimeout(ok, 2500)); throw new Error("fighter files did not load"); }
  finally { $("loading").hidden = true; }
}

function openSelect(mode) {
  pick.mode = mode; pick.turn = 0; pick.shown = [null, null]; game = null; paused = false;
  clearEffects(); hideBodies(); dim = bars = 0;
  show("select"); drawCards();
}

// ----- Arena select: comes after both fighters are taken -----
// Online the player who made the room chooses, and the other one watches.
const mayPlace = () => pick.mode !== "online" || net.room.slot === 0;
function openPlaces() {
  if (pick.mode === "online") pick.chars = net.room.picks.map(p => p.char); else pick.arena = (pick.arena + 1) % ARENAS.length; // offers another one every time
  pick.locked = [true, true]; pick.going = false; for (const c of pick.chars) world3d.hurry(c);
  show("place"); drawPlaces();
}
function drawPlaces() {
  if (screen !== "place") return;
  const online = pick.mode === "online", mine = mayPlace(); if (online) pick.arena = net.room.arena;
  $("placeTitle").textContent = mine ? "Choose your arena" : "Your opponent is choosing the arena";
  $("placeBack").querySelector("span").textContent = online ? "Leave" : "Back";
  $("placeGo").textContent = "Fight here"; $("placeGo").hidden = !mine;
  [...$("places").children].forEach((el, i) => { el.classList.toggle("on", i === pick.arena); el.setAttribute("aria-pressed", i === pick.arena); el.disabled = !mine; });
  goTo(pick.arena);
}
function setPlace(n) {
  if (screen !== "place" || !mayPlace() || pick.going || n === pick.arena) return;
  audio.play("tick"); pick.arena = n; if (pick.mode === "online") { net.room.arena = n; send("arena", { n }); }
  drawPlaces();
}
async function takePlace() {
  if (screen !== "place" || !mayPlace() || pick.going) return;
  pick.going = true; audio.confirm();
  if (pick.mode === "online") return send("arena", { n: pick.arena, go: true });
  const ai = pick.mode === "ai", chars = pick.chars.slice();
  try { await loadFighters(chars, pick.arena); } catch { pick.going = false; return; }
  if (screen !== "place") return;
  newFight(pick.mode, chars, { arena: pick.arena, ai: ai ? [null, Sim.createAI(level)] : null, label: ai ? ["You", "Computer"] : ["Player 1", "Player 2"] });
  show(null);
}
ARENAS.forEach((a, i) => {
  const el = document.createElement("button"); el.className = "place";
  ownHTML(el, `<img src="arena/cards/${a.id}.webp" alt="" draggable="false"><span>${a.name}</span>`);
  el.addEventListener("click", () => (i === pick.arena ? takePlace() : setPlace(i))); $("places").append(el);
});

// On a phone nothing hovers, so the first tap shows a fighter and the button below the cards takes them
const mySlot = () => (pick.mode === "online" ? net.room.slot : pick.turn);

async function choose(char, lock) {
  if (pick.mode === "online") {
    const mine = net.room.picks[net.room.slot];
    if (mine.locked) return;
    mine.char = char; if (lock) { mine.locked = true; audio.confirm(); speakAnnouncer(`${CHARS[char].name}!`, { sting: true }); }
    send("pick", { char, locked: !!lock });
  } else {
    if (pick.turn > 1) return;
    pick.chars[pick.turn] = char;
    if (lock) {
      audio.confirm(); speakAnnouncer(`${CHARS[char].name}!`, { sting: true });
      pick.turn++;
      if (pick.turn === 2) return openPlaces();
    }
  }
  drawCards();
}

function drawCards() {
  if (screen !== "select") return;
  const online = pick.mode === "online", slot = mySlot();
  if (online) { pick.chars = net.room.picks.map(p => p.char); }
  goTo(0);
  pick.locked = online ? net.room.picks.map(p => p.locked) : [pick.turn > 0, pick.turn > 1];
  $("selectTitle").textContent = online ? (pick.locked[slot] ? "Waiting for your opponent" : "Choose your fighter")
    : pick.mode === "ai" ? (pick.turn ? "Choose your opponent" : "Choose your fighter") : `Player ${Math.min(2, pick.turn + 1)}, choose your fighter`;
  const second = online || pick.turn >= 1;
  $("lock").textContent = pick.locked[slot] && online ? "Waiting" : `Take ${CHARS[pick.chars[Math.min(1, slot)]].name}`; $("lock").disabled = online && pick.locked[slot];
  [...$("cards").children].forEach((el, i) => {
    el.classList.toggle("p1", pick.chars[0] === i);
    el.classList.toggle("p2", second && pick.chars[1] === i);
    el.disabled = online && pick.locked[slot];
  });
  for (let i = 0; i < 2; i++) {
    const el = $(i ? "info2" : "info1"), c = CHARS[pick.chars[i]];
    el.hidden = i === 1 && !second;
    el.classList.toggle("locked", pick.locked[i]);
    el.style.setProperty("--c", LOOKS[pick.chars[i]].card);
    ownHTML(el, `<h3${c.name.length > 10 ? ' class="long"' : ""}>${c.name}</h3><p>${c.title}<em>${c.arm}</em></p>` + ["speed", "power", "range"].map(s => `<span class="stat">${s[0].toUpperCase() + s.slice(1)}<i style="--v:${c.stats[s]}"></i></span>`).join("") + `<b>${c.special}</b><small>${c.specialInfo}</small>`);
    if (second || i === 0) world3d.hurry(pick.chars[i]);
  }
}

CHARS.forEach((c, i) => {
  const el = document.createElement("button");
  el.className = "card";
  el.style.setProperty("--c", LOOKS[i].card);
  ownHTML(el, `<img src="portraits/${c.id}.webp" alt="" draggable="false"><span${c.name.length > 10 ? ' class="long"' : ""}>${c.name}</span><i class="badge one">P1</i><i class="badge two">P2</i>`);
  el.setAttribute("aria-label", `${c.name}, ${c.title}`);
  el.addEventListener("mouseenter", () => { if (!thumbs.on && screen === "select" && !el.disabled) { choose(i, false); audio.play("tick"); } });
  el.addEventListener("click", () => { if (screen === "select") choose(i, !thumbs.on || pick.chars[mySlot()] === i); });
  $("cards").append(el);
});

// Shows a fighter standing in the arena, for the menus.
function pose(slot, char, alt, x, face, turn, size, won, y = 0) {
  let v = pick.shown[slot];
  if (!v || v.char !== char || v.alt !== alt) {
    if (!world3d.has(char)) return;
    v = pick.shown[slot] = Object.assign(makeView(char, slot, alt), { alt, grow: 0 });
  }
  v.grow = Math.min(1, v.grow + 0.08);
  const f = { char, x: 0, y: 0, vx: 0, face: 1, st: won ? "win" : "idle", t: 99 };
  updateView(v, f, false);
  v.sx = x; world3d.place(v.body, x - face * (1 - slide(v.grow)) * 60, y, face, turn, size);
  v.body.effect((1 - v.grow) * 0.5, null, 0);
}

// Behind the title and the menus two fighters go at each other: a real fight, played by the computer on both sides, without a sound.
const hero = { list: [3, 7, 4, 0, 10, 12, 8, 9, 5, 13, 1, 6, 2, 11], n: Math.floor(Math.random() * 14), time: 0, fight: null, veil: 1 };
const SHOW_TICKS = 960; // 16 seconds, then the next two
const center = () => (screen === "title" ? 0 : 268); // where on the screen the fight is, counted from the middle: the menu has the left side

function nextShow() {
  const ready = hero.list.filter(c => world3d.has(c)); if (ready.length < 2) return;
  const a = ready[hero.n % ready.length], b = ready[(hero.n + 1) % ready.length]; hero.n += 3; hero.time = 0;
  clearEffects(); hideBodies(); views = [makeView(a, 0, false), makeView(b, 1, false)]; koFlash = dim = bars = 0;
  const s = Sim.createMatch(a, b), spot = screen === "title" ? 800 : 960; s.phase = "fight"; s.pt = 60;
  s.f.forEach((f, i) => { f.x = spot + (i ? 190 : -190); f.meter = 60; Object.assign(views[i], { px: f.x, py: 0 }); });
  hero.fight = { show: true, mode: "show", s, seen: new Set(), label: ["", ""], brains: [Sim.createAI(2), Sim.createAI(2)] };
}
// The rest of the game asks `game` which fight is on. For the length of one call, it is this one.
function inShow(fight, run) { const real = game; game = fight; audio.quiet = true; try { run(); } finally { game = real; audio.quiet = false; } }

function tickShow() {
  goTo(0); // behind the menus it is always the temple
  const over = ++hero.time > SHOW_TICKS || hero.fight && hero.fight.s.phase !== "fight" && hero.fight.s.pt > 150;
  hero.veil = clamp(hero.veil + (over || !hero.fight ? 0.06 : -0.03), 0, 1);
  if (!hero.fight || over && hero.veil >= 1) nextShow();
  if (!hero.fight) return;
  inShow(hero.fight, () => {
    const s = game.s, [p, q] = s.f, mid = (p.x + q.x) / 2, home = screen === "title" ? 800 : 960;
    if (s.phase !== "fight" && s.pt > 170) return; // it is dark by then
    rememberPositions();
    const events = Sim.step(s, game.brains[0](s, 0), game.brains[1](s, 1)); s.time = 3600;
    const push = clamp((home - mid) * 0.02, -1.6, 1.6); if (s.phase === "fight" && !s.freeze) for (const o of [p, q, ...s.shots]) o.x += push; // keeps them on the open side of the menu
    snapJumps(); events.forEach(showEvent); hearRushes(s); popups = []; shake *= 0.5;
    for (let i = 0; i < 2; i++) updateView(views[i], s.f[i], s.freeze > 0);
    updateEffects();
    const z = clamp((screen === "title" ? 1150 : 760) / (Math.abs(p.x - q.x) + 385), 0.98, 1.5), half = W / 2 / cam.z;
    cam.z += (z - cam.z) * 0.05; cam.y += (0 - cam.y) * 0.1; const x = inYard((p.x + q.x) / 2 - center() / cam.z, half, 40 + OX * 1.4); cam.x += (x - cam.x) * 0.08; swing(s);
  });
}

function updateMenus() {
  if (screen === "gate") return watchGate();
  if (screen !== "select" && screen !== "place") return tickShow();
  hero.fight = null; hideBodies(); updateEffects();
  cam.x = 800; cam.y = 0; cam.z = 1.12; cam.tilt = 0; cam.turn = cam.around = calm ? 0 : Math.sin(clock * 0.008) * 0.03; world3d.heat = lerp(world3d.heat, 1, 0.03);
  const [a, b] = pick.chars, big = c => (c === 2 || c === 7 ? 1.75 : 1.95), aside = 330 + (OX - EDGE) * 0.55;
  pose(0, a, false, 800 - aside, 1, -0.12, big(a), pick.locked[0], -40);
  if (pick.mode === "online" || pick.turn >= 1) pose(1, b, a === b, 800 + aside, -1, -0.12, big(b), pick.locked[1], -40);
}

// Flames behind the name of the game on the opening screen. It is on the page above this layer, so the letters stand in the fire.
function logoFire() {
  const el = $("title").querySelector(".logo"); if (!el.offsetWidth) return;
  const tall = el.offsetHeight, n = Math.round(el.offsetWidth / (lavish() ? 44 : 88)), up = clamp((clock - opened) / 50, 0, 1); ctx.globalCompositeOperation = "lighter";
  for (const [row, base, size, a] of [[0, 0.52, 0.17, 0.8], [1, 0.98, 0.2, 0.9]]) for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; if (row && k < 0.42) continue; flame(ctx, el.offsetLeft + k * el.offsetWidth, el.offsetTop + tall * base, tall * (size + (i * 7 % 5) * 0.02), { seed: i * 3 + row * 5, time: clock, alpha: up * a, tall: 0.9 + 0.3 * (i * 3 % 4) / 4 }); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
function drawMenus(alpha) {
  if (screen === "gate") return;
  if (screen === "place") { world3d.render(cam, clock, { dim: 0.12, fill: 1.1 }); ctx.save(); world(); drawBits(); ctx.restore(); return; }
  if (screen === "select") {
    world3d.render(cam, clock, { dim: 0.4, fill: 1.15 }); ctx.save(); world(); drawBits(); ctx.restore();
    if (pick.mode === "online" || pick.turn >= 1) drawVs(W / 2, 250 + OY, 1, 130);
    return;
  }
  if (hero.fight) inShow(hero.fight, () => drawFight(game.s, alpha));
  else world3d.render(cam, clock, { dim: 0.3 });
  if (hero.veil > 0) { ctx.globalAlpha = hero.veil; ctx.fillStyle = "#080405"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if ($("help").hidden) logoFire();
}

// From the opening screen into the game. Browsers only allow sound, and a full screen, after a press like this one.
const wantsFull = () => { try { return localStorage.getItem("full") === "on"; } catch { return false; } };
const isFull = () => !!document.fullscreenElement;
async function goFull() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    if (thumbs.on) await screenTurn(); else if (navigator.keyboard && navigator.keyboard.lock) await navigator.keyboard.lock(["Escape"]); // Esc goes on pausing the game; holding it leaves the full screen
  } catch { /* an iPhone, or not allowed here: the game fills the window instead, and turns itself on a phone */ }
}
const screenTurn = () => window.screen.orientation.lock("landscape");
function showFull() {
  const box = $("full"), full = isFull(), hide = screen === null || screen === "gate" || !document.fullscreenEnabled || !$("help").hidden;
  if (box.hidden !== hide) box.hidden = hide;
  box.classList.toggle("low", !!game); // the health bars are up there
  const text = full ? "Leave full screen" : "Full screen", label = box.lastElementChild; if (label.textContent !== text) { label.textContent = text; box.classList.toggle("on", full); }
}
$("full").addEventListener("click", () => { const on = !isFull(); try { localStorage.setItem("full", on ? "on" : "off"); } catch { /* not remembered */ } if (on) goFull(); else document.exitFullscreen(); $("full").blur(); });
document.addEventListener("fullscreenchange", () => { fit(); if (!isFull()) ACTIONS.pause(); }); // nobody should be hit while the picture changes size
// The very first press only wakes the sound. The opening waits for the music (3 seconds at most), so both begin together.
// Where the browser lets a page play sound by itself, nobody has to press anything.
let pressedAt = 0, opened = 0;
function start() {
  if (screen !== "gate" || pressedAt) return;
  pressedAt = clock || 1; $("gate").classList.add("wait"); if (thumbs.on || wantsFull()) goFull();
}
function watchGate() {
  const { ctx, songs } = audio, ready = ctx && ctx.state === "running" && songs && songs.temple;
  if (ready || pressedAt && clock - pressedAt > 180) openGame();
}
function openGame() {
  opened = clock; hero.fight = null; hero.veil = 1; show("title");
  if (audio.ctx) audio.mix(0.3);
  audio.play("gong", { vary: 0 }); audio.play("thump", { rate: 0.7, delay: 0.1 });
  if (params.get("room")) enter(); // came with an invite: straight to the friend
}
$("gate").addEventListener("click", start);
function enter() {
  if (screen !== "title") return;
  audio.play("gong", { vary: 0 }); show("menu");
  if ((thumbs.on || wantsFull()) && !isFull()) goFull();
  const code = params.get("room"); if (code) { $("codeInput").value = code.slice(0, 4).toUpperCase(); joinRoom($("codeInput").value); }
}

// ----- Buttons and keys -----
function askAgain(wish) { game.wish = wish; showSeries(); send("rematch", wish); }
const ACTIONS = {
  quick() { if (connect()) { showWait("Looking for an opponent", "", "Connecting"); send("quick"); } },
  create() { if (connect()) { showWait("Making your room", "", "Connecting"); send("create"); } },
  room() { notice(""); show("room"); $("codeInput").focus(); },
  menu() { backToMenu(""); },
  ai() { openSelect("ai"); },
  local() { openSelect("local"); },
  placeGo() { takePlace(); },
  placeBack() { if (pick.mode === "online") quit(); else if (!pick.going) openSelect(pick.mode); },
  lock() { if (pick.turn < 2) choose(pick.chars[mySlot()], true); },
  enter,
  help() { $("help").hidden = false; },
  closeHelp() { $("help").hidden = true; },
  pause() {
    if (!game || screen !== null || game.hold) return;
    if (game.mode === "online" && game.pauses) send("pause", true);
    openPause();
  },
  resume() {
    if (game.hold) { if (game.hold.by === game.me) send("pause", false); return; } // the server starts the countdown for both
    paused = false; show(null);
  },
  quit,
  rematch() {
    if (game.mode === "online") return askAgain("again");
    newFight(game.mode, game.s.f.map(f => f.char), { arena: game.arena, quick: true, ai: game.ai && [null, Sim.createAI(level)], label: game.label });
    show(null);
  },
  change() { if (game.mode === "online") askAgain("change"); else openSelect(game.mode); },
};
/*
 * Everything you click answers with a sound and a strike of the blade: a red cut, a ring and a few embers.
 * Only transforms and opacity move, so it costs next to nothing on Graphics: Low.
 */
const strikes = $("strikes");
function sparkAt(x, y, big) {
  const el = document.createElement("div"), turn = Math.random() * 360; el.className = big ? "strike" : "strike small";
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  ownHTML(el, '<b></b><i class="ring"></i>' + (calm ? "" : Array.from({ length: big ? 8 : 4 }, (_, i, n = big ? 8 : 4) => `<i class="ember" style="--a:${turn + i * 360 / n + Math.random() * 24}deg;--d:${34 + Math.random() * 40}px"></i>`).join("")));
  strikes.append(el); setTimeout(() => el.remove(), 480);
  while (strikes.children.length > 5) strikes.firstChild.remove();
}
document.addEventListener("click", e => {
  if (!e.target.closest || (game && screen === null)) return; // not during a fight
  const on = e.target.closest("button:not(:disabled), input"), box = (on || document.body).getBoundingClientRect();
  if (e.detail || !on) sparkAt(e.clientX, e.clientY, on); else sparkAt(box.left + box.width / 2, box.top + box.height / 2, true); // pressed with the keyboard
  if (!on || on.tagName === "INPUT") audio.play("tick", { volume: 1.6 });
  else if (!calm) on.animate([{ scale: 0.93, filter: "brightness(1.9)" }, { scale: 1.03, filter: "brightness(1.2)", offset: 0.55 }, { scale: 1, filter: "none" }], 230);
}, true);

// Every button has its own sound too. Choosing a fighter has a heavier one.
const button = e => e.target.closest && e.target.closest("button:not(.card):not(:disabled)");
document.addEventListener("click", e => { const b = button(e); if (!b) return;
  const act = b.dataset.act;
  if (/^(ai|local|quick|create|rematch|change)$/.test(act)) audio.play("gong", { vary: 0 }); // on the way to a fight
  audio.play(/^(menu|quit|closeHelp|resume)$/.test(act) ? "back" : "click");
}, true);
document.addEventListener("pointerover", e => { const b = button(e); if (b && !b.contains(e.relatedTarget)) audio.play("tick"); });
function setSound(on) {
  audio.mute(!on);
  if (!on) announcer.stop();
  document.querySelectorAll("[data-sound]").forEach(b => chosen(b, (b.dataset.sound === "on") === on));
}
// Says so on every screen when there is no sound, and moves the meter beside the sound setting
function watchSound() {
  const state = audio.check(), box = $("silent"), hide = state === "on" || screen === "gate" || screen === "title" || state === "blocked" && !audio.pressed;
  if (box.hidden !== hide) box.hidden = hide;
  const text = state === "off" ? (thumbs.on ? "Sound is off. Tap to turn it on" : "Sound is off. Press M to turn it on") : "Your browser stopped the sound. Click here"; if (!hide && box.textContent !== text) box.textContent = text;
  box.classList.toggle("low", screen === null);
  if (screen === "menu" || screen === "pause") { const lit = Math.ceil(5 * clamp(audio.level * 3, 0, 1) ** 0.5 - 0.35); document.querySelectorAll(".meter b").forEach((b, i) => b.classList.toggle("lit", i % 5 < lit)); }
}
$("silent").addEventListener("click", () => { setSound(true); audio.play("click"); });
document.addEventListener("click", e => { const b = e.target.closest("[data-sound]"); if (b) { setSound(b.dataset.sound === "on"); audio.play("click"); } });
$("title").addEventListener("click", enter); // anywhere on it
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]");
  if (b) return ACTIONS[b.dataset.act]();
  const l = e.target.closest("[data-level]");
  if (l) { level = Number(l.dataset.level); document.querySelectorAll("[data-level]").forEach(x => chosen(x, x === l)); }
});
function joinRoom(code) {
  code = code.trim().toUpperCase();
  if (code.length !== 4) return notice("Room codes have 4 letters or numbers.");
  if (connect()) { showWait("Joining room " + code, "", "Connecting"); send("join", code); }
}
$("joinForm").addEventListener("submit", e => { e.preventDefault(); joinRoom($("codeInput").value); });
$("copyLink").addEventListener("click", async () => {
  const link = `${location.origin}/?room=${net.room.code}`;
  try { await navigator.clipboard.writeText(link); $("copyLink").textContent = "Link copied"; }
  catch { $("waitText").textContent = link; } // copying is blocked on plain http, so show it instead
});

function onKey(e) {
  if (screen === "gate") { if (!/^(Escape|Shift|Control|Alt|Meta|F\d|Tab|Caps)/.test(e.code)) { e.preventDefault && e.preventDefault(); start(); } return; }
  if (screen === "title") { if (!/^(Shift|Control|Alt|Meta|F\d|Tab|Caps)/.test(e.code)) { e.preventDefault && e.preventDefault(); enter(); } return; }
  if (e.code === "KeyM") setSound(audio.muted);
  if (e.code === "KeyB" && params.has("debug")) showBoxes = !showBoxes; // the hit areas, only for working on the game: add ?debug to the address
  if (e.code === "KeyP") { showSpeed = !showSpeed; $("speed").hidden = !showSpeed; }
  if (e.code === "Escape") {
    if (!$("help").hidden) return ACTIONS.closeHelp();
    if (screen === null) ACTIONS.pause();
    else if (screen === "pause") ACTIONS.resume();
    else if (screen === "place") ACTIONS.placeBack();
    else if (screen === "wait" || screen === "select" || screen === "room") quit();
    return;
  }
  if (["menu", "result", "pause"].includes(screen) && ["ArrowUp", "ArrowDown", "KeyW", "KeyS"].includes(e.code) && $("help").hidden) {
    const list = [...$(screen).querySelectorAll("button")].filter(b => !b.disabled && b.offsetWidth), i = list.indexOf(document.activeElement), d = e.code === "ArrowUp" || e.code === "KeyW" ? -1 : 1;
    list[(i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length)].focus();
  }
  if (screen === "place" && $("help").hidden && !e.repeat) {
    const step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code];
    if (step) setPlace((pick.arena + step + ARENAS.length) % ARENAS.length);
    else if (["Enter", "KeyF", "KeyK"].includes(e.code)) { e.preventDefault(); takePlace(); }
    return;
  }
  if (screen === "select" && $("help").hidden) {
    const now = pick.chars[mySlot()];
    const across = Math.ceil(CHARS.length / 2), row = Math.floor(now / across) * across, wide = Math.min(across, CHARS.length - row), at = now - row, left = row + (at + wide - 1) % wide, right = row + (at + 1) % wide, other = row ? at : Math.min(now + across, CHARS.length - 1);
    const go = { ArrowLeft: left, KeyA: left, ArrowRight: right, KeyD: right, ArrowUp: other, KeyW: other, ArrowDown: other, KeyS: other }[e.code];
    if (pick.turn > 1) return;
    if (go !== undefined) choose(go, false);
    else if (["Enter", "KeyF", "KeyK"].includes(e.code)) { e.preventDefault(); choose(now, true); }
  }
}

// ===== 15. Loop =============================================================

function tick() {
  clock++;
  readStart(); updatePause(); if (clock % 8 === 0) { watchSound(); showFull(); if ($("stage").dataset.place !== world3d.where) $("stage").dataset.place = world3d.where; }
  const frozen = game && (game.hold || paused && game.mode !== "online"), fighting = !!game && screen === null;
  audio.setMood(document.hidden ? "away" : fighting && !frozen ? "fight" : "menu");
  if ($("pauseButton").hidden === (fighting && !frozen)) $("pauseButton").hidden = !(fighting && !frozen);
  if (game && !frozen) {
    tickFight();
    const s = game.s;
    hearRushes(s); callLines(game.auth || s);
    playEntrance(s); playFinisher(s);
    for (let i = 0; i < 2; i++) { updateView(views[i], views[i].stand || s.f[i], s.freeze > 0, views[i].scene); if (views[i].away) views[i].hidden = true; views[i].ox *= 0.82; views[i].oy *= 0.82; }
    updateCamera(s); swing(s); updateHud(s); if (!landing(s) && !(bracing(s) > 0 && clock % 3)) updateEffects(); // sparks and stones slow down with the scene
    if (koFlash > 0) koFlash--;
  } else if (!game) updateMenus();
  if (thumbs.on) {
    const f = game && game.s.f[game.me || 0], s = game && game.s, up = fighting && !frozen && s.phase !== "over" && s.phase !== "finisher" && !inVersus(s) && Sim.entranceOf(s) < 0 && $("help").hidden;
    thumbs.show(!!up, up ? (s.phase === "finish" ? Number(s.winner === (game.me || 0)) : Math.min(1, f.meter / Sim.SPECIAL_COST)) : 0, up ? clamp(1 - f.heat / CHARS[f.char].fire.cool, 0, 1) : 0, up ? [LOOKS[f.char].card, OWN_FIRE[f.char] ? OWN_FIRE[f.char][1] : "#f0641e"] : null);
  }
  tapped.clear();
}

let lastTime = performance.now(), owed = 0, crashes = 0;
function frame(now) {
  requestAnimationFrame(frame); // asked for first, so one bad picture can never stop the game
  owed += Math.min(now - lastTime, 100) * (game && game.speed || 1);
  lastTime = now;
  try {
    while (owed >= TICK) { tick(); owed -= TICK; }
    render(owed / TICK);
  } catch (e) {
    owed = 0; ctx = fxCtx; hudKey = "";
    if (crashes++ < 5) console.error(e);
  }
  const q = world3d.quality; world3d.pace(now);
  if ((q < 0.8) !== (world3d.quality < 0.8)) fit();
  if (showSpeed && clock % 20 === 0) $("speed").textContent = `${Math.round(world3d.fps)} pictures a second, detail ${Math.round(world3d.quality * 100)}%, ${world3d.card}`;
}
function render(alpha) {
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (game) { drawFight(game.s, paused || game.hold ? 1 : alpha); drawHud(game.s, game.auth || game.s); }
  else { drawMenus(alpha); drawHud(null); }
}
let showSpeed = false;

// ----- Graphics setting -----
function setGraphics(mode) {
  try { localStorage.setItem("graphics", mode); } catch { /* not remembered, still works */ }
  world3d.setMode(mode); fit();
  document.querySelectorAll("[data-graphics]").forEach(b => chosen(b, b.dataset.graphics === mode));
}
document.addEventListener("click", e => { const b = e.target.closest("[data-graphics]"); if (b) setGraphics(b.dataset.graphics); });
setGraphics(world3d.mode); setSound(true);
world3d.calm = calm;
world3d.onStrike = () => { if (game && !paused && screen === null) audio.play("thunder", { volume: 0.32, rate: 0.75, delay: 0.5 }); }; // far away
world3d.onLost = lost => { $("loading").textContent = "Restarting the graphics"; $("loading").hidden = !lost; };

world3d.onProgress = p => { $("progress").style.width = `${p * 100}%`; if (p >= 1) $("progress").hidden = true; };
world3d.begin(CHARS.map(c => c.id), hero.list[hero.n]);
show("gate");
requestAnimationFrame(frame);
