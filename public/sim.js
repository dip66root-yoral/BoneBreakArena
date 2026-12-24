/*
 * sim.js: the fight itself, with no drawing, sound, keyboard or network code.
 *
 * The browser and the Node server both run this exact file. The server's copy is
 * the truth; each browser runs its own copy a few frames ahead so your own moves
 * feel instant. step(state, inputP1, inputP2) advances the fight by 1/60 second.
 *
 * Coordinates: x runs 0..WORLD_W, y is the feet, 0 is the floor, negative is up.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Sim = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const WORLD_W = 1600, GRAVITY = 0.85, MAX_GAP = 1060, WALL = 50;
  const ROUND_SECONDS = 60, WINS_NEEDED = 2, MAX_ROUNDS = 5;
  const SPECIAL_COST = 50, MAX_METER = 100, MAX_GUARD = 100;
  const BOLT_DELAY = 26, BOLT_HALF = 50, BOLT_LOCK = 16; // warning time before lightning lands
  const RIFT_DELAY = 48, RIFT_PULL = 3.4, RIFT_REACH = 430; // how long a rift pulls before it falls in on itself, how hard, and from how far
  const BEAM_LOCK = 32, BEAM_DELAY = 42, BEAM_CHASE = 6.4, BEAM_HALF = 64; // the seal follows the other fighter until it locks; the light comes down a moment later
  const INTRO_TICKS = 78, VERSUS_TICKS = 96, ENTRANCE_TICKS = 360, KO_SLOW_TICKS = 100, KO_TICKS = 200, SLOW_MO = 0.25;
  // The blow that would win the match leaves the loser swaying: the winner has FINISH_WAIT frames to press special, and
  // then the finishing move plays (FINISHER_TICKS). The two stand FINISH_MARK to each side of the middle for it.
  const FINISH_WAIT = 240, FINISHER_TICKS = 360, FINISH_MARK = 75;
  const DASH_TICKS = 20, TAP_TICKS = 14; // how long a dodge or dash lasts, and how quickly the second tap must follow

  // One input is a small number: each button is one bit.
  const IN = { LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8, LIGHT: 16, HEAVY: 32, SPECIAL: 64, FIRE: 128 };
  const ATTACK_BITS = IN.LIGHT | IN.HEAVY | IN.SPECIAL | IN.FIRE;

  /*
   * Moves. startup/active/recover are in frames (60 = one second).
   * rank: a move that touches the opponent can be cancelled into a higher rank,
   *       which is how combos work: light > light > light > heavy > heavy > special.
   * y0/y1: how high the hitbox starts and ends above the feet.
   * shot: throws something that flies on by itself. burn: sets them alight, which is only for show.
   * open: this special can be stopped by a hit while it is still coming.
   * lunge: how fast the fighter drives forward, during the last `glide` frames before the strike.
   */
  const BASE = {
    l1:     { startup: 5,  active: 3, recover: 9,  dmg: 40,  stun: 15, block: 11, kb: 4,  stop: 4,  rank: 1, y0: 85,  y1: 140 },
    l2:     { startup: 6,  active: 3, recover: 11, dmg: 48,  stun: 17, block: 12, kb: 5,  stop: 5,  rank: 2, y0: 75,  y1: 145 },
    l3:     { startup: 8,  active: 4, recover: 14, dmg: 55,  stun: 21, block: 13, kb: 5,  stop: 6,  rank: 3, y0: 60,  y1: 165, lunge: 6 },
    low:    { startup: 6,  active: 3, recover: 11, dmg: 38,  stun: 15, block: 11, kb: 4,  stop: 4,  rank: 1, y0: 5,   y1: 50 },
    step:   { startup: 9,  active: 4, recover: 13, dmg: 46,  stun: 18, block: 11, kb: 4,  stop: 5,  rank: 1, y0: 65,  y1: 145, lunge: 9, glide: 7 },
    heavy:  { startup: 13, active: 4, recover: 20, dmg: 100, stun: 26, block: 17, kb: 9,  stop: 11, rank: 4, y0: 40,  y1: 160, heavy: true, lunge: 6 },
    heavy2: { startup: 13, active: 5, recover: 25, dmg: 88,  stun: 32, block: 18, kb: 9,  stop: 13, rank: 5, y0: 20,  y1: 210, heavy: true, lunge: 11, glide: 8, lift: 10 },
    long:   { startup: 19, active: 5, recover: 23, dmg: 98,  stun: 26, block: 17, kb: 13, stop: 12, rank: 4, y0: 35,  y1: 165, heavy: true, lunge: 15, glide: 10 },
    launch: { startup: 9,  active: 5, recover: 23, dmg: 80,  stun: 30, block: 15, kb: 3,  stop: 10, rank: 4, y0: 40,  y1: 215, heavy: true, lift: 16 },
    fire:   { startup: 15, active: 1, recover: 21, dmg: 70,  stun: 22, block: 14, kb: 7,  stop: 7,  rank: 5, y0: 0,   y1: 0, heavy: true, shot: "flame", burn: true },
    airL:   { startup: 5,  active: 7, recover: 8,  dmg: 45,  stun: 17, block: 11, kb: 4,  stop: 4,  rank: 1, y0: 5,   y1: 105, air: true },
    airH:   { startup: 8,  active: 7, recover: 12, dmg: 88,  stun: 22, block: 16, kb: 9,  stop: 10, rank: 4, y0: -15, y1: 125, heavy: true, air: true },
  };

  /*
   * Fire is the long-range attack everyone has. It costs no meter, but the hands have to heat up again first:
   * speed: how far it flies per frame, size: half its width, cool: frames until the next one, dmg: compared to the others.
   */
  const FIRE = {
    jinzo: { speed: 14 }, morwen: { speed: 13, dmg: 1.1, cool: 125 }, magnarr: { speed: 10.5, size: 38, dmg: 1.12, cool: 180 }, nyx: { speed: 17, size: 21, dmg: 0.9 }, skade: { speed: 13 },
    motley: { speed: 13.5 }, adisa: { speed: 15 }, brakka: { speed: 11.5, size: 34, dmg: 1.05, cool: 160 }, corvin: { speed: 12.5 }, suri: { speed: 15, size: 32, dmg: 1.08, cool: 115 },
    thor: { speed: 16, size: 28, dmg: 1.04, cool: 150 }, winter: { speed: 13, size: 25 }, void: { speed: 12, size: 29, dmg: 1.05, cool: 150 }, starx: { speed: 15.5, size: 30, dmg: 1.04, cool: 130 },
  };
  // reach = how far each hitbox extends from the fighter's middle.
  const CHARS = [
    {
      id: "jinzo", name: "Jinzo", title: "Cyber-Ronin", style: "sword", hw: 26, h: 172, hp: 1000,
      speed: 5.4, jump: 17, power: 1, tempo: 1, stats: { speed: 3, power: 3, range: 3 },
      arm: "Katana", special: "Katana Slash Dash", specialInfo: "Cuts straight through the opponent",
      reach: { l1: 124, l2: 124, low: 118, heavy: 146, launch: 108, airL: 108, airH: 124 },
      sp: { startup: 9, active: 13, recover: 20, dmg: 168, stun: 34, block: 20, kb: 7, lift: 11, stop: 13, x1: 105, y0: 20, y1: 150, dash: 24 },
    },
    {
      id: "morwen", name: "Morwen", title: "Shadow Alchemist", style: "cast", hw: 26, h: 174, hp: 960,
      speed: 4.6, jump: 16.5, power: 0.94, tempo: 1.1, stats: { speed: 2, power: 2, range: 5 },
      arm: "Reaper's scythe", special: "Umbral Orb", specialInfo: "Dark projectile that crosses the arena",
      reach: { l1: 146, l2: 148, low: 150, heavy: 174, launch: 120, airL: 124, airH: 138 },
      sp: { startup: 14, active: 1, recover: 24, dmg: 158, stun: 32, block: 20, kb: 9, lift: 9, stop: 12, x1: 0, y0: 0, y1: 0, shot: "orb" },
    },
    {
      id: "magnarr", name: "Magnarr", title: "Lava Golem", style: "fist", hw: 44, h: 192, hp: 1100,
      speed: 3.6, jump: 15.5, power: 1.2, tempo: 1.22, stats: { speed: 1, power: 5, range: 4 },
      arm: "Magma hammer", special: "Magma Slam", specialInfo: "Armored slam, shockwave both ways. Jump it!",
      reach: { l1: 132, l2: 134, low: 124, heavy: 160, launch: 124, airL: 114, airH: 128 },
      sp: { startup: 21, active: 3, recover: 26, dmg: 142, stun: 36, block: 22, kb: 6, lift: 14, stop: 14, x1: 0, y0: 0, y1: 0, shot: "wave", armor: true },
    },
    {
      id: "nyx", name: "Nyx", title: "Void Acrobat", style: "kick", hw: 22, h: 160, hp: 925,
      speed: 7, jump: 18, power: 0.94, tempo: 0.88, stats: { speed: 5, power: 2, range: 2 },
      arm: "Twin moon blades", special: "Blink Strike", specialInfo: "Vanishes, then strikes from behind",
      reach: { l1: 112, l2: 116, low: 114, heavy: 134, launch: 104, airL: 104, airH: 114 },
      sp: { startup: 20, active: 5, recover: 19, dmg: 178, stun: 32, block: 19, kb: 9, lift: 9, stop: 12, x1: 100, y0: 30, y1: 140, blink: true },
    },
    {
      id: "skade", name: "Skade", title: "Frost Huntress", style: "sword", hw: 26, h: 172, hp: 940,
      speed: 4.9, jump: 17, power: 1.05, tempo: 1.04, stats: { speed: 3, power: 3, range: 4 },
      arm: "Ice blade", special: "Winter's Breath", specialInfo: "Slow frost cloud that freezes them solid",
      reach: { l1: 134, l2: 130, low: 122, heavy: 154, launch: 110, airL: 110, airH: 126 },
      sp: { startup: 15, active: 1, recover: 24, dmg: 72, stun: 30, block: 20, kb: 2, stop: 10, x1: 0, y0: 0, y1: 0, shot: "frost", freeze: 80 },
    },
    {
      id: "motley", name: "Motley", title: "Gallows Jester", style: "kick", hw: 24, h: 170, hp: 1000,
      speed: 5.9, jump: 18, power: 0.96, tempo: 0.95, stats: { speed: 4, power: 3, range: 3 },
      arm: "Jester's mace", special: "Last Laugh", specialInfo: "Lobs a powder bomb that blasts them skyward",
      reach: { l1: 124, l2: 120, low: 118, heavy: 140, launch: 106, airL: 106, airH: 118 },
      sp: { startup: 13, active: 1, recover: 20, dmg: 160, stun: 34, block: 20, kb: 5, lift: 15, stop: 13, x1: 0, y0: 0, y1: 0, shot: "bomb" },
    },
    {
      id: "adisa", name: "Adisa", title: "Storm Drummer", style: "fist", hw: 30, h: 176, hp: 1020,
      speed: 5, jump: 17, power: 1.03, tempo: 1.04, stats: { speed: 3, power: 4, range: 3 },
      arm: "Storm beaters", special: "Thunder Call", specialInfo: "Lightning falls where they stand. Keep moving!",
      reach: { l1: 118, l2: 122, low: 118, heavy: 142, launch: 114, airL: 110, airH: 122 },
      sp: { startup: 14, active: 1, recover: 24, dmg: 163, stun: 34, block: 20, kb: 3, lift: 12, stop: 14, x1: 0, y0: 0, y1: 0, shot: "bolt" },
    },
    {
      id: "brakka", name: "Brakka", title: "Iron Ox", style: "fist", hw: 40, h: 188, hp: 1100,
      speed: 4.4, jump: 15.5, power: 1.2, tempo: 1.12, stats: { speed: 2, power: 5, range: 4 },
      arm: "Double axe", special: "Stampede", specialInfo: "Armored charge that shrugs off a hit",
      reach: { l1: 122, l2: 126, low: 120, heavy: 162, launch: 118, airL: 112, airH: 126 },
      sp: { startup: 16, active: 20, recover: 24, dmg: 182, stun: 36, block: 22, kb: 11, lift: 12, stop: 15, x1: 74, y0: 20, y1: 150, dash: 15, ram: true, armor: true },
    },
    {
      id: "corvin", name: "Dr. Corvin", title: "Plague Doctor", style: "sword", hw: 26, h: 176, hp: 860,
      speed: 4.7, jump: 16.5, power: 0.95, tempo: 1.02, stats: { speed: 2, power: 2, range: 5 },
      arm: "Needle cane", special: "Black Miasma", specialInfo: "Leaves a poison cloud that blocks the way",
      reach: { l1: 124, l2: 128, low: 122, heavy: 160, launch: 112, airL: 114, airH: 126 },
      sp: { startup: 14, active: 1, recover: 21, dmg: 152, stun: 32, block: 20, kb: 6, lift: 9, stop: 10, x1: 0, y0: 0, y1: 0, shot: "cloud" },
    },
    {
      id: "suri", name: "Suri", title: "Flame Dancer", style: "kick", hw: 24, h: 166, hp: 1040,
      speed: 6.2, jump: 18, power: 1.03, tempo: 0.94, stats: { speed: 4, power: 3, range: 4 },
      arm: "Burning staff", special: "Rising Pyre", specialInfo: "Spinning column of fire that beats jumps",
      reach: { l1: 122, l2: 126, low: 122, heavy: 146, launch: 126, airL: 112, airH: 126 },
      sp: { startup: 6, active: 16, recover: 26, dmg: 173, stun: 34, block: 19, kb: 6, lift: 14, stop: 13, x1: 92, x0: -40, y0: 10, y1: 190, rise: 11 },
    },
    {
      id: "thor", name: "Thor", title: "God of Thunder", style: "fist", hw: 34, h: 184, hp: 1040,
      speed: 4.7, jump: 16.5, power: 1.12, tempo: 1.09, stats: { speed: 2, power: 5, range: 4 },
      arm: "Storm axe", special: "Wrath of the Sky", specialInfo: "Lightning marches across the arena",
      reach: { l1: 126, l2: 130, low: 134, heavy: 166, launch: 118, airL: 114, airH: 130 },
      sp: { startup: 18, active: 2, recover: 25, dmg: 155, stun: 36, block: 21, kb: 6, lift: 13, stop: 14, x1: 0, y0: 0, y1: 0, shot: "storm" },
    },
    {
      id: "winter", name: "Captain Winter", title: "Keeper of the Gate", style: "fist", hw: 30, h: 178, hp: 950,
      speed: 4.7, jump: 16.5, power: 0.98, tempo: 1.05, stats: { speed: 3, power: 3, range: 4 },
      arm: "Shield and thunder hammer", special: "Homeward Shield", specialInfo: "Flies out, breaks any fire, and comes back",
      reach: { l1: 118, l2: 122, low: 116, heavy: 146, launch: 112, airL: 110, airH: 124 },
      sp: { startup: 14, active: 1, recover: 22, dmg: 142, stun: 33, block: 20, kb: 7, lift: 10, stop: 13, x1: 0, y0: 0, y1: 0, shot: "shield" },
    },
    {
      id: "void", name: "Void", title: "The Empty Crown", style: "sword", hw: 28, h: 184, hp: 900,
      speed: 4.7, jump: 17, power: 1.04, tempo: 1.08, stats: { speed: 3, power: 4, range: 4 },
      arm: "Shattered sword", special: "Event Horizon", specialInfo: "Opens a hole that drags them in. Block or run!",
      reach: { l1: 124, l2: 132, low: 142, heavy: 172, launch: 114, airL: 114, airH: 130 },
      sp: { startup: 16, active: 1, recover: 24, dmg: 160, stun: 35, block: 21, kb: 4, lift: 14, stop: 14, x1: 0, y0: 0, y1: 0, shot: "rift" },
    },
    {
      id: "starx", name: "Star X", title: "Mage from Beyond", style: "cast", hw: 25, h: 182, hp: 890,
      speed: 5.1, jump: 17.5, power: 0.95, tempo: 1.03, stats: { speed: 3, power: 3, range: 5 },
      arm: "Star staff", special: "Starlift", specialInfo: "A seal hunts them, then a beam lifts them. Block or dodge!",
      reach: { l1: 138, l2: 142, low: 134, heavy: 170, launch: 124, airL: 126, airH: 140 },
      sp: { startup: 13, active: 1, recover: 24, dmg: 155, stun: 34, block: 20, kb: 3, lift: 17, stop: 13, x1: 0, y0: 0, y1: 0, shot: "beam", open: true },
    },
  ];
  // Work out each fighter's final move list from the base moves and their stats.
  for (const c of CHARS) {
    const r = c.reach; // the newer moves reach a little past the ones they grow out of
    c.fire = { size: 26, dmg: 1, cool: 145, ...FIRE[c.id] };
    r.l3 = r.l2 + 8; r.step = r.l2 + 14; r.heavy2 = r.heavy + 6; r.long = r.heavy + 14;
    c.moves = {};
    for (const k in BASE) {
      const m = { ...BASE[k], x0: 0, x1: c.reach[k] };
      m.startup = Math.max(4, Math.round(m.startup * c.tempo));
      m.dmg = Math.round(m.dmg * c.power * (k === "fire" ? c.fire.dmg : 1));
      if (m.shot) m.x1 = 0;
      c.moves[k] = m;
    }
    c.moves.special = { rank: 6, heavy: true, special: true, x0: 0, ...c.sp };
  }

  function makeFighter(char, x, face) {
    return {
      char, x, y: 0, vx: 0, vy: 0, face, st: "idle", t: 0, move: "", seq: 0,
      contact: 0,            // this move so far: 0 touched nothing, 1 hit, 2 was blocked
      hp: CHARS[char].hp, meter: 0, heat: 0, // heat: frames until fire can be thrown again
      guard: MAX_GUARD, stun: 0, inv: 0,
      combo: 0, comboDmg: 0, // hits taken in the current combo
      launched: false, aired: false, fired: false,
      prev: 0, buf: 0, bufT: 0, wins: 0,
      tap: 0, tapT: 0, wish: 0, wishT: 0, dash: 0, // tapping a direction twice: 1 dashes in, -1 dodges back
    };
  }

  // quick: a rematch, which goes from the versus screen straight to round one
  function createMatch(charA, charB, quick = false) {
    return {
      quick, finished: false, // finished: the round ended with a finishing move
      frame: 0, phase: "intro", pt: 0, round: 1, time: ROUND_SECONDS * 60,
      freeze: 0, winner: -1, matchWinner: -1, nextId: 1, shots: [],
      f: [makeFighter(charA, WORLD_W / 2 - 210, 1), makeFighter(charB, WORLD_W / 2 + 210, -1)],
    };
  }

  function clone(s) {
    return { ...s, f: [{ ...s.f[0] }, { ...s.f[1] }], shots: s.shots.map(p => ({ ...p })) };
  }

  const isFree = f => f.st === "idle" || f.st === "walk" || f.st === "crouch";
  const inAir = f => f.y < 0;
  const isStunned = f => f.st === "hit" || f.st === "dizzy" || f.st === "frozen";
  const getMove = f => CHARS[f.char].moves[f.move];

  function setState(f, st) { f.st = st; f.t = 0; }

  // ---- Boxes -------------------------------------------------------------

  const box = (l, r, t, b) => ({ l, r, t, b });
  const overlap = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

  // Where a fighter can be hit.
  function hurtBoxes(f) {
    if (f.inv > 0 || f.st === "down" || f.st === "getup" || f.st === "ko" || f.st === "win") return [];
    const c = CHARS[f.char], m = f.st === "attack" ? getMove(f) : null;
    if (m && m.blink && f.t >= 4 && f.t < m.startup - 3) return [];
    const { x, y } = f;
    if (inAir(f)) return [box(x - c.hw, x + c.hw, y - c.h * 0.92, y - c.h * 0.12)];
    if (f.st === "crouch" || f.st === "block" || f.move === "low" && m)
      return [box(x - c.hw * 1.15, x + c.hw * 1.15, y - c.h * 0.7, y)];
    const lean = 6 * f.face;
    return [
      box(x - c.hw * 0.85 + lean, x + c.hw * 0.85 + lean, y - c.h, y - c.h * 0.45),
      box(x - c.hw * 1.15, x + c.hw * 1.15, y - c.h * 0.45, y),
    ];
  }

  // Where a fighter's attack is dangerous right now, or null.
  function hitBox(f) {
    if (f.st !== "attack") return null;
    const m = getMove(f);
    if (!m.x1 || f.t < m.startup || f.t >= m.startup + m.active) return null;
    const near = f.x + m.x0 * f.face, far = f.x + m.x1 * f.face;
    return box(Math.min(near, far), Math.max(near, far), f.y - m.y1, f.y - m.y0);
  }

  // Where a projectile is dangerous right now, or null while it is still harmless.
  function shotBox(p) {
    if (p.kind === "wave") return box(p.x - 45, p.x + 45, -78, 0);
    if (p.kind === "blast") return p.t < 7 ? box(p.x - 80, p.x + 80, -130, 0) : null;
    if (p.kind === "bolt" || p.kind === "storm") return p.t >= BOLT_DELAY && p.t < BOLT_DELAY + 5 ? box(p.x - BOLT_HALF, p.x + BOLT_HALF, -420, 0) : null;
    if (p.kind === "rift") return p.t >= RIFT_DELAY && p.t < RIFT_DELAY + 5 ? box(p.x - 82, p.x + 82, -230, 0) : null;
    if (p.kind === "beam") return p.t >= BEAM_DELAY && p.t < BEAM_DELAY + 10 ? box(p.x - BEAM_HALF, p.x + BEAM_HALF, -520, 0) : null;
    if (p.kind === "cloud") return p.t > 8 ? box(p.x - 62, p.x + 62, -105, 0) : null;
    const r = p.kind === "bomb" ? 16 : p.kind === "flame" ? CHARS[p.char].fire.size : 30;
    return box(p.x - r, p.x + r, p.y - r, p.y + r);
  }

  // Round one opens with the versus screen, then each fighter's entrance. roundCall is when "Round 1" is announced.
  const roundCall = s => (s.round > 1 ? 0 : s.quick ? VERSUS_TICKS : VERSUS_TICKS + ENTRANCE_TICKS * 2);
  // Whose entrance is on, or -1
  function entranceOf(s) {
    const t = s.pt - VERSUS_TICKS;
    return s.phase === "intro" && s.round === 1 && !s.quick && t >= 0 && t < ENTRANCE_TICKS * 2 ? Math.floor(t / ENTRANCE_TICKS) : -1;
  }

  // ---- One frame ---------------------------------------------------------

  function step(s, inputA, inputB) {
    const events = [], inputs = [inputA, inputB];
    s.frame++;
    s.pt++;

    // Remember a button press for a few frames so slightly early presses still count.
    for (let i = 0; i < 2; i++) {
      const f = s.f[i], pressed = inputs[i] & ~f.prev & ATTACK_BITS, tapped = inputs[i] & ~f.prev & (IN.LEFT | IN.RIGHT);
      if (!s.freeze) { if (f.tapT > 0) f.tapT--; if (f.wishT > 0) f.wishT--; }
      if (tapped === IN.LEFT || tapped === IN.RIGHT) {
        if (f.tapT > 0 && f.tap === tapped) { f.wish = tapped; f.wishT = 6; f.tapT = 0; }
        else { f.tap = tapped; f.tapT = TAP_TICKS; }
      }
      f.prev = inputs[i];
      if (pressed) {
        f.buf = pressed & IN.SPECIAL ? IN.SPECIAL : pressed & IN.FIRE ? IN.FIRE : pressed & IN.HEAVY ? IN.HEAVY : IN.LIGHT;
        f.bufT = 9;
      } else if (f.bufT > 0 && !s.freeze && --f.bufT === 0) f.buf = 0;
    }

    if (s.phase === "over") return events;
    if (s.phase === "intro") {
      const pressed = s.f.some(f => f.bufT === 9), who = entranceOf(s);
      for (const f of s.f) { f.t++; f.buf = f.bufT = 0; }
      if (who >= 0 && pressed) s.pt = VERSUS_TICKS + ENTRANCE_TICKS * (who + 1); // either player's attack button skips the entrance that is on
      if (s.pt >= roundCall(s) + INTRO_TICKS) {
        s.phase = "fight"; s.pt = 0; }
      return events;
    }

    // Hitstop: the whole fight holds still for a moment on impact.
    if (s.freeze > 0) { s.freeze--; return events; }

    if (s.phase === "finisher") { // all of it is acting, in finishers.js: here only the time passes
      if (s.pt >= FINISHER_TICKS) endRound(s, KO_SLOW_TICKS);
      return events;
    }
    const fighting = s.phase === "fight";
    const dt = s.phase === "ko" && s.pt < KO_SLOW_TICKS ? SLOW_MO : 1;
    const oldX = [s.f[0].x, s.f[1].x];

    for (let i = 0; i < 2; i++) updateFighter(s, i, fighting ? inputs[i] : 0, dt, events);
    keepClose(s, oldX);
    pushApart(s.f[0], s.f[1]);
    updateShots(s, dt, events);
    if (fighting) {
      resolveHits(s, events);
      s.time--;
      checkRoundEnd(s);
    } else if (s.phase === "finish") waitForFinisher(s);
    else if (s.pt >= KO_TICKS) nextRound(s);
    return events;
  }

  function updateFighter(s, i, input, dt, events) {
    const f = s.f[i], o = s.f[1 - i], c = CHARS[f.char];
    f.t += dt;
    if (f.inv > 0) f.inv -= dt;
    if (f.heat > 0) f.heat = Math.max(0, f.heat - dt);
    if (f.st !== "block" && f.guard < MAX_GUARD) f.guard = Math.min(MAX_GUARD, f.guard + 0.22 * dt);
    const dir = (input & IN.RIGHT ? 1 : 0) - (input & IN.LEFT ? 1 : 0);

    if (isFree(f)) {
      f.combo = 0; f.comboDmg = 0;
      if (o.x !== f.x) f.face = o.x > f.x ? 1 : -1;
      if (s.phase === "ko") {
        f.vx = 0;
        if (f.st !== "idle") setState(f, "idle");
        if (i === s.winner && s.pt > KO_SLOW_TICKS + 15) setState(f, "win");
      } else if (s.phase === "finish") {
        f.vx = 0;
        if (i !== s.winner) setState(f, "dizzy"); // back on their feet, but only just
        else if (f.st !== "idle") setState(f, "idle");
      } else if (tryAttack(s, i, input, events)) {
        // a move just started
      } else if (f.wishT > 0) {
        const way = f.wish === IN.RIGHT ? 1 : -1;
        f.wishT = 0; f.dash = way === f.face ? 1 : -1;
        setState(f, "dash");
        f.vx = way * (c.speed * 0.9 + 5.2);
        if (f.dash < 0) f.inv = Math.max(f.inv, 10); // a dodge slips through anything for its first moments
        events.push({ k: "dash", key: `dash:${i}:${s.frame}`, i });
      } else if (input & IN.UP) {
        setState(f, "jump");
        f.vy = -c.jump; f.vx = dir * c.speed * 1.15; f.aired = false;
        events.push({ k: "jump", key: `jump:${i}:${s.frame}`, i });
      } else if (input & IN.DOWN) {
        f.vx = 0;
        if (f.st !== "crouch") setState(f, "crouch");
      } else if (dir) {
        f.vx = dir * c.speed * (dir === f.face ? 1 : 0.78);
        if (f.st !== "walk") setState(f, "walk");
      } else {
        f.vx = 0;
        if (f.st !== "idle") setState(f, "idle");
      }
    } else if (f.st === "dash") {
      if (f.t > 10) f.vx *= 0.76;
      if (!(f.dash > 0 && f.t > 4 && tryAttack(s, i, input, events)) && f.t >= DASH_TICKS) { setState(f, "idle"); f.vx = 0; }
    } else if (f.st === "jump") {
      f.vx += dir * 0.18;
      const top = c.speed * 1.2;
      f.vx = Math.max(-top, Math.min(top, f.vx));
      if (!f.aired) tryAttack(s, i, input, events);
    } else if (f.st === "attack") {
      updateAttack(s, i, input, dt, events);
    } else if (f.st === "hit") {
      f.stun -= dt;
      if (!f.launched && !inAir(f)) {
        f.vx *= dt === 1 ? 0.86 : 0.96;
        if (f.stun <= 0) setState(f, "idle");
      }
    } else if (f.st === "block") {
      f.stun -= dt;
      f.vx *= 0.84;
      if (f.stun <= 0) setState(f, input & IN.DOWN ? "crouch" : "idle");
    } else if (f.st === "dizzy") {
      f.vx *= 0.8;
      if (f.t >= 75 && s.phase !== "finish") setState(f, "idle");
    } else if (f.st === "frozen") {
      f.vx *= 0.8;
      f.stun -= dt;
      if (f.stun <= 0) setState(f, "idle");
    } else if (f.st === "down") {
      f.vx *= 0.8;
      if (f.t >= 24) setState(f, "getup");
    } else if (f.st === "getup") {
      f.vx = 0;
      if (f.t >= 16) { setState(f, "idle"); f.inv = 10; }
    } else if (f.st === "ko" && !inAir(f)) {
      f.vx *= dt === 1 ? 0.85 : 0.96;
    }

    // Movement and gravity.
    f.x += f.vx * dt;
    if (f.y < 0 || f.vy < 0) {
      f.y += f.vy * dt;
      f.vy += GRAVITY * dt;
      if (f.y >= 0) land(f, i, s, events);
    }
    f.x = Math.max(WALL, Math.min(WORLD_W - WALL, f.x));
  }

  function land(f, i, s, events) {
    const impact = f.vy;
    f.y = 0; f.vy = 0;
    events.push({ k: "land", key: `land:${i}:${Math.floor(s.frame / 12)}`, i, hard: f.st === "hit" || f.st === "ko" });
    if (f.st === "ko") {
      if (impact > 9) { f.vy = -5; f.y = -0.01; } // one bounce
    } else if (f.st === "hit" && f.launched) {
      f.launched = false; f.combo = 0; f.comboDmg = 0;
      setState(f, "down");
    } else if (f.st === "jump" || (f.st === "attack" && getMove(f).air)) {
      f.vx = 0;
      setState(f, "idle");
    }
  }

  function tryAttack(s, i, input, events) {
    const f = s.f[i];
    if (!f.buf || s.phase !== "fight") return false;
    const current = f.st === "attack" ? getMove(f) : null;
    let name;
    if (f.buf === IN.SPECIAL) {
      if (inAir(f)) return false;
      if (f.meter < SPECIAL_COST || s.shots.some(p => p.own === i && p.kind === "shield")) { // nothing to throw until the shield is back
        f.buf = f.bufT = 0;
        events.push({ k: "nometer", key: `nometer:${i}:${s.frame}`, i });
        return false;
      }
      name = "special";
    } else if (f.buf === IN.FIRE) {
      if (inAir(f)) return false;
      if (f.heat > 0) {
        f.buf = f.bufT = 0;
        events.push({ k: "cold", key: `cold:${i}:${s.frame}`, i });
        return false;
      }
      name = "fire";
    } else if (inAir(f)) name = f.buf === IN.LIGHT ? "airL" : "airH";
    else {
      const toward = !!(input & (f.face > 0 ? IN.RIGHT : IN.LEFT)), down = !!(input & IN.DOWN);
      if (f.buf === IN.LIGHT) name = current ? (current.rank === 1 ? "l2" : "l3") : down ? "low" : toward ? "step" : "l1";
      else name = current && current.rank === 4 ? "heavy2" : down ? "launch" : toward ? "long" : "heavy";
    }

    const m = CHARS[f.char].moves[name];
    if (current && m.rank <= current.rank) return false;
    f.buf = f.bufT = 0;
    f.move = name; f.seq++; f.contact = 0; f.fired = false;
    if (!m.air) f.vx = 0; else f.aired = true;
    setState(f, "attack");
    if (m.special) {
      f.meter -= SPECIAL_COST;
      s.freeze = 24; // dramatic pause while the camera zooms in
      if (!m.open) f.inv = Math.max(f.inv, m.startup + 1); // a quick punch from close by no longer stops it
    }
    if (m.burn) f.heat = CHARS[f.char].fire.cool;
    events.push({ k: m.special ? "special" : "swing", key: `start:${i}:${f.seq}`, i, char: f.char, heavy: !!m.heavy });
    return true;
  }

  function updateAttack(s, i, input, dt, events) {
    const f = s.f[i], o = s.f[1 - i], m = getMove(f);

    // Combo cancels: only after touching the opponent.
    if (f.contact && s.phase === "fight") {
      if (tryAttack(s, i, input, events)) return;
      if (f.move === "launch" && f.contact === 1 && input & IN.UP) {
        setState(f, "jump");
        f.vy = -CHARS[f.char].jump; f.vx = f.face * 3.5; f.aired = false;
        return;
      }
    }

    const active = f.t >= m.startup && f.t < m.startup + m.active;
    if (m.ram && f.contact) f.vx *= 0.7; // a charge stops when it connects
    else if (m.dash) f.vx = active ? f.face * m.dash : f.vx * 0.6;
    else if (m.lunge) f.vx = !f.contact && f.t > m.startup - (m.glide || 5) && f.t < m.startup + 2 ? f.face * m.lunge : f.vx * 0.7;
    else if (!m.air && !m.blink && !m.rise) f.vx *= 0.7;

    if (m.shot && !f.fired && f.t >= m.startup) {
      f.fired = true;
      const add = (x, y, vx, life, dir, vy = 0, t = 0) =>
        s.shots.push({ id: s.nextId++, own: i, char: f.char, kind: m.shot, move: f.move, x, y, vx, vy, dir, life, t, seq: f.seq });
      const inside = x => Math.max(WALL, Math.min(WORLD_W - WALL, x)), dist = Math.abs(o.x - f.x), near = Math.max(80, Math.min(130, dist)); // near: where something lands that has to catch a fighter who stands close
      if (m.shot === "flame") add(f.x + f.face * 66, -104, f.face * CHARS[f.char].fire.speed, 130, f.face);
      else if (m.shot === "orb") add(f.x + f.face * 70, -100, f.face * 12, 100, f.face);
      else if (m.shot === "frost") add(f.x + f.face * 70, -95, f.face * 8.5, 80, f.face);
      else if (m.shot === "bomb") add(f.x + f.face * 40, -125, f.face * Math.max(3, Math.min(15, (dist - 40 + o.vx * f.face * 26) / 32)), 90, f.face, -9); // aimed to land near them
      else if (m.shot === "bolt") add(inside(o.x + o.vx * 6), 0, 0, BOLT_DELAY + 12, f.face); // follows them a little, see updateShots
      else if (m.shot === "storm") for (let n = 0; n < 4; n++) { const x = f.x + f.face * (near + n * 118); if (n === 0 || x > WALL && x < WORLD_W - WALL) add(inside(x), 0, 0, BOLT_DELAY + 12, f.face, 0, BOLT_DELAY - 5 - n * 11); }
      else if (m.shot === "rift") add(inside(f.x + f.face * Math.max(100, Math.min(210, dist))), -96, 0, RIFT_DELAY + 14, f.face, 0, Math.round(24 * Math.max(0, Math.min(1, (210 - dist) / 100)))); // opens on top of somebody close, and falls in sooner
      else if (m.shot === "beam") add(inside(f.x + f.face * Math.min(dist, 620)), 0, 0, BEAM_DELAY + 24, f.face);
      else if (m.shot === "shield") add(f.x + f.face * 60, -108, f.face * 20, 180, f.face);
      else if (m.shot === "cloud") add(inside(f.x + f.face * near), 0, f.face * 0.8, 140, f.face);
      else { add(f.x + 48, 0, 12, 34, 1); add(f.x - 48, 0, -12, 34, -1); }
      events.push({ k: "fire", key: `fire:${i}:${f.seq}`, i, kind: m.shot, x: f.x, y: f.y });
    }

    if (m.rise && !f.fired && f.t >= m.startup) {
      f.fired = true;
      f.vy = -m.rise; f.y = -0.01; f.vx = f.face * 4;
      events.push({ k: "fire", key: `fire:${i}:${f.seq}`, i, kind: "pyre", x: f.x, y: f.y });
    }

    if (m.blink && !f.fired && f.t >= 12) {
      // Reappear on the far side, unless the wall is in the way.
      f.fired = true;
      const from = f.x, side = o.x >= f.x ? 1 : -1;
      let x = o.x + side * 72;
      if (x < WALL || x > WORLD_W - WALL) x = o.x - side * 72;
      f.x = x; f.y = -30; f.vy = -6; f.vx = 0;
      f.face = o.x > f.x ? 1 : -1;
      events.push({ k: "blink", key: `blink:${i}:${f.seq}`, i, from, x });
    }

    if (f.t >= m.startup + m.active + m.recover) {
      if (inAir(f)) { setState(f, "jump"); f.aired = true; }
      else { setState(f, "idle"); f.vx = 0; }
    }
  }

  // Stops the fighters getting further apart than the camera can show.
  function keepClose(s, oldX) {
    const [a, b] = s.f;
    if (Math.abs(a.x - b.x) <= MAX_GAP) return;
    for (let i = 0; i < 2; i++) {
      const f = s.f[i], o = s.f[1 - i];
      if (Math.abs(f.x - o.x) > Math.abs(oldX[i] - o.x)) f.x = oldX[i];
    }
  }

  function passesThrough(f) {
    const m = f.st === "attack" ? getMove(f) : null;
    return f.st === "down" || f.st === "ko" || (m && (m.dash && !m.ram && f.t >= m.startup || m.blink));
  }

  function pushApart(a, b) {
    if (passesThrough(a) || passesThrough(b)) return;
    const ca = CHARS[a.char], cb = CHARS[b.char];
    if (a.y - ca.h * 0.8 > b.y || b.y - cb.h * 0.8 > a.y) return;
    const need = ca.hw + cb.hw + 8, gap = need - Math.abs(a.x - b.x);
    if (gap <= 0) return;
    const left = a.x < b.x || (a.x === b.x && a.face > 0) ? a : b, right = left === a ? b : a;
    const push = Math.min(gap / 2, 9);
    left.x -= push; right.x += push;
    if (left.x < WALL) { right.x += WALL - left.x; left.x = WALL; }
    if (right.x > WORLD_W - WALL) { left.x -= right.x - (WORLD_W - WALL); right.x = WORLD_W - WALL; }
  }

  const flies = p => p.kind === "shield" || p.kind === "flame" || p.kind === "orb" || p.kind === "frost" || p.kind === "bomb";

  function updateShots(s, dt, events) {
    for (const p of s.shots) {
      p.x += p.vx * dt; p.t += dt;
      if (p.kind === "bomb") { p.vy += 0.62 * dt; p.y += p.vy * dt; if (p.y >= -12) explode(s, p, events); }
      if (p.kind === "shield") { // slows down, turns round and comes home to the arm that threw it, wherever that is now
        const f = s.f[p.own], to = Math.sign(f.x - p.x) || 1;
        if (!p.home) { p.vx -= p.dir * 0.42 * dt; if (p.vx * p.dir <= 0) p.home = 1; }
        else {
          p.dir = to; p.vx = Math.max(-22, Math.min(22, p.vx + to * 0.9 * dt)); p.y += (f.y - 108 - p.y) * 0.12 * dt;
          if (Math.abs(f.x - p.x) < 36 || p.t > 170) { p.life = 0; events.push({ k: "caught", key: `caught:${p.own}:${p.seq}`, i: p.own, x: p.x }); }
        }
      }
      if (p.kind === "rift") { // drags the other fighter along the floor or through the air. Walking away is a little faster, blocking holds better
        const o = s.f[1 - p.own], gap = p.x - o.x, grip = p.t < 8 || p.t >= RIFT_DELAY || o.st === "down" || o.st === "getup" || o.st === "ko" || Math.abs(gap) > RIFT_REACH ? 0 : canBlock(o) ? 0.4 : 1;
        o.x += Math.sign(gap) * Math.min(Math.abs(gap), RIFT_PULL * grip * dt);
        if (p.t >= RIFT_DELAY && !p.lit) { p.lit = 1; events.push({ k: "burst", key: `burst:${p.own}:${p.seq}`, i: p.own, kind: "rift", x: p.x, y: -96 }); }
      }
      if (p.kind === "beam") {
        const gap = s.f[1 - p.own].x - p.x; if (p.t < BEAM_LOCK) p.x += Math.sign(gap) * Math.min(Math.abs(gap), BEAM_CHASE * dt);
        if (p.t >= BEAM_DELAY && !p.lit) { p.lit = 1; events.push({ k: "burst", key: `burst:${p.own}:${p.seq}`, i: p.own, kind: "beam", x: p.x, y: 0 }); }
      }
      if (p.kind === "bolt" && p.t < BOLT_LOCK) { const gap = s.f[1 - p.own].x - p.x; p.x += Math.sign(gap) * Math.min(Math.abs(gap), 3.4 * dt); }
      if ((p.kind === "bolt" || p.kind === "storm") && p.t >= BOLT_DELAY && !p.lit) { p.lit = 1; events.push({ k: "burst", key: `burst:${p.own}:${p.seq}${p.kind === "storm" ? `:${p.x}` : ""}`, i: p.own, kind: "bolt", x: p.x, y: 0 }); }
    }
    for (const a of s.shots) for (const b of s.shots) {
      if (a.id < b.id && a.own !== b.own && flies(a) && flies(b) && overlap(shotBox(a), shotBox(b))) {
        for (const q of [a, b]) if (q.kind !== "shield") q.life = 0; else if (a.kind === b.kind && !q.home) { q.home = 1; q.vx = -q.dir * 8; } // fire breaks on a flying shield; two shields bounce off each other
        events.push({ k: "clash", key: `clash:${a.own}:${a.seq}:${b.seq}`, x: (a.x + b.x) / 2, y: a.y });
      }
    }
    s.shots = s.shots.filter(p => p.t < p.life && p.x > -60 && p.x < WORLD_W + 60);
  }

  // A bomb turns into a short blast where it lands.
  function explode(s, p, events) {
    p.kind = "blast"; p.vx = 0; p.vy = 0; p.y = 0; p.t = 0; p.life = 16;
    events.push({ k: "burst", key: `burst:${p.own}:${p.seq}`, i: p.own, kind: "bomb", x: p.x, y: -40 });
  }

  function resolveHits(s, events) {
    // Find every hit first and apply them after, so a trade is fair to both players.
    const hits = [];
    for (let i = 0; i < 2; i++) {
      const f = s.f[i], o = s.f[1 - i], hurt = hurtBoxes(o), hb = hitBox(f);
      if (hb && !f.contact) {
        const h = hurt.find(r => overlap(hb, r));
        if (h) hits.push({ i, m: getMove(f), dir: getMove(f).dash ? f.face : o.x === f.x ? f.face : Math.sign(o.x - f.x), seq: f.seq, a: hb, b: h, guard: canBlock(o) });
      }
      for (const p of s.shots) {
        if (p.own !== i || p.life === 0 || p.spent) continue;
        const sb = shotBox(p), h = sb && hurt.find(r => overlap(sb, r));
        if (!h) continue;
        if (p.kind === "bomb") { explode(s, p, events); continue; }
        hits.push({ i, m: CHARS[p.char].moves[p.move], dir: p.dir, seq: p.seq, a: sb, b: h, guard: canBlock(o), shot: true });
        // Both halves of a shockwave count as one attack.
        for (const q of s.shots) if (q.own === i && q.seq === p.seq) { q.spent = 1; if (q.kind === "shield") { q.home = 1; q.vx = -q.dir * 8; } else if (flies(q) || q.kind === "wave") q.life = 0; }
      }
    }
    for (const h of hits) applyHit(s, h, events);
    s.shots = s.shots.filter(p => p.life > 0);
  }

  const canBlock = f => !inAir(f) && (f.st === "crouch" || f.st === "block");

  function gainMeter(f, n) { f.meter = Math.min(MAX_METER, f.meter + n); }

  function applyHit(s, h, events) {
    const f = s.f[h.i], o = s.f[1 - h.i], m = h.m, oc = CHARS[o.char];
    // The spark goes in the middle of where the two boxes overlap.
    const x = (Math.max(h.a.l, h.b.l) + Math.min(h.a.r, h.b.r)) / 2;
    const y = (Math.max(h.a.t, h.b.t) + Math.min(h.a.b, h.b.b)) / 2;
    const ev = { key: `hit:${h.i}:${h.seq}`, i: h.i, x, y, dir: h.dir, heavy: !!m.heavy, special: !!m.special, burn: !!m.burn, char: f.char };
    if (!h.shot) f.contact = h.guard ? 2 : 1;

    if (h.guard) {
      const chip = Math.min(o.hp - 1, Math.round(m.dmg * (m.special ? 0.15 : m.heavy ? 0.1 : 0)));
      o.hp -= Math.max(0, chip);
      o.guard -= m.special ? 34 : m.heavy ? 26 : 10;
      o.vx = h.dir * (m.kb * 0.8 + 2);
      if (!m.special) gainMeter(f, m.heavy ? 7 : 4);
      gainMeter(o, m.heavy ? 10 : 6);
      s.freeze = Math.max(s.freeze, Math.ceil(m.stop * 0.6));
      if (o.guard <= 0) {
        o.guard = MAX_GUARD;
        setState(o, "dizzy");
        events.push({ ...ev, k: "guardbreak" });
      } else {
        o.stun = m.block;
        setState(o, "block");
        events.push({ ...ev, k: "block" });
      }
    } else {
      const om = o.st === "attack" ? getMove(o) : null;
      const counter = !!om && o.t < om.startup;
      const armored = !!(om && om.armor && o.t < om.startup && !m.special);
      const combo = isStunned(o) ? o.combo + 1 : 1;
      const scale = Math.max(0.35, 1 - 0.11 * (combo - 1)) * (counter && !armored ? 1.15 : 1) * (armored ? 0.5 : 1);
      const dmg = Math.max(1, Math.round(m.dmg * scale));
      const dizzyHit = o.st === "dizzy" || o.st === "frozen";
      o.hp = Math.max(0, o.hp - dmg);
      if (!m.special) gainMeter(f, m.heavy ? 14 : 8);
      gainMeter(o, m.heavy ? 8 : 5);
      s.freeze = Math.max(s.freeze, m.stop);

      if (!armored || o.hp === 0) {
        o.comboDmg = (combo === 1 ? 0 : o.comboDmg) + dmg;
        o.combo = combo;
        o.stun = m.stun;
        o.face = -h.dir;
        o.vx = h.dir * m.kb;
        const air = inAir(o);
        if (m.lift) { o.vy = -(air ? m.lift * 0.6 : m.lift); o.launched = true; }
        else if (air) { o.vy = m.heavy ? -7 : -8; o.launched = true; }
        else if (m.freeze && combo === 1) { // solid ice: stuck until it melts or someone hits it
          o.stun = m.freeze; o.vx = 0;
        }
        // Long combos and heavy hits on a dizzy fighter always end in a knockdown.
        else if (combo >= 8 || (dizzyHit && m.heavy)) { o.vy = -8; o.launched = true; }
        if (o.vy < 0 && o.y === 0) o.y = -0.01;
        setState(o, m.freeze && combo === 1 && !air ? "frozen" : "hit");
      }
      // Against the wall the attacker slides back instead.
      if (!h.shot && !inAir(f) && (o.x <= WALL + 2 || o.x >= WORLD_W - WALL - 2) && !m.dash) f.vx = -h.dir * m.kb;
      events.push({ ...ev, k: "hit", dmg, combo, counter, armored });
    }

    if (o.hp <= 0) {
      o.stun = 0; o.launched = false;
      o.vx = h.dir * 8; o.vy = -12; o.y = Math.min(o.y, -0.01);
      setState(o, "ko");
      s.freeze = 20;
    }
  }

  function checkRoundEnd(s) {
    const [a, b] = s.f, timeUp = s.time <= 0;
    if (a.hp > 0 && b.hp > 0 && !timeUp) return;
    const ha = a.hp / CHARS[a.char].hp, hb = b.hp / CHARS[b.char].hp;
    s.winner = ha === hb ? -1 : ha > hb ? 0 : 1;
    s.shots = [];
    const w = s.f[s.winner], loser = s.f[1 - s.winner];
    if (w && w.wins === WINS_NEEDED - 1 && w.hp > 0 && loser.hp <= 0) { // the last blow of the match: down, up again, and at the winner's mercy
      setState(loser, "hit"); loser.launched = true;
      if (!inAir(loser)) loser.vy = -6; // a blow that leaves them on their feet still knocks them over
      s.phase = "finish"; s.pt = 0;
      return;
    }
    endRound(s, timeUp && a.hp > 0 && b.hp > 0 ? KO_SLOW_TICKS : 0); // no slow motion on time-up
  }

  function endRound(s, pt) {
    if (s.winner >= 0) s.f[s.winner].wins++;
    s.finished = s.phase === "finisher";
    s.phase = "ko"; s.pt = pt;
  }

  function waitForFinisher(s) {
    const w = s.f[s.winner], loser = s.f[1 - s.winner];
    if (loser.st !== "dizzy" || w.st !== "idle") { s.pt = 0; w.buf = 0; return; } // the clock starts once both are standing
    if (w.buf === IN.SPECIAL) {
      s.phase = "finisher"; s.pt = 0;
      w.x = WORLD_W / 2 - w.face * FINISH_MARK; loser.x = WORLD_W / 2 + w.face * FINISH_MARK; loser.face = -w.face;
      w.vx = loser.vx = 0;
      setState(loser, "ko");
    } else if (s.pt >= FINISH_WAIT) { // too late: they fall over by themselves
      setState(loser, "ko");
      loser.vx = w.face * 3; loser.vy = -4; loser.y = -0.01;
      endRound(s, 0);
    }
  }

  function nextRound(s) {
    const done = s.f.findIndex(f => f.wins >= WINS_NEEDED);
    if (done >= 0 || s.round >= MAX_ROUNDS) {
      const [a, b] = s.f;
      s.matchWinner = done >= 0 ? done : a.wins === b.wins ? -1 : a.wins > b.wins ? 0 : 1;
      s.phase = "over"; s.pt = 0;
      return;
    }
    const fresh = createMatch(s.f[0].char, s.f[1].char);
    s.f = s.f.map((f, i) => ({ ...fresh.f[i], wins: f.wins, meter: f.meter, seq: f.seq, prev: f.prev }));
    s.round++; s.phase = "intro"; s.pt = 0; s.time = ROUND_SECONDS * 60;
    s.freeze = 0; s.winner = -1; s.shots = [];
  }

  // ---- Computer opponent -------------------------------------------------
  // It plays through the same input bits as a person, so it cannot cheat.

  const AI_LEVELS = [
    { react: 24, block: 0.25, attack: 0.45, combo: 0.35, special: 0.25 },
    { react: 14, block: 0.55, attack: 0.65, combo: 0.75, special: 0.5 },
    { react: 7,  block: 0.82, attack: 0.8,  combo: 0.97, special: 0.8 },
  ];

  // How close each fighter wants to be before using their special.
  const sensible = { jinzo: 330, morwen: 900, magnarr: 420, nyx: 900, skade: 560, motley: 520, adisa: 900, brakka: 360, corvin: 260, suri: 130, thor: 560, winter: 480, void: 420, starx: 760 };

  function createAI(level) {
    const L = AI_LEVELS[level] || AI_LEVELS[1];
    let wait = 0, hold = 0, press = 0, gap = 0, script = [];
    const tap = (bits, stance = 0) => { press = bits; hold = stance; gap = 5; };
    return function think(s, me) {
      const f = s.f[me], o = s.f[1 - me], c = CHARS[f.char];
      if (s.phase === "finish" && me === s.winner) return s.pt > 50 && s.pt % 30 < 2 ? IN.SPECIAL : 0;
      if (s.phase !== "fight") { wait = hold = press = 0; script = []; return 0; }
      const toward = o.x > f.x ? IN.RIGHT : IN.LEFT, away = toward ^ 3;
      const dist = Math.abs(o.x - f.x), rnd = Math.random();

      if (script.length) return script.shift();
      if (gap > 0) gap--;
      if (f.st === "attack" && f.contact === 1 && !gap && !press && rnd < L.combo * 0.4) {
        if (f.move === "l1" || f.move === "low") tap(IN.LIGHT);
        else if (f.move === "step") tap(IN.LIGHT);
        else if (f.move === "l2") Math.random() < 0.6 ? tap(IN.LIGHT) : tap(IN.HEAVY, Math.random() < 0.5 ? IN.DOWN : 0);
        else if (f.move === "l3") tap(IN.HEAVY, Math.random() < 0.3 ? IN.DOWN : 0);
        else if (f.move === "launch") { hold = IN.UP; wait = 6; }
        else if ((f.move === "heavy" || f.move === "long") && Math.random() < 0.7) tap(IN.HEAVY);
        else if (f.meter >= SPECIAL_COST) tap(IN.SPECIAL);
        else if (f.heat <= 0) tap(IN.FIRE);
      } else if (f.st === "jump" && !f.aired && dist < c.reach.airH && f.vy > -9 && !gap) {
        tap(Math.random() < 0.5 ? IN.HEAVY : IN.LIGHT);
      }

      if (--wait <= 0) {
        wait = L.react + Math.floor(Math.random() * L.react);
        const shot = s.shots.find(p => p.own !== me && Math.abs(p.x - f.x) < 280 && Math.sign(f.x - p.x) === p.dir);
        const om = o.st === "attack" ? CHARS[o.char].moves[o.move] : null;
        const danger = om && (om.special || dist < om.x1 + 60) && o.t < om.startup + om.active;
        if ((danger || shot) && rnd < L.block) {
          if (shot && Math.random() < 0.4) hold = IN.UP | toward;
          else if (Math.random() < 0.3) { script = [away, 0, away, 0]; hold = 0; }
          else { hold = IN.DOWN; wait = 20; }
        } else if (o.st === "down" || o.st === "getup" || o.inv > 0) {
          hold = dist < 170 ? away : dist > 240 ? toward : 0;
        } else if (f.meter >= SPECIAL_COST && rnd < L.special * 0.3 && dist > (c.id === "suri" ? 0 : 110) && dist < sensible[c.id]) {
          tap(IN.SPECIAL);
        } else if (f.heat <= 0 && dist > 300 && rnd < L.special * 0.55) {
          tap(IN.FIRE);
        } else if (dist < c.reach.l1 + 18) {
          if (rnd < L.attack) {
            const r = Math.random();
            r < 0.5 ? tap(IN.LIGHT) : r < 0.68 ? tap(IN.LIGHT, IN.DOWN) : r < 0.86 ? tap(IN.HEAVY) : tap(IN.HEAVY, IN.DOWN);
          } else hold = Math.random() < 0.5 ? away : IN.DOWN;
        } else if (dist < c.reach.step + 50 && rnd < L.attack * 0.55) tap(IN.LIGHT, toward);
        else if (dist < c.reach.heavy + 30 && rnd < 0.3) tap(IN.HEAVY);
        else if (dist > c.reach.heavy + 40 && dist < c.reach.long + 130 && rnd < L.attack * 0.4) tap(IN.HEAVY, toward);
        else {
          const r = Math.random();
          if (dist > 380 && r < 0.16) script = [toward, 0, toward, 0];
          hold = r < 0.72 ? toward : r < 0.86 ? toward | IN.UP : r < 0.95 ? away : 0;
        }
      }
      const out = hold | press;
      if (press && f.prev & press) press = 0; // release after one frame so it counts as a tap
      return out;
    };
  }

  // Where a fight can take place. It changes nothing in the rules; the list is here so that the server knows it too.
  const ARENAS = [{ id: "temple", name: "Blood Moon Temple" }, { id: "bridge", name: "Frozen Bridge" }, { id: "peak", name: "Thunder Peak" }];

  return { WORLD_W, IN, CHARS, ARENAS, SPECIAL_COST, MAX_METER, MAX_GUARD, INTRO_TICKS, VERSUS_TICKS, ENTRANCE_TICKS, roundCall, entranceOf, KO_SLOW_TICKS, FINISH_WAIT, FINISHER_TICKS, FINISH_MARK, BOLT_DELAY, RIFT_DELAY, BEAM_LOCK, BEAM_DELAY, WINS_NEEDED,
           createMatch, clone, step, hurtBoxes, hitBox, shotBox, createAI };
});
