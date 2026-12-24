/*
 * entrances.js: how each fighter arrives before round one. Every scene is 300 frames long, and game.js runs it a little slower
 * in two places, so it lasts six seconds: the hall is dark and the fighter a shadow with burning eyes, at `stare` the camera cuts
 * to those eyes, and at `blow` the hardest hit lands, the hall lights up and the name is called and written.
 *
 * keys    [frame, pose, extra]. Poses are described as in moves.js. The body glides from one key to the next. In `extra`:
 *         x: how far from the starting mark (minus is behind it), y: height off the ground, walk: true walks from the last key to this one,
 *         ease: "in" starts slowly and ends fast, "out" the other way round, "line" keeps one speed
 * camera  [frame, x from the mark, height, zoom]
 * events  [frame, what happens]      hide    [from, to] while the fighter cannot be seen
 * away    [from, to] while the shield is out of the hand
 * tint    colors the body: returns [color, amount]      draw    extra light, painted every picture
 * `fx` is the small set of effects made in game.js (section 11): sounds, sparks, embers, dust, rings, light and shaking.
 */
const STAND = { lean: 2, head: 0, yaw: 44, n: [4, 16], f: [6, 18], N: -0.12, F: 0.12, h: 0.985, out: 14 };
const GUARD = {}; // the fighter's own guard
const WIDE = { N: -0.4, F: 0.36, h: 0.84 }, KNEEL = { N: [-0.34, 0.03], F: 0.36, h: 0.5 }, HANG = { N: { a: [-12, -34] }, F: { a: [8, -20] } };
const { wind: DRAWN, hit: DRAWCUT, past: DRAWPAST } = TECH.dashcut;
const during = (t, a, b) => t >= a && t < b, rising = (t, a, b) => unit((t - a) / (b - a));

