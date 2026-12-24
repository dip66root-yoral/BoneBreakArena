/*
 * sounds.js: works out every sound in the game from numbers. No recordings are used.
 * audio-manager.js decides when they play, how loud, and in which layers.
 *
 * Only two ingredients are used, because they are what real blows are made of:
 *   noise through a filter   skin, cloth, wood, stone, air and fire
 *   a low, falling sine      weight
 * There are no buzzing waves, no distortion and no high notes, so nothing can sound like a machine.
 */
(function (root) {
  const RATE = 32000, TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t;
  let seed = 7; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917 | 0) >>> 0) / 4294967296;
  const make = s => new Float32Array(Math.ceil(s * RATE));
  // A list of [time 0 to 1, value] points, joined by straight lines
  const curve = p => t => { for (let i = 1; i < p.length; i++) if (t <= p[i][0]) { const [a, x] = p[i - 1], [b, y] = p[i]; return mix(x, y, (t - a) / (b - a || 1)); } return p[p.length - 1][1]; };
  // Smooth filter; kind 0 low, 1 band, 2 high. Its frequency can move while it runs.
  const filter = (kind, q) => { let a = 0, b = 0; return (x, f) => { const g = Math.tan(Math.PI * Math.min(f, RATE * 0.45) / RATE), k = 1 / q, d = 1 / (1 + g * (g + k)), h = (x - (g + k) * a - b) * d, m = g * h + a, l = g * m + b; a = g * h + m; b = g * m + l; return kind === 0 ? l : kind === 1 ? m * k : h; }; };

  // ----- Ingredients -----

  // Weight: a sine that falls in pitch. `warm` adds a little of the next two overtones, which small speakers can play.
  function bass(seconds, from, to, { fall = 7, warm = 0.45, fade = 2 } = {}) {
    const o = make(seconds); let p = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / o.length; p += (to + (from - to) * Math.exp(-t * fall)) / RATE;
      o[i] = (Math.sin(TAU * p) + Math.sin(TAU * p * 2) * warm + Math.sin(TAU * p * 3) * warm * 0.5) * 0.45 * Math.min(1, i / 70) * (1 - t) ** fade;
    }
    return o;
  }
  // A burst of noise that is loudest at once and dies away
  function puff(seconds, freq, { q = 0.8, kind = 1, fade = 6 } = {}) {
    const o = make(seconds), F = curve(typeof freq === "number" ? [[0, freq], [1, freq]] : freq), f = filter(kind, q);
    for (let i = 0; i < o.length; i++) { const t = i / o.length; o[i] = f(rnd() * 2 - 1, F(t)) * Math.min(1, i / 24) * Math.exp(-t * fade) * (1 - t); }
    return o;
  }
  // Moving air: noise that swells and passes. `flutter` makes it lick like flames or tumble like rocks, that many times a second.
  function air(seconds, freq, loud, { q = 0.8, flutter = 0 } = {}) {
    const o = make(seconds), F = curve(freq), A = curve(loud), f = filter(1, q), hold = flutter ? Math.floor(RATE / flutter) : 0; let g = 1, aim = 1;
    for (let i = 0; i < o.length; i++) { const t = i / o.length; if (hold) { if (i % hold === 0) aim = 0.35 + rnd() * 0.65; g += (aim - g) * 5 / hold; } o[i] = f(rnd() * 2 - 1, F(t)) * A(t) * g; }
    return o;
  }
  // Bone, rock or ice giving way: a handful of small dull knocks close together
  function crunch(seconds, count, freq) {
    const o = make(seconds);
    for (let c = 0; c < count; c++) {
      const at = Math.floor(rnd() ** 1.7 * o.length * 0.7), len = Math.min(o.length - at, 250 + rnd() * 650), w = freq * (0.6 + rnd() * 0.8), g = (0.35 + rnd() * 0.65) * (1 - at / o.length), f = filter(1, 1.2);
      for (let i = 0; i < len; i++) o[at + i] += f(rnd() * 2 - 1, w) * Math.min(1, i / 16) * Math.exp(-i / len * 5) * g;
    }
    return o;
  }
  // Something solid being struck: a very short falling note with the touch of the blow on top
  const knock = (seconds, hz, skin = 700) => layer([bass(seconds, hz * 1.35, hz, { fall: 14, fade: 3 }), 0, 1], [puff(seconds * 0.6, skin, { q: 0.7 }), 0, 1.8]);
  // A war drum: the skin's thump and the slap of the stick
  const drum = (seconds, hz) => layer([bass(seconds, hz * 1.9, hz, { fall: 11, fade: 2.4 }), 0, 1], [puff(0.09, 620, { q: 0.7 }), 0, 1.7]);
  // A temple gong, struck with a soft mallet: low tones only, the upper ones arriving late
  function gong(seconds, base) {
    const o = make(seconds);
    [1, 1.49, 1.98, 2.74, 3.31, 4.17].forEach((k, n) => { const w = TAU * base * k / RATE; for (let i = 0; i < o.length; i++) { const t = i / o.length; o[i] += Math.sin(i * w + n) * Math.exp(-t * (3 + n * 1.3)) * Math.min(1, i / (60 + n * 420)) * (1 - t) / (1 + n * 0.75); } });
    return layer([o, 0, 1], [bass(0.5, 120, 60), 0, 0.8]);
  }
  // Lays sounds on top of each other: [sound, start in seconds, volume]
  function layer(...parts) {
    const o = make(Math.max(...parts.map(([s, at]) => at + s.length / RATE)) + 0.0001);
    for (const [s, at, v] of parts) { const k = Math.floor(at * RATE); for (let i = 0; i < s.length; i++) o[k + i] += s[i] * v; }
    return o;
  }
  // Rounds off the top, evens out the volume so LEVEL in audio-manager.js means something, and ends without a click
  function finish(s, top = 5200) {
    const soft = filter(0, 0.7), still = filter(2, 0.7); let m = 0;
    for (let i = 0; i < s.length; i++) { s[i] = still(soft(s[i], top), 28); m = Math.max(m, Math.abs(s[i])); }
    const k = 0.95 / (m || 1), f = Math.min(300, s.length);
    for (let i = 0; i < s.length; i++) s[i] *= k;
    for (let i = 0; i < f; i++) s[s.length - 1 - i] *= i / f;
    return s;
  }

  const swell = [[0, 0], [0.75, 1], [1, 0]], pass = [[0, 0], [0.4, 1], [1, 0]], burst = [[0, 0], [0.05, 1], [0.4, 0.6], [1, 0]];
  const swish = (seconds, hz) => air(seconds, [[0, hz * 0.5], [0.35, hz], [1, hz * 0.4]], [[0, 0], [0.25, 1], [1, 0]], { q: 1 });

  const RECIPES = {
    // ----- Blows. The manager mixes the layers of a heavy hit by how hard it was. -----
    slap: () => layer([puff(0.09, [[0, 2300], [1, 1000]], { q: 0.8, fade: 5 }), 0, 4], [bass(0.085, 210, 105, { fall: 9 }), 0, 0.75]),
    slap2: () => layer([puff(0.095, [[0, 1900], [1, 850]], { q: 0.8, fade: 5 }), 0, 4], [bass(0.09, 180, 90, { fall: 9 }), 0, 0.8]),
    thump: () => bass(0.42, 90, 35, { fall: 4.5, warm: 0.6, fade: 1.7 }),
    crunch: () => layer([crunch(0.17, 22, 1100), 0, 2.2], [puff(0.12, [[0, 1700], [1, 350]], { q: 0.7 }), 0, 2.4], [bass(0.13, 230, 95, { fall: 9 }), 0, 0.8]),
    wood: () => knock(0.095, 175, 560),
    whoosh: () => air(0.24, [[0, 380], [0.45, 1250], [1, 420]], pass, { q: 0.75 }),
    // The fighters' own voices: breath from deep in the chest, with a low falling note under it. Each has their own depth (THROAT in game.js).
    huff: () => layer([air(0.4, [[0, 330], [0.25, 430], [1, 190]], [[0, 0], [0.12, 1], [1, 0]], { q: 1.7 }), 0, 1.6], [bass(0.3, 165, 92, { fall: 4, warm: 0.7, fade: 1.5 }), 0, 0.8]),   // the wind knocked out of them
    grunt: () => layer([air(0.24, [[0, 300], [0.3, 470], [1, 230]], [[0, 0], [0.2, 1], [1, 0]], { q: 1.8 }), 0, 1.5], [bass(0.2, 135, 88, { fall: 3, warm: 0.7, fade: 1.3 }), 0.01, 0.8]), // behind a heavy blow
    // Iron and stone landing: dull and heavy, no ringing
    blade: () => layer([puff(0.1, [[0, 3400], [0.4, 1900], [1, 800]], { q: 0.7, fade: 5 }), 0, 3.4], [swish(0.12, 2300), 0, 0.8], [bass(0.09, 190, 100, { fall: 9 }), 0, 0.7]),
    blunt: () => layer([knock(0.14, 118, 430), 0, 1.3], [puff(0.1, [[0, 1300], [1, 420]], { q: 0.7, fade: 5 }), 0, 2.6], [crunch(0.12, 8, 620), 0.005, 0.8]),
    breakguard: () => layer([knock(0.16, 140, 620), 0, 1.1], [crunch(0.4, 26, 780), 0.01, 1.2], [bass(0.45, 95, 38, { fall: 5 }), 0, 1]),
    land: () => layer([bass(0.14, 110, 55), 0, 1], [puff(0.1, 420), 0, 0.6]),

    // ----- Special moves: `call` when it is summoned, `strike` when it is let loose -----
    jinzoCall: () => air(0.4, [[0, 500], [1, 1500]], swell),
    jinzoStrike: () => layer([swish(0.26, 2600), 0, 1.2], [swish(0.22, 1900), 0.08, 0.9], [bass(0.3, 120, 48), 0.03, 0.8]),
    morwenCall: () => layer([air(0.7, [[0, 160], [1, 420]], swell, { q: 1.4 }), 0, 1], [bass(0.7, 48, 78, { fall: 2, fade: 0.6 }), 0, 0.5]),
    morwenStrike: () => layer([air(0.7, [[0, 260], [0.2, 760], [1, 220]], burst, { q: 1.5 }), 0, 1.2], [bass(0.55, 130, 42, { fall: 5 }), 0, 1]),
    magnarrCall: () => air(0.7, [[0, 130], [1, 300]], swell, { flutter: 20 }),
    magnarrStrike: () => layer([bass(0.8, 95, 32, { fall: 5 }), 0, 1.2], [crunch(0.7, 44, 480), 0, 1.6], [air(1.1, [[0, 520], [0.3, 300], [1, 130]], burst, { flutter: 18 }), 0, 1.2], [crunch(0.8, 16, 1500), 0.15, 0.5]),
    nyxCall: () => air(0.35, [[0, 300], [1, 900]], swell, { q: 1.2 }),
    nyxStrike: () => layer([air(0.14, [[0, 300], [1, 1600]], swell), 0, 0.9], [swish(0.28, 1500), 0.14, 1], [bass(0.26, 150, 55), 0.14, 0.9]),
    skadeCall: () => layer([air(0.75, [[0, 1100], [1, 2300]], swell, { q: 0.9 }), 0, 0.8], [crunch(0.7, 12, 1900), 0, 0.8]),
    skadeStrike: () => layer([swish(0.26, 2500), 0, 1.1], [crunch(0.55, 34, 2100), 0.05, 1.2], [air(0.8, [[0, 2200], [1, 900]], burst), 0.04, 0.5], [bass(0.25, 130, 55), 0, 0.7]),
    motleyCall: () => layer(...[0, 0.13, 0.26, 0.4].map((at, i) => [air(0.12, [[0, 760 - i * 60], [0.4, 900 - i * 60], [1, 480]], [[0, 0], [0.2, 1], [1, 0]], { q: 2.4 }), at, 1 - i * 0.12]), [air(0.55, [[0, 350], [0.5, 1200], [1, 500]], pass), 0, 0.5]), // a breathy "ha ha ha ha"
    motleyStrike: () => layer([air(0.5, [[0, 450], [0.4, 1300], [1, 400]], pass, { q: 1.4 }), 0, 1], [knock(0.1, 190), 0, 0.7]),
    adisaCall: () => layer([drum(0.35, 72), 0, 0.9], [drum(0.35, 72), 0.14, 0.8], [drum(0.5, 58), 0.28, 1.2]),
    adisaStrike: () => air(0.45, [[0, 500], [1, 1700]], swell, { flutter: 32 }),
    brakkaCall: () => layer([knock(0.16, 80, 340), 0, 0.9], [knock(0.16, 80, 340), 0.2, 1], [air(0.6, [[0, 120], [1, 260]], swell, { flutter: 14 }), 0, 0.8]),
    brakkaStrike: () => layer([bass(0.65, 105, 36, { fall: 6 }), 0, 1.3], [knock(0.12, 210, 480), 0, 1], [crunch(0.35, 28, 380), 0, 1.5], [air(1.2, [[0, 240], [1, 105]], [[0, 0.3], [0.12, 1], [1, 0]], { flutter: 13 }), 0.03, 1.4]),
    corvinCall: () => air(0.65, [[0, 380], [0.4, 700], [0.6, 420], [1, 800]], [[0, 0], [0.25, 1], [0.5, 0.15], [0.75, 0.9], [1, 0]], { q: 1.6 }),
    corvinStrike: () => layer([air(1, [[0, 1900], [0.3, 1300], [1, 600]], burst), 0, 1], [knock(0.09, 210), 0, 0.7], [air(0.9, [[0, 260], [1, 170]], pass), 0, 0.6]),
    suriCall: () => air(0.32, [[0, 300], [1, 1100]], swell, { flutter: 24 }),
    suriStrike: () => layer([air(1.05, [[0, 350], [0.12, 1200], [0.5, 620], [1, 220]], burst, { q: 0.6, flutter: 22 }), 0, 1.6], [bass(0.45, 125, 42), 0, 1], [crunch(0.8, 18, 1300), 0.08, 0.5]),
    thorCall: () => layer([air(0.8, [[0, 140], [1, 520]], swell, { flutter: 18 }), 0, 1.1], [bass(0.8, 46, 74, { fall: 2, fade: 0.6 }), 0, 0.6]),
    thorStrike: () => layer([bass(0.7, 100, 34, { fall: 5 }), 0, 1.2], [knock(0.14, 130, 460), 0, 1], [crunch(0.6, 40, 1500), 0.03, 1.1], [air(0.9, [[0, 700], [0.2, 420], [1, 140]], burst, { flutter: 14 }), 0, 1.1]),
    winterCall: () => layer([knock(0.12, 150, 520), 0, 0.9], [knock(0.12, 150, 520), 0.16, 1], [air(0.45, [[0, 300], [1, 900]], swell), 0.05, 0.6]), // twice on the rim of the shield
    winterStrike: () => layer([swish(0.3, 1500), 0, 1.2], [air(0.8, [[0, 420], [0.5, 900], [1, 380]], pass, { q: 1, flutter: 15 }), 0.02, 1.2], [bass(0.28, 135, 52), 0, 0.8]),
    voidCall: () => layer([air(0.9, [[0, 620], [1, 130]], swell, { q: 1.3 }), 0, 1.1], [bass(0.9, 82, 38, { fall: 1.5, fade: 0.6 }), 0, 0.8]), // everything drawn inwards
    voidStrike: () => layer([air(0.32, [[0, 200], [1, 1000]], swell), 0, 1], [bass(0.85, 112, 30, { fall: 4 }), 0.16, 1.3], [knock(0.16, 105, 340), 0.16, 1], [air(0.8, [[0, 520], [1, 120]], burst), 0.18, 0.9]),
    starxCall: () => layer([air(1, [[0, 420], [0.6, 900], [1, 1500]], swell, { q: 2.2 }), 0, 1], [bass(1, 62, 104, { fall: 1.5, warm: 0.5, fade: 0.6 }), 0, 0.6]), // light gathering, a long way up
    starxStrike: () => layer([swish(0.3, 1700), 0, 0.8], [bass(0.7, 150, 40, { fall: 4 }), 0.04, 1.2], [air(1, [[0, 1500], [0.2, 900], [1, 320]], burst, { q: 1.3, flutter: 14 }), 0.03, 1.1]), // and arriving
    zap: () => layer([crunch(0.55, 46, 1700), 0, 1.4], [puff(0.2, [[0, 2100], [0.4, 900], [1, 260]], { kind: 0, fade: 4 }), 0, 1.3], [bass(0.35, 120, 44), 0, 0.9], [air(0.6, [[0, 600], [1, 240]], burst, { flutter: 30 }), 0.02, 0.9]), // lightning let go from the hand
    freeze: () => layer([crunch(0.5, 40, 2000), 0, 1.2], [knock(0.12, 200, 900), 0, 0.7]),
    thunder: () => layer([puff(0.35, [[0, 1900], [0.4, 700], [1, 200]], { kind: 0, fade: 3 }), 0, 1.3], [bass(0.9, 85, 32, { fall: 4 }), 0, 1.2], [air(1.5, [[0, 380], [1, 110]], burst, { flutter: 11 }), 0.03, 1.3]),
    fireball: () => layer([air(0.75, [[0, 300], [0.18, 1150], [1, 260]], burst, { q: 0.6, flutter: 24 }), 0, 1.5], [bass(0.3, 130, 52), 0, 0.7]),
    boom: () => layer([bass(0.8, 110, 33, { fall: 5 }), 0, 1.3], [puff(0.6, [[0, 1300], [0.2, 500], [1, 120]], { kind: 0, fade: 3.5 }), 0, 1.4], [crunch(0.4, 14, 700), 0.05, 0.5]),

    // ----- Match and menu cues -----
    tick: () => knock(0.035, 420, 900),
    click: () => layer([knock(0.09, 190, 1100), 0, 1], [puff(0.05, [[0, 2200], [1, 900]], { fade: 5 }), 0, 1.6], [bass(0.18, 120, 60), 0, 0.7], [swish(0.16, 1500), 0.02, 0.35]), // a blade tapping wood
    back: () => layer([knock(0.1, 140, 700), 0, 1], [puff(0.05, [[0, 1300], [1, 500]], { fade: 5 }), 0, 1.2], [bass(0.18, 95, 48), 0, 0.7]),
    confirm: () => layer([bass(0.45, 100, 40, { fall: 6 }), 0, 1.2], [knock(0.12, 130, 520), 0, 1.1], [crunch(0.12, 10, 620), 0, 0.7]),
    gong: () => gong(2.6, 98),
    versus: () => layer([drum(0.6, 52), 0, 1], [drum(0.6, 52), 0.35, 1], [drum(0.4, 74), 0.7, 0.7], [drum(0.4, 74), 0.85, 0.75], [drum(0.9, 46), 1, 1.3]),
    drums: () => layer([drum(0.45, 66), 0, 1], [drum(0.4, 74), 0.3, 0.7], [drum(0.4, 74), 0.45, 0.8], [drum(0.7, 52), 0.6, 1.2]),
    fight: () => layer([drum(0.7, 54), 0, 1.2], [puff(0.3, [[0, 1100], [1, 250]]), 0, 0.7]),
    sting: () => layer([drum(0.8, 48), 0, 1], [bass(0.9, 62, 36, { fall: 3 }), 0.02, 0.9]), // under the announcer's voice
    drop: () => bass(2, 110, 33, { fall: 3.2, fade: 1.4 }),
    // The final blow: a crack, a bone-deep thud with enough warmth for small speakers, then the dust settling
    ko: () => layer([puff(0.24, [[0, 2600], [1, 600]], { q: 0.7, fade: 4 }), 0, 6], [crunch(0.4, 40, 950), 0, 3.4], [bass(0.6, 260, 85, { fall: 6, warm: 0.8 }), 0, 1.5], [bass(0.9, 110, 38, { fall: 5, warm: 0.7 }), 0, 0.8], [air(1.4, [[0, 1100], [0.3, 420], [1, 140]], burst), 0.02, 1]),
    kocall: () => layer([drum(0.5, 84), 0, 1.1], [drum(0.9, 56), 0, 1.2], [drum(0.5, 84), 0.34, 0.9], [drum(1, 50), 0.34, 1.3]), // one drum for each letter
  };
  const TOP = { skadeCall: 4200, skadeStrike: 4600, thump: 900, drop: 700, sting: 1600 }; // the highest frequency each may keep
  const api = { RATE, names: Object.keys(RECIPES), render: n => finish(RECIPES[n](), TOP[n]) };
  if (typeof module !== "undefined") module.exports = api; else root.Sounds = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