const ENTRANCES = [
  { // Jinzo: comes out of the dark with his blade dragging sparks along the stones, and cuts the night open
    stare: 150, blow: 171, camera: [[0, -190, -20, 1.7], [120, -30, -20, 1.95], [165, 20, -14, 2.25], [205, 30, -20, 1.8], [300, 40, -12, 1.95]],
    keys: [[0, { ...STAND, lean: 10, head: 14, n: [-36, -22], f: [8, 30], w: -58 }, { x: -340 }], [118, { ...STAND, lean: 10, head: 14, n: [-34, -20], f: [8, 30], w: -56 }, { x: -30, walk: true }],
      [142, { ...STAND, head: 18, n: [-10, 10], w: -30 }], [160, { ...DRAWN, lean: 40 }, { x: -20 }], [168, DRAWN, { x: -18 }], [173, DRAWCUT, { x: 24, ease: "in" }], [180, DRAWPAST, { x: 30, ease: "out" }], [204, DRAWPAST, { x: 30 }],
      [234, { ...STAND, yaw: 20, n: [100, 120], w: 460, ...WIDE }, { x: 10 }], [246, { lean: 10, yaw: -10, n: [90, 91], f: [-20, 60], w: 450, ...WIDE }, { x: 6, ease: "out" }], [270, { lean: 10, yaw: -10, n: [90, 91], f: [-20, 60], w: 450, ...WIDE }, { x: 6 }], [298, GUARD, { x: 0 }]],
    events: [...[14, 37, 60, 83, 106].map(t => [t, fx => { fx.sound("land", 0.7); fx.dust(3); }]), ...Array.from({ length: 36 }, (_, i) => [4 + i * 3, fx => fx.tip(4)]),
      [150, fx => fx.call()], [171, fx => { fx.strike(); fx.flash(520, 24); fx.shake(12); fx.ring(150, -100); fx.sparks(30, 90); }], [212, fx => fx.sound("whoosh", 2)], [244, fx => fx.sound("whoosh", 3)]],
    draw(t, a) {
      if (during(t, 171, 200)) { const k = 1 - rising(t, 171, 200); a.cut(a.x, -96, -0.12 * a.face, 1500, k); a.cut(a.x + 30 * a.face, -120, 0.5 * a.face, 900, 0.7 * k); } // the cut goes right across the hall
    },
  },
  { // Morwen: gathers out of shadow above the floor, crushes a black sun between her hands
    stare: 128, blow: 209, camera: [[0, 0, -56, 1.45], [120, 0, -50, 1.6], [205, 10, -50, 1.7], [230, 20, -20, 1.75], [300, 40, -12, 1.95]],
    keys: [[0, { lean: 4, head: 24, yaw: 60, n: [40, 150], f: [40, 150], ...HANG }, { y: 86 }], [60, { lean: 0, head: 16, yaw: 60, n: [36, 150], f: [40, 154], ...HANG }, { y: 74 }], [112, { lean: -14, head: -22, yaw: 60, n: [70, 70], f: [70, 70], out: 78, ...HANG }, { y: 66 }],
      [150, { lean: 10, head: 6, yaw: 40, n: [66, 100], f: [72, 104], ...HANG }, { y: 60 }], [184, { lean: -10, head: -18, yaw: 40, n: [150, 164], f: [146, 160], ...HANG }, { y: 72 }], [203, { lean: -14, head: -22, yaw: 40, n: [156, 176], f: [152, 172], ...HANG }, { y: 74 }],
      [212, { lean: 44, yaw: 20, n: [40, 20], f: [34, 16], ...KNEEL }, { y: 0, ease: "in" }], [232, { lean: 40, yaw: 20, n: [36, 20], f: [30, 16], ...KNEEL }], [252, { ...STAND, lean: 6, f: [84, 110], n: [10, 40] }], [262, { ...STAND, lean: 6, f: [84, 170], n: [10, 40] }], [272, { ...STAND, lean: 6, f: [84, 110], n: [10, 40] }], [298, GUARD]],
    tint: t => ["#04120b", 1 - rising(t, 20, 92)],
    events: [[2, fx => fx.sound("morwenCall", 1.2)], ...Array.from({ length: 40 }, (_, i) => [2 + i * 3, fx => { fx.smoke(2, "#10261b"); fx.embers(1, 90); }]), [84, fx => fx.sound("morwenCall", 1.4)], [150, fx => fx.call()],
      [209, fx => { fx.strike(); fx.flash(620, 30); fx.shake(18); fx.floor(320); fx.ring(170, -60); fx.embers(50, 80, 7); }], [214, fx => { fx.sound("land", 1.4); fx.dust(14, 7); }]],
    draw(t, a) {
      if (during(t, 150, 210)) a.sun(a.x + 10 * a.face, -262, 58 * rising(t, 150, 200), a.color);
      const after = rising(t, 209, 214) * (1 - rising(t, 237, 265)); for (const side of [-1, 1]) a.geyser(a.x + side * 170, 330 * after, after, 1);
       if (t > 116 && t < 211) { const k = rising(t, 116, 160), [x, y] = a.between("haF", "haB"); a.glow(x, y, 90 * k, 0.9); if (t < 170) a.orb(x, y - 4, 26 * k); } },
  },
  { // Magnarr: falls from the sky as a boulder, stands up out of the crater and beats the floor with his hammer
    stare: 128, blow: 212, camera: [[0, 0, -110, 1.25], [34, 0, -40, 1.4], [60, 0, 0, 1.9], [170, 0, -20, 1.7], [240, 0, -30, 1.75], [300, 40, -12, 1.85]],
    keys: [[0, { lean: 80, head: 30, yaw: 40, n: [70, 160], f: [70, 160], N: { a: [130, -20] }, F: { a: [130, -20] }, turn: -300 }, { y: 760 }], [36, { lean: 80, head: 30, yaw: 40, n: [50, 90], f: [50, 90], ...KNEEL, h: 0.4, turn: 0 }, { y: 0, ease: "in" }], [104, { lean: 76, head: 24, yaw: 40, n: [30, 20], f: [26, 16], ...KNEEL, h: 0.42 }],
      [160, { lean: 10, head: 10, yaw: 50, n: [10, 30], f: [10, 30], ...WIDE, h: 0.92, out: 26 }],
      [172, { lean: -16, head: -10, yaw: 40, n: [150, 190], f: [140, 180], w: 224, hold: 1, ...WIDE, h: 0.92 }, { ease: "out" }], [180, { lean: 38, yaw: 14, n: [56, 40], f: [50, 40], w: 54, hold: 1, ...WIDE, h: 0.7 }, { ease: "in" }], [189, { lean: -16, head: -10, yaw: 40, n: [150, 190], f: [140, 180], w: 224, hold: 1, ...WIDE, h: 0.92 }, { ease: "out" }], [196, { lean: 38, yaw: 14, n: [56, 40], f: [50, 40], w: 54, hold: 1, ...WIDE, h: 0.7 }, { ease: "in" }], [205, { lean: -16, head: -10, yaw: 40, n: [150, 190], f: [140, 180], w: 224, hold: 1, ...WIDE, h: 0.92 }, { ease: "out" }], [212, { lean: 38, yaw: 14, n: [56, 40], f: [50, 40], w: 54, hold: 1, ...WIDE, h: 0.7 }, { ease: "in" }],
      [234, { lean: -28, head: -34, yaw: 56, n: [96, 120], f: [96, 120], ...WIDE, out: 76 }], [268, { lean: -24, head: -30, yaw: 56, n: [90, 130], f: [90, 130], ...WIDE, out: 76 }], [298, GUARD]],
    tint: t => ["#ff7a2a", during(t, 104, 170) ? 0.2 * Math.sin(Math.PI * rising(t, 104, 170)) : during(t, 226, 280) ? 0.22 * Math.sin(Math.PI * rising(t, 226, 280)) : 0],
    events: [[4, fx => fx.sound("thunder", 0.5)], ...Array.from({ length: 11 }, (_, i) => [3 + i * 3, fx => fx.embers(8, 40, 3)]), [36, fx => { fx.strike(); fx.sound("boom", 1.2); fx.shake(34); fx.flash(900, 34); fx.floor(420); fx.floor(260); fx.dust(40, 14); fx.rocks(46); fx.embers(50, 90, 9); }],
      ...Array.from({ length: 16 }, (_, i) => [46 + i * 7, fx => { fx.smoke(1, "#5a4a42"); fx.embers(2, 60); }]), [108, fx => fx.call()], ...[180, 196, 212].map(t => [t, fx => { fx.sound("thump", 1.1); fx.sound("crunch", 0.4); fx.shake(9); fx.embers(16, 50, 5); }]),
      [232, fx => { fx.sound("magnarrStrike", 1.1); fx.shake(22); fx.flash(700, 34); fx.floor(300); }], ...Array.from({ length: 9 }, (_, i) => [234 + i * 3, fx => { fx.embers(8, 60, 6); fx.shake(8); }])],
    draw(t, a) {
      const after = rising(t, 226, 231) * (1 - rising(t, 254, 282)); for (const [d, h] of [[-1, 360], [1, 360], [-1.9, 250], [1.9, 250]]) a.geyser(a.x + d * 150, h * after, after); // the floor answers him
    },
  },
  { // Nyx: here, there, above. Then really here.
    stare: 142, blow: 213, camera: [[0, -120, -20, 1.5], [44, -40, -20, 1.5], [90, 0, -50, 1.5], [128, -40, -6, 2.1], [165, -40, -10, 2], [215, 0, -30, 1.8], [300, 40, -12, 1.95]],
    hide: [[0, 8], [38, 52], [78, 92]],
    keys: [[0, { lean: 34, head: -20, yaw: 60, n: [20, 60], f: [70, 130], ...KNEEL }, { x: -300 }], [38, { lean: 30, head: -24, yaw: 60, n: [20, 60], f: [70, 130], ...KNEEL }, { x: -296 }], [39, TECH.flykick.wind, { x: 90, y: 60 }], [54, TECH.flykick.wind, { x: 96, y: 70 }], [62, TECH.flykick.hit, { x: 110, y: 80, ease: "out" }], [78, TECH.flykick.hit, { x: 130, y: 66 }],
      [79, { lean: 40, yaw: 20, ...TUCK, n: [70, 130], f: [70, 130], turn: 0 }, { x: -90, y: 210 }], [92, { lean: 40, yaw: 20, ...TUCK, n: [70, 130], f: [70, 130], turn: 40 }, { x: -86, y: 205 }], [122, { lean: 40, yaw: 20, ...TUCK, n: [70, 130], f: [70, 130], turn: 700 }, { x: -60, y: 26, ease: "in" }], [128, { lean: 44, head: -10, yaw: 70, n: [20, 10], f: [-60, -80], ...KNEEL, F: 0.6, h: 0.42, turn: 720 }, { x: -60, y: 0 }],
      [150, { lean: 40, head: -34, yaw: 70, n: [20, 10], f: [-60, -80], ...KNEEL, F: 0.6, h: 0.42, turn: 720 }, { x: -60 }], [170, { ...STAND, h: 0.7, n: [-40, -20], f: [-40, -20], turn: 720 }, { x: -60 }], [190, { lean: -40, head: -20, yaw: 20, n: [170, 178], f: [166, 174], N: { a: [30, 10] }, F: { a: [40, 20] }, turn: 900 }, { x: -20, y: 70, ease: "line" }], [208, { lean: 10, yaw: 20, n: [100, 140], f: [90, 130], ...TUCK, turn: 1070 }, { x: 0, y: 34, ease: "line" }],
      [214, { ...STAND, h: 0.8, turn: 1080 }, { x: 0, y: 0 }], [228, TECH.high.wind], [236, TECH.high.hit, { ease: "in" }], [262, { ...TECH.high.hit, head: 30 }], [276, TECH.high.wind], [298, GUARD]],
    events: [...[[8, 0], [38, 1], [52, 1], [78, 0], [92, 1]].map(([t, loud]) => [t, fx => { fx.sound("nyxStrike", loud ? 0.9 : 0.6); fx.smoke(12, "#4b3568", 90); fx.ring(90, -90); fx.flash(260, 14); }]), [60, fx => fx.sound("whoosh", 2.4)], [100, fx => fx.sound("whoosh", 2)],
      [127, fx => { fx.sound("land", 2); fx.dust(12, 6); fx.floor(150); fx.shake(6); }], [140, fx => fx.call()], [178, fx => fx.sound("whoosh", 2)], [213, fx => { fx.sound("land", 1.4); fx.dust(6); }], [234, fx => { fx.sound("slap", 0.5); fx.sound("whoosh", 3); fx.ring(60, -170); }]],
    draw(t, a) {
      const after = rising(t, 213, 218) * (1 - rising(t, 241, 269)); for (const side of [-1, 1]) a.moon(a.x + side * (60 + 260 * rising(t, 213, 262)), -120, 72, (side > 0 ? Math.PI : 0) + side * t * 0.02, 0.75 * after); // two moons fly apart from where she lands
    },
  },
  { // Skade: a statue of ice in the snow. Then the ice breaks.
    stare: 100, blow: 235, camera: [[0, 0, -10, 2.3], [108, 0, -20, 1.95], [120, 0, -30, 1.7], [210, 0, -40, 1.85], [300, 40, -12, 1.95]],
    keys: [[0, { lean: 26, head: 26, yaw: 60, n: [44, 40], f: [46, 40], w: 0, ...KNEEL }], [110, { lean: 26, head: 24, yaw: 60, n: [44, 40], f: [46, 40], w: 0, ...KNEEL }], [117, { lean: -14, head: -30, yaw: 60, n: [70, 50], f: [80, 60], out: 74, w: 40, ...KNEEL, h: 0.62 }, { ease: "out" }], [150, { ...STAND, yaw: 50, n: [70, 90], f: [-10, 30], w: 90 }],
      [208, { ...STAND, yaw: 34, n: [94, 104], f: [-30, 10], w: 810, ...WIDE }, { ease: "line" }], [226, { ...TECH.overhead.wind, w: 978 }], [236, { ...TECH.overhead.hit, w: 796 }, { ease: "in" }], [242, { ...TECH.overhead.past, w: 740 }, { ease: "out" }], [264, { ...TECH.overhead.past, w: 740 }], [298, { w: 866 }]],
    tint: t => ["#8fdcff", t < 114 ? 0.84 : 0.84 * (1 - rising(t, 114, 124))],
    jitter: t => (during(t, 74, 80) || during(t, 92, 113) ? 2.4 : 0),
    events: [[1, fx => fx.sound("skadeCall", 0.8)], ...Array.from({ length: 34 }, (_, i) => [1 + i * 3, fx => fx.snow(3)]), [74, fx => { fx.sound("crunch", 0.35); fx.sparks(5, 80); }], [92, fx => { fx.sound("crunch", 0.5); fx.sparks(8, 60); }], [102, fx => { fx.sound("crunch", 0.6); fx.sparks(10, 110); }],
      [113, fx => { fx.sound("freeze", 1.5); fx.strike(); fx.shake(20); fx.flash(640, 28); fx.ring(150, -80); fx.sparks(60, 90); fx.snow(60); }], ...[160, 176, 192].map(t => [t, fx => fx.sound("whoosh", 1.8)]), [196, fx => fx.call()],
      [235, fx => { fx.sound("skadeStrike", 1.1); fx.sound("thump", 0.8); fx.shake(14); fx.floor(280); fx.flash(460, 22); fx.snow(40); fx.dust(12, 8); }]],
    draw(t, a) {
      const after = rising(t, 235, 240) * (1 - rising(t, 263, 291)); for (const [d, lean, h] of [[-120, -40, 200], [130, 44, 220], [-210, -70, 260], [230, 76, 280], [-310, -60, 180], [330, 60, 200]]) a.spear(a.x + d, lean, h, after);
    },
  },
  { // Motley: cartwheels in, bows, juggles three bombs, and forgets about one
    stare: 128, blow: 234, camera: [[0, -240, -10, 1.45], [76, -20, -10, 1.6], [120, 0, -10, 1.95], [170, 0, -44, 1.9], [240, 0, -30, 2.05], [300, 40, -12, 1.95]],
    keys: [[0, { lean: 0, yaw: 60, n: [176, 178], f: [172, 176], N: { a: [-34, -30] }, F: { a: [34, 30] }, turn: 0 }, { x: -480 }], [72, { lean: 0, yaw: 60, n: [176, 178], f: [172, 176], N: { a: [-34, -30] }, F: { a: [34, 30] }, turn: 720 }, { x: -30, ease: "line" }], [82, { lean: -16, head: 10, yaw: 60, n: [96, 100], f: [90, 100], out: 70, N: -0.1, F: [0.3, 0.2], h: 0.94, turn: 720 }, { x: 0 }],
      [96, { ...STAND, head: 10, n: [150, 170], turn: 720 }], [116, { lean: 84, head: -6, yaw: 30, n: [70, 40], f: [-80, -60], N: -0.46, F: 0.2, h: 0.86, turn: 720 }], [136, { lean: 80, head: -40, yaw: 30, n: [70, 40], f: [-80, -60], N: -0.46, F: 0.2, h: 0.86, turn: 720 }], [152, { ...STAND, n: [30, 96], f: [34, 100], turn: 720 }],
      ...Array.from({ length: 10 }, (_, i) => [160 + i * 8, { ...STAND, lean: i % 2 ? 3 : -3, head: -16, yaw: 46, n: i % 2 ? [40, 124] : [24, 80], f: i % 2 ? [24, 80] : [42, 124], h: i % 2 ? 0.93 : 0.96, turn: 720 }]), [240, { ...STAND, lean: -20, head: -20, n: [110, 120], f: [110, 124], out: 60, h: 0.86, turn: 720 }, { ease: "out" }],
      [256, { ...STAND, lean: 2, head: 18, yaw: 60, n: [34, 120], f: [34, 120], out: 58, turn: 720 }], [274, { ...STAND, lean: -4, head: -14, yaw: 60, n: [34, 126], f: [34, 126], out: 66, turn: 720 }], [298, GUARD]],
    tint: t => ["#120d0d", during(t, 234, 290) ? 0.8 * (1 - rising(t, 234, 290)) : 0],
    events: [...[8, 26, 44, 62].map(t => [t, fx => { fx.sound("whoosh", 1.6); fx.sound("land", 0.8); fx.dust(3); }]), [80, fx => { fx.sound("land", 1.4); fx.dust(6); }], [112, fx => fx.sound("whoosh", 1.2)], ...Array.from({ length: 10 }, (_, i) => [158 + i * 8, fx => fx.sound("wood", 0.12 + i * 0.01)]),
      [234, fx => { fx.sound("boom", 0.9); fx.shake(16); fx.flash(520, 24); fx.smoke(26, "#2a2220", 70); fx.embers(36, 60, 6); }], [252, fx => fx.call()], [272, fx => fx.call()]],
    draw(t, a) {
      const after = rising(t, 234, 239) * (1 - rising(t, 262, 290)); for (const side of [-1, 1]) a.geyser(a.x + side * (150 + 20 * Math.sin(t)), 260 * after, after, 5);
       if (during(t, 152, 234)) for (let i = 0; i < 3; i++) { const q = ((t - 152) / 48 + i / 3) % 1, side = Math.floor((t - 152) / 48 + i / 3) % 2 ? -1 : 1; a.bomb(a.x + a.face * 34 + side * (1 - 2 * q) * 22, -96 - 4 * q * (1 - q) * 118 * unit((t - 146) / 20), t * 0.2 + i); } },
  },
  { // Adisa: beats a war rhythm on the air, and the sky answers
    stare: 124, blow: 197, camera: [[0, 0, -20, 2.1], [96, 0, -24, 1.8], [150, 0, -70, 1.5], [200, 0, -30, 1.85], [300, 40, -12, 1.95]],
    keys: [[0, { lean: 20, head: 20, yaw: 50, n: [30, 80], f: [30, 80], ...WIDE, h: 0.76 }], ...[[16, 0], [40, 1], [52, 0], [64, 1], [84, 0], [96, 1], [108, 0]].flatMap(([t, k]) => [[t, { lean: 8, head: 4, yaw: 50, n: k ? [40, 80] : [130, 186], f: k ? [130, 186] : [40, 80], ...WIDE, h: 0.84 }, { ease: "out" }], [t + 7, { lean: 28, head: 12, yaw: 50, n: k ? [46, 90] : [48, 56], f: k ? [48, 56] : [46, 90], ...WIDE, h: 0.72 }, { ease: "in" }]]),
      [152, { ...STAND, lean: -14, head: -34, yaw: 50, n: [160, 176], f: [156, 172], out: 30, h: 0.99, N: -0.24, F: 0.24 }], [186, { ...STAND, lean: -18, head: -38, yaw: 50, n: [154, 170], f: [150, 168], out: 46, N: -0.24, F: 0.24 }], [198, { lean: 30, head: 4, yaw: 30, n: [60, 100], f: [60, 100], ...WIDE, h: 0.7, out: 4 }, { ease: "in" }], [214, { lean: 28, head: 0, yaw: 30, n: [60, 104], f: [60, 104], ...WIDE, h: 0.72, out: 4 }],
      [226, TECH.jab.wind], [231, TECH.jab.hit, { ease: "in" }], [239, TECH.cross.wind], [245, TECH.cross.hit, { ease: "in" }], [262, TECH.cross.past], [298, GUARD]],
    tint: t => ["#cfe0ff", during(t, 156, 206) ? 0.5 * (0.6 + 0.4 * Math.sin(t * 2.1)) * (1 - rising(t, 184, 206)) : 0],
    events: [...[23, 47, 59, 71, 91, 103, 115].map((t, i) => [t, fx => { fx.sound(i % 3 === 2 ? "sting" : "adisaCall", i % 3 === 2 ? 0.8 : 0.4); fx.sound("thump", 0.7); fx.floor(120 + i * 22); fx.shake(5 + i); fx.dust(5, 5); fx.flash(200 + i * 30, 10); }]), [136, fx => fx.call()],
      [156, fx => { fx.sound("thunder", 1.3); fx.shake(26); fx.flash(1100, 40); fx.floor(300); fx.sparks(30, 190); }], [172, fx => { fx.sound("thunder", 0.6); fx.flash(700, 18); fx.shake(12); }], [197, fx => { fx.sound("boom", 0.9); fx.strike(); fx.shake(18); fx.ring(150, -100); fx.floor(260); fx.flash(600, 24); fx.sparks(40, 100); }], [230, fx => fx.sound("whoosh", 2)], [244, fx => { fx.sound("whoosh", 3); fx.sparks(12, 120); }]],
    draw(t, a) {
      if (during(t, 197, 240) && t % 7 < 4) for (const d of [-300, -150, 160, 310]) a.bolt(a.x + d, -700, a.x + d * 0.9, 0, 3);
       if (during(t, 156, 170) || during(t, 172, 180)) { const [x, y] = a.between("haF", "haB"); for (let i = 0; i < 2; i++) a.bolt(a.x + (i ? 130 : -90), -660, x, y, 3); a.glow(x, y, 170, 1); } else if (during(t, 180, 204)) { const [x, y] = a.between("haF", "haB"); a.bolt(...a.hand("haF"), ...a.hand("haB"), 2); a.glow(x, y, 80, 0.8); } },
  },
  { // Brakka: a charge that nearly doesn't stop, a hoof on the stones, and a bellow
    stare: 120, blow: 211, camera: [[0, -300, -10, 1.4], [58, -20, -8, 1.6], [92, 0, 0, 2.05], [160, 0, -6, 2.1], [212, 0, -44, 1.85], [300, 40, -12, 1.85]],
    keys: [[0, TECH.charge.hit, { x: -640 }], [58, TECH.charge.hit, { x: -60, walk: true, ease: "line" }], [68, { lean: -22, head: 10, yaw: 50, n: [70, 90], f: [80, 100], out: 40, N: -0.3, F: 0.74, h: 0.62 }, { x: 0, ease: "out" }], [88, { lean: -8, head: 6, yaw: 50, n: [40, 80], f: [50, 90], out: 30, N: -0.34, F: 0.6, h: 0.72 }, { x: 20, ease: "out" }],
      [100, { lean: 40, head: -16, yaw: 40, n: [-20, 40], f: [-10, 50], out: 34, N: [-0.1, 0.16], F: 0.3, h: 0.84 }, { x: 14 }], [112, { lean: 44, head: -14, yaw: 40, n: [-24, 36], f: [-14, 46], out: 34, N: -0.7, F: 0.3, h: 0.78 }, { x: 14, ease: "in" }], [126, { lean: 42, head: -18, yaw: 40, n: [-20, 40], f: [-10, 50], out: 34, N: [-0.1, 0.18], F: 0.3, h: 0.84 }, { x: 14 }], [138, { lean: 48, head: -14, yaw: 40, n: [-26, 34], f: [-16, 44], out: 34, N: -0.72, F: 0.3, h: 0.76 }, { x: 14, ease: "in" }],
      [156, { lean: 52, head: -6, yaw: 40, n: [-10, 50], f: [0, 60], out: 34, ...WIDE, h: 0.7 }, { x: 10 }], [186, { lean: -30, head: -30, yaw: 52, n: [120, 150], f: [116, 146], out: 66, ...WIDE, h: 0.92 }, { x: 0 }], [204, { lean: -30, head: -34, yaw: 52, n: [124, 156], f: [120, 152], out: 70, ...WIDE, h: 0.93 }], [212, { lean: 56, head: 4, yaw: 20, n: [44, 20], f: [40, 16], out: 20, ...WIDE, h: 0.62 }, { ease: "in" }], [234, { lean: 50, head: -30, yaw: 20, n: [40, 18], f: [36, 14], out: 20, ...WIDE, h: 0.62 }], [266, { ...STAND, lean: 12, head: -10, ...WIDE, n: [20, 60], f: [24, 64], out: 34 }], [298, GUARD]],
    events: [...Array.from({ length: 8 }, (_, i) => [4 + i * 7, fx => { fx.sound("thump", 0.4 + i * 0.07); fx.dust(6, 5); fx.shake(3 + i * 0.8); }]), [60, fx => { fx.sound("brakkaStrike", 0.7); fx.dust(26, 12); fx.shake(14); fx.sparks(16, 6); }], [68, fx => fx.dust(16, 10)], ...[110, 136].map(t => [t, fx => { fx.sound("land", 2); fx.sound("huff", 3); fx.dust(12, 7); fx.snort(); }]),
      [160, fx => fx.call()], [186, fx => fx.sound("brakkaCall", 0.8)], [211, fx => { fx.sound("brakkaStrike", 1.1); fx.sound("boom", 0.7); fx.shake(26); fx.floor(340); fx.flash(560, 26); fx.dust(26, 12); fx.rocks(26); }], [240, fx => fx.snort()]],
    draw(t, a) {
      const after = rising(t, 211, 216) * (1 - rising(t, 239, 267)); for (const d of [150, 270, 390]) a.geyser(a.x + (d + 20) * a.face, (330 - d * 0.4) * after, after, 7); // the axe tears the floor open towards the opponent
    },
  },
  { // Dr. Corvin: strolls out of the fog, touches his hat, examines a vial, and clears the air with one tap of the cane
    stare: 148, blow: 223, camera: [[0, -200, -20, 1.7], [112, -10, -24, 1.95], [170, 10, -60, 2.3], [222, 0, -20, 1.85], [300, 40, -12, 1.95]],
    keys: [[0, { ...STAND, lean: 6, head: 6, n: [20, 40], f: [-10, 10], w: 30 }, { x: -330 }], ...[1, 2, 3, 4].map(i => [i * 28, { ...STAND, lean: 6, head: i % 2 ? 2 : 6, n: i % 2 ? [-6, 14] : [30, 46], f: i % 2 ? [14, 30] : [-14, 6], w: i % 2 ? -14 : 34 }, { x: -330 + i * 78, walk: true, ease: "line" }]),
      [124, { ...STAND, n: [34, 42], w: 4 }, { x: -10 }], [142, { ...STAND, lean: 4, head: 16, n: [34, 42], f: [108, 214], w: 4 }, { x: -6 }], [154, { ...STAND, lean: 16, head: 20, n: [36, 42], f: [100, 206], w: 6 }, { x: -6 }], [174, { ...STAND, lean: -4, head: -8, yaw: 56, n: [34, 42], f: [78, 150], w: 4 }, { x: 0 }], [196, { ...STAND, lean: -4, head: 4, yaw: 56, n: [34, 42], f: [80, 142], w: 4 }], [206, { ...STAND, lean: 12, yaw: 50, n: [34, 42], f: [60, 20], w: 4 }, { ease: "in" }],
      [218, { ...STAND, n: [64, 74], f: [-10, 20], w: 6 }], [223, { ...STAND, lean: 6, n: [38, 44], f: [-10, 20], w: 4 }, { ease: "in" }], [238, { ...STAND, lean: 4, n: [40, 46], f: [-10, 20], w: 4 }], [262, { ...STAND, n: [80, 100], f: [-10, 20], w: 380, ...WIDE }], [298, { w: 464 }]],
    tint: t => ["#0c1006", 0.9 * (1 - rising(t, 10, 90))],
    events: [[1, fx => fx.sound("corvinCall", 1)], ...Array.from({ length: 35 }, (_, i) => [1 + i * 6, fx => fx.fog(2)]), ...[14, 42, 70, 98].map(t => [t, fx => { fx.sound("land", 0.5); fx.sound("wood", 0.2); }]), [172, fx => fx.call()], [205, fx => { fx.sound("freeze", 0.5); fx.embers(14, 30, 3); }], [210, fx => { fx.sound("corvinStrike", 0.9); fx.fog(16); }],
      [223, fx => { fx.sound("wood", 0.9); fx.sound("thump", 0.8); fx.floor(420); fx.ring(200, -20); fx.flash(520, 26); fx.shake(10); fx.clearFog(); }], [244, fx => fx.sound("whoosh", 2)]],
    draw(t, a) {
      const after = rising(t, 223, 228) * (1 - rising(t, 251, 279)); for (const side of [-1, 1]) a.geyser(a.x + side * 160, 290 * after, after, 8);
       if (during(t, 160, 206)) { const [x, y] = a.hand("haB"), k = rising(t, 160, 172); a.glow(x, y - 12, 46 * k, 0.9); a.vial(x, y - 6, k); } },
  },
  { // Suri: one small flame, a dance that spreads it, and a leap through the fire
    stare: 34, blow: 206, camera: [[0, 0, 0, 2.3], [44, 0, -16, 1.95], [150, 0, -20, 1.6], [188, 0, -80, 1.5], [214, 0, -10, 1.85], [300, 40, -12, 1.95]],
    keys: [[0, { lean: 34, head: 20, yaw: 60, n: [10, 60], f: [70, 100], ...KNEEL }], [36, { lean: 24, head: 0, yaw: 60, n: [10, 60], f: [82, 120], ...KNEEL }], [56, { ...STAND, yaw: 20, n: [80, 90], f: [80, 90], out: 64, spin: 0 }], [104, { lean: 6, yaw: 20, n: [100, 110], f: [76, 80], out: 74, N: -0.2, F: 0.2, h: 0.9, spin: -540 }, { ease: "line" }], [146, { lean: 26, yaw: 20, n: [70, 70], f: [110, 120], out: 78, N: -0.3, F: 0.3, h: 0.7, spin: -1080 }, { ease: "out" }],
      [162, { lean: 44, yaw: 30, n: [-30, 0], f: [-20, 10], ...KNEEL, spin: -1080 }], [186, { lean: -12, head: -14, yaw: 20, n: [168, 178], f: [160, 176], N: { a: [80, -30] }, F: { a: [-20, -40] }, spin: -1440 }, { y: 150, ease: "out" }], [207, { lean: 40, yaw: 40, n: [20, 10], f: [-70, -80], ...KNEEL, F: 0.62, h: 0.44, spin: -1800 }, { y: 0, ease: "in" }], [226, { lean: 36, head: -30, yaw: 40, n: [20, 10], f: [-70, -80], ...KNEEL, F: 0.62, h: 0.44, spin: -1800 }],
      [250, { ...STAND, lean: -10, head: -14, yaw: 30, n: [150, 170], f: [130, 150], out: 40, spin: -1800 }], [270, { ...STAND, lean: -6, yaw: 30, n: [110, 170], f: [20, 60], out: 40, spin: -1800 }], [298, { spin: -1800 }]],
    events: [[2, fx => fx.sound("suriCall", 0.8)], ...[60, 84, 108, 132].map(t => [t, fx => { fx.sound("suriCall", 1); fx.sound("whoosh", 1.8); }]), ...Array.from({ length: 34 }, (_, i) => [46 + i * 3, fx => { fx.hands(2); fx.fireRing(1 + Math.floor(i / 6), 40 + i * 4); }]), [150, fx => fx.call()],
      [168, fx => { fx.strike(); fx.flash(640, 34); fx.floor(260); fx.shake(12); fx.embers(50, 60, 8); }], ...Array.from({ length: 12 }, (_, i) => [168 + i * 3, fx => { fx.embers(7, 50, 6); fx.hands(3); }]), [206, fx => { fx.sound("boom", 0.8); fx.sound("land", 2); fx.shake(18); fx.flash(620, 28); fx.floor(320); fx.fireRing(40, 170); fx.dust(10, 7); }], ...Array.from({ length: 14 }, (_, i) => [210 + i * 4, fx => fx.fireRing(3, 170)])],
    draw(t, a) {
      a.wings(rising(t, 208, 226) * (1 - rising(t, 272, 296)), t);
    },
  },
  { // Thor: comes down with the lightning, axe first, wrenches it out of the stones and lifts it for a second bolt
    stare: 112, blow: 234, camera: [[0, 60, -120, 1.35], [40, 40, -30, 1.7], [118, 0, -16, 1.8], [166, 0, -74, 1.5], [210, 0, -74, 1.45], [300, 40, -12, 1.85]],
    keys: [[0, { ...STAND, lean: 8, head: 10, n: [10, 30], f: [14, 34], w: 40 }, { x: -60, y: 620 }], [30, { ...STAND, lean: 0, n: [120, 150], f: [120, 150], w: 170, N: { a: [40, -30] }, F: { a: [60, -10] } }, { x: -10, y: 560 }], [46, { lean: 58, head: -8, yaw: 10, n: [44, 24], f: [36, 20], w: 50, N: -0.44, F: 0.56, h: 0.46 }, { x: 0, y: 0, ease: "in" }], [104, { lean: 54, head: 10, yaw: 14, n: [44, 26], f: [36, 22], w: 50, N: -0.44, F: 0.56, h: 0.47 }, { x: 0 }],
      [140, { ...STAND, lean: 10, head: -6, yaw: 40, n: [40, 60], f: [20, 36], w: 60, hold: 0, ...WIDE }], [176, { ...STAND, lean: -12, head: -26, n: [164, 178], f: [40, 70], w: 182, hold: 0, out: 30, ...WIDE, h: 0.95 }], [214, { ...STAND, lean: -14, head: -28, n: [166, 178], f: [60, 100], w: 182, hold: 0, out: 40, ...WIDE, h: 0.95 }], [236, { lean: 24, yaw: 0, n: [80, 84], f: [60, 80], w: 90, ...WIDE, h: 0.76 }, { ease: "in" }], [256, { lean: 18, yaw: -40, n: [76, 100], f: [50, 90], w: 100, ...WIDE, h: 0.8 }], [298, GUARD]],
    tint: t => ["#dff4ff", during(t, 40, 66) ? 0.8 * (1 - rising(t, 46, 66)) : during(t, 176, 216) ? 0.35 * (0.6 + 0.4 * Math.sin(t * 2.1)) : 0],
    events: [[2, fx => fx.call()], [22, fx => { fx.sound("thunder", 0.5); fx.flash(500, 12); }], [46, fx => { fx.sound("thunder", 1.2); fx.strike(); fx.shake(26); fx.flash(900, 32); fx.floor(360); fx.rocks(24); fx.dust(24, 12); fx.sparks(30, 20); }],
      ...[60, 72, 84, 96].map(t => [t, fx => { fx.embers(5, 60, 2); fx.sound("zap", 0.25); }]), [128, fx => { fx.sound("crunch", 0.8); fx.sound("land", 1); fx.dust(8, 5); fx.shake(5); }], [166, fx => fx.call()], [178, fx => { fx.sound("thunder", 1); fx.shake(18); fx.flash(760, 28); fx.sparks(26, 200); }], [196, fx => { fx.sound("zap", 0.7); fx.flash(520, 16); fx.shake(8); }],
      [234, fx => { fx.strike(); fx.sound("whoosh", 3); fx.shake(16); fx.ring(170, -90); fx.floor(320); fx.flash(560, 22); fx.dust(12, 8); }]],
    draw(t, a) {
      if (during(t, 234, 276) && t % 8 < 4) for (const d of [-340, -190, 200, 350]) a.bolt(a.x + d, -700, a.x + d * 0.85, 0, 4);
      
      if (during(t, 30, 58)) for (let i = 0; i < 3; i++) a.bolt(a.x + (i - 1) * 40, -700, a.x + 20, 0, 4 - i);
      if (during(t, 60, 110) && t % 9 < 3) a.bolt(a.x + 70 * a.face, -6, a.x + (70 + 130 * (t % 2 ? 1 : -0.7)) * a.face, 0, 1.6);
      if (during(t, 174, 192) || during(t, 194, 204) || during(t, 208, 212)) { const [x, y] = a.tip(70); for (let i = 0; i < 2; i++) a.bolt(a.x + (i ? 160 : -120), -700, x, y, 3); a.glow(x, y, 180, 1); } else if (during(t, 150, 236)) { const [x, y] = a.tip(62); a.glow(x, y, 70, 0.6); }
    },
  },
  { // Captain Winter: his shield gets here first. He runs in after it, vaults it as it bounces back, catches it behind him and brings it down
    stare: 166, blow: 218, camera: [[0, -40, -30, 1.35], [44, 60, -30, 1.35], [92, -90, -30, 1.45], [118, 10, -30, 1.5], [152, 30, -24, 1.85], [200, 20, -24, 1.85], [226, 20, -20, 1.6], [300, 40, -12, 1.95]],
    keys: [[0, { ...STAND, lean: 24, head: -12, n: [-20, 60], w: 210, f: [40, 110], h: 0.9 }, { x: -660 }], [46, { ...STAND, lean: 24, head: -12, n: [-20, 60], w: 210, f: [40, 110], h: 0.9 }, { x: -660 }], [88, { ...STAND, lean: 24, head: -12, n: [-20, 60], w: 210, f: [40, 110], h: 0.88 }, { x: -170, walk: true, ease: "line" }],
      [93, { lean: 30, head: -16, yaw: 30, n: [-30, 40], w: 210, f: [-20, 60], N: -0.4, F: 0.42, h: 0.62 }, { x: -140, ease: "out" }], [105, { lean: 30, head: 20, yaw: 20, n: [60, 130], w: 210, f: [70, 140], ...TUCK, turn: 190 }, { x: -60, y: 150, ease: "out" }], [118, { lean: 34, yaw: 30, n: [40, 60], w: 210, f: [-30, 30], ...KNEEL, turn: 360 }, { x: 14, ease: "in" }],
      [130, { lean: 22, head: -10, yaw: -30, n: [40, 90], w: 210, f: [-20, 40], ...KNEEL, h: 0.6, turn: 360 }, { x: 26, ease: "out" }], [146, { lean: 4, head: -14, yaw: -50, n: [30, 100], w: 210, f: [-70, -60], ...WIDE, turn: 360 }, { x: 28 }], [153, { lean: 10, head: -12, yaw: -56, n: [30, 100], w: 210, f: [-60, -50], ...WIDE, h: 0.8, turn: 360 }, { x: 40, ease: "out" }],
      [168, { ...STAND, ...WIDE, yaw: 40, n: [66, 100], w: 210, f: [30, 90], turn: 360 }, { x: 34 }], [180, { ...STAND, ...WIDE, yaw: 44, n: [70, 104], w: 390, f: [40, 100], turn: 360 }], [192, { ...STAND, ...WIDE, yaw: 40, n: [66, 100], w: 570, f: [40, 100], turn: 360 }, { x: 26 }],
      [208, { ...TECH.gatedrop.wind, w: 588, turn: 360 }, { x: 14, y: 60, ease: "out" }], [218, { ...TECH.gatedrop.hit, w: 576, turn: 360 }, { x: 10, ease: "in" }], [242, { ...TECH.gatedrop.past, w: 588, h: 0.5, turn: 360 }], [298, { w: 564, turn: 360 }, { x: 0 }]],
    away: [0, 152],
    events: [[2, fx => { fx.strike(); fx.sound("whoosh", 2); }], ...Array.from({ length: 20 }, (_, i) => [2 + i * 7, fx => fx.snow(3)]), ...[52, 60, 68, 76, 84].map(t => [t, fx => { fx.sound("land", 0.7); fx.dust(3); }]), [93, fx => { fx.sound("whoosh", 1.2); fx.dust(8, 5); }],
      ...[[42, 0.9], [122, 0.8]].map(([t, v]) => [t, fx => { fx.sound("blunt", v); fx.shake(9); }]), [118, fx => { fx.sound("land", 1.2); fx.dust(12, 7); fx.shake(6); }], [152, fx => { fx.sound("blunt", 1); fx.sound("thump", 0.8); fx.sparks(24, 90); fx.flash(420, 16); fx.shake(10); }],
      ...[176, 190].map(t => [t, fx => fx.sound("whoosh", 0.9)]), [218, fx => { fx.strike(); fx.sound("thump", 1.2); fx.sound("crunch", 0.7); fx.shake(22); fx.flash(800, 28); fx.floor(360); fx.floor(220); fx.snow(40); fx.sparks(40, 40); fx.dust(20, 10); }]],
    draw(t, a) {
      const after = rising(t, 218, 223) * (1 - rising(t, 246, 274)); for (const [d, lean, h] of [[-150, -50, 210], [150, 50, 210], [-260, -80, 260], [260, 80, 260]]) a.spear(a.x + d, lean, h, after);
      
      if (t >= 152) return;
      const path = [[0, -620, -190], [42, 330, -110], [104, -70, -64], [122, -330, -120], [152, -14, -128]], i = Math.max(1, path.findIndex(p => p[0] > t)), [p, q] = [path[i - 1], path[i]], u = rising(t, p[0], q[0]);
      a.shield(a.home + (p[1] + (q[1] - p[1]) * u) * a.face, p[2] + (q[2] - p[2]) * u - 34 * Math.sin(u * Math.PI), t * 0.6 * a.face); // off one side of the arena, then off the other
    },
  },
  { // Void: a hole opens in the floor, everything small falls into it, and then something comes up out of it instead
    stare: 154, blow: 211, camera: [[0, 0, -20, 1.6], [70, 0, -20, 1.75], [130, 0, -50, 1.7], [160, 0, -60, 2.05], [192, 0, -50, 1.7], [226, 10, -40, 1.45], [300, 40, -12, 1.95]],
    keys: [[0, { ...STAND, head: 30, yaw: 40, n: [6, 12], f: [6, 12], w: 12 }, { y: -270 }], [48, { ...STAND, head: 30, yaw: 40, n: [6, 12], f: [6, 12], w: 12 }, { y: -262 }], [124, { ...STAND, head: 30, yaw: 40, n: [6, 12], f: [6, 12], w: 12 }, { y: 26, ease: "line" }], [142, { ...STAND, head: 30, yaw: 40, n: [8, 14], f: [8, 14], w: 14 }, { y: 30, ease: "out" }],
      [150, { ...STAND, head: -8, yaw: 40, n: [8, 14], f: [8, 14], w: 14 }, { y: 30, ease: "in" }], [170, { ...STAND, head: -12, yaw: 40, n: [40, 60], f: [70, 90], out: 44, w: 60 }, { y: 34 }], [188, { ...STAND, head: -20, lean: -8, yaw: 40, n: [70, 90], f: [80, 100], out: 66, w: 96 }, { y: 40 }],
      [204, { ...STAND, ...WIDE, lean: -10, head: -6, yaw: 60, n: [150, 180], f: [60, 80], w: 206 }, { y: 30 }], [212, { ...TECH.riftfall.hit, w: 60 }, { y: 0, x: 16, ease: "in" }], [232, { ...TECH.riftfall.past, w: 14 }, { x: 18 }], [262, { ...STAND, yaw: 48, head: 14, n: [-12, 18], f: [20, 50], w: 50, h: 0.95 }, { x: 8 }], [298, GUARD, { x: 0 }]],
    tint: t => ["#020204", 0.9 * (1 - rising(t, 142, 154))],
    events: [[2, fx => fx.sound("voidCall", 0.9)], ...Array.from({ length: 24 }, (_, i) => [6 + i * 5, fx => fx.inward(5, 260, 0)]), ...Array.from({ length: 12 }, (_, i) => [40 + i * 8, fx => fx.smoke(2, "#07070b", 90)]), [60, fx => { fx.sound("crunch", 0.4); fx.shake(4); }], [92, fx => fx.sound("voidCall", 1.1)],
      [149, fx => { fx.sound("wood", 0.5); fx.sound("thump", 1.1); fx.flash(420, 18); fx.shake(7); fx.ring(90, -150); }], ...[168, 176, 184].map(t => [t, fx => fx.inward(16, 220, 110)]), [189, fx => { fx.sound("boom", 0.7); fx.flash(620, 22); fx.ring(210, -100); fx.shake(12); }],
      [211, fx => { fx.strike(); fx.sound("crunch", 1); fx.shake(26); fx.flash(860, 28); fx.floor(380); fx.floor(220); fx.rocks(26); fx.dust(22, 10); fx.sparks(30, 20); }]],
    draw(t, a) {
      const after = rising(t, 211, 216) * (1 - rising(t, 239, 267)); for (const side of [-1, 1]) a.hole(a.x + side * 210, -120, 74 * after, t * 2);
      
      if (t < 196) a.hole(a.x, 2, 118 * rising(t, 4, 46) * (1 - rising(t, 172, 196)), t, 0.17);
      if (during(t, 150, 204)) { const [x, y] = a.tip(56); a.glow(x, y, 90 * rising(t, 150, 188), 0.7); }
    },
  },
  { // Star X: a seal opens on the floor, a beam finds it, and he comes down inside the light without hurrying
    stare: 172, blow: 221, camera: [[0, 0, -26, 1.35], [60, 0, -56, 1.18], [150, 0, -30, 1.55], [176, 0, -50, 1.9], [206, 0, -40, 1.6], [300, 40, -12, 1.95]],
    keys: [[0, { ...STAND, ...HANG, head: 26, yaw: 30, n: [24, 40], f: [26, 44], out: 40, w: 90 }, { y: 760 }], [54, { ...STAND, ...HANG, head: 26, yaw: 30, n: [24, 40], f: [26, 44], out: 40, w: 90 }, { y: 640 }], [142, { ...STAND, ...HANG, lean: -4, head: 20, yaw: 40, n: [40, 56], f: [44, 60], out: 54, w: 100 }, { y: 34, ease: "out" }],
      [160, { ...STAND, head: 16, yaw: 44, n: [20, 50], f: [20, 60], out: 26, w: 140 }, { y: 0, ease: "in" }], [176, { ...STAND, head: -6, yaw: 44, n: [30, 80], f: [80, 150], out: 24, w: -190 }], [186, { ...STAND, lean: -4, head: -10, yaw: 50, n: [80, 96], f: [90, 140], out: 34, w: -170 }], [208, { ...STAND, lean: 2, yaw: 30, n: [84, 92], f: [70, 110], out: 40, w: 170, h: 0.94 }, { ease: "in" }], [222, { ...STAND, lean: 4, yaw: 46, n: [22, 70], f: [70, 120], w: 176, h: 0.92 }, { ease: "out" }], [262, { ...STAND, yaw: 48, head: 4, n: [20, 80], f: [84, 150], w: 174, h: 0.95 }], [298, GUARD, { x: 0 }]],
    tint: t => ["#ffd0f0", 0.6 * (1 - rising(t, 130, 172))],
    events: [[3, fx => fx.sound("starxCall", 1)], [34, fx => { fx.sound("starxStrike", 0.9); fx.flash(620, 30); fx.shake(6); fx.floor(260); }], ...Array.from({ length: 16 }, (_, i) => [44 + i * 6, fx => fx.embers(4, 70, 1.4)]), [96, fx => fx.sound("starxCall", 0.7)],
      [160, fx => { fx.sound("land", 0.8); fx.floor(200); fx.flash(360, 18); fx.dust(6, 5); }], [178, fx => { fx.sound("zap", 0.4); fx.embers(16, 40, 4); }], ...[190, 197, 204].map(t => [t, fx => fx.sound("whoosh", 1.4)]), [221, fx => { fx.strike(); fx.sound("boom", 0.6); fx.sound("wood", 0.8); fx.floor(320); fx.flash(640, 24); fx.shake(14); fx.embers(30, 80, 6); }]],
    draw(t, a) {
      const after = rising(t, 221, 226) * (1 - rising(t, 249, 277)); for (const side of [-1, 1]) { a.pillar(a.x + side * 190, 40 * after, after, t); a.sigil(a.x + side * 190, -150, 74 * after, t, after); }
      
      a.sigil(a.x, 2, 120 * rising(t, 2, 30) * (1 + 0.2 * rising(t, 221, 240)), t, 1 - rising(t, 221, 246), 0.2); a.pillar(a.x, 74 * rising(t, 30, 42) * (1 - 0.9 * rising(t, 144, 168)), (0.85 - 0.5 * rising(t, 52, 84)) * (1 - rising(t, 150, 170)), t);
      if (during(t, 172, 240)) { const [x, y] = a.tip(79); a.glow(x, y, 120 * rising(t, 172, 184), 0.7 * (1 - rising(t, 224, 240))); }
    },
  },
];

// ----- Reading a script, for entrances and for the finishing moves in finishers.js -----
// Turns the list of keys into poses for one body
function readScript(keys, guard, d) {
  return keys.reduce((list, [at, pose, extra = {}]) => {
    const last = list[list.length - 1] || { x: 0, y: 0 };
    const p = poseFrom(pose, guard, d); // turns and weapons that are not mentioned stay the way they were, instead of unwinding
    if (last.pose) { if (pose.turn === undefined) p[11] = nearest(0, last.pose[11]); if (pose.w === undefined) p[10] = nearest(p[10], last.pose[10]); if (pose.spin === undefined) p.spin = nearest(0, last.pose.spin); }
    list.push({ at, pose: p, x: extra.x ?? last.x, y: extra.y ?? 0, walk: !!extra.walk, ease: extra.ease }); return list;
  }, []);
}
// Everything about a body at one moment. `e` says when it is hidden, tinted or shaking
function scriptAt(e, keys, t) {
  let i = keys.findIndex(k => k.at > t); if (i < 0) i = keys.length - 1; i = Math.max(1, i);
  const a = keys[i - 1], b = keys[i], u = unit((t - a.at) / (b.at - a.at)), q = b.ease === "in" ? u * u : b.ease === "out" ? 1 - (1 - u) ** 2 : b.ease === "line" ? u : smooth(u), mid = (p, r) => p + (r - p) * q;
  const pose = a.pose.map((v, k) => mid(v, b.pose[k]));
  return { pose, hold: mid(a.pose.hold, b.pose.hold), spin: mid(a.pose.spin, b.pose.spin), x: b.walk ? a.x + (b.x - a.x) * u : mid(a.x, b.x), y: mid(a.y, b.y), walk: b.walk && u < 1, hidden: (e.hide || []).some(([p, r]) => during(t, p, r)), away: !!e.away && during(t, ...e.away), tint: e.tint ? e.tint(t) : ["#000", 0], shake: e.jitter ? e.jitter(t) : 0 };
}
function scriptCamera(list, t) {
  let i = list.findIndex(k => k[0] > t); if (i < 0) i = list.length - 1; i = Math.max(1, i);
  const a = list[i - 1], b = list[i], q = smooth(unit((t - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * q);
}

const entranceCache = [];
function entranceAt(char, t, guard, d) { return scriptAt(ENTRANCES[char], (entranceCache[char] ??= readScript(ENTRANCES[char].keys, guard, d)), t); }
function entranceCamera(char, t) { return scriptCamera(ENTRANCES[char].camera, t); }
