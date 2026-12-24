/*
 * acting.js: everything a fighter does besides attacking: taking hits, dodging, falling, getting up, small habits
 * while waiting, and celebrating. Attacks are in moves.js, entrances in entrances.js. None of this changes the rules.
 *
 * A clip is a list of keys: [frame, pose, height off the ground]. Poses are described as in moves.js; the body glides
 * from one key to the next, and {} is the fighter's own guard.
 */
const ACROBAT = new Set([3, 5, 9]), HEAVY = new Set([2, 7, 10]);
const HANDS_UP = { n: [168, 178], f: [164, 176] }, FLAT = { N: { a: [14, -10] }, F: { a: [2, -14] } };

const CLIPS = {
  // ----- Dodging (20 frames) -----
  slip: [[0, {}], [5, { lean: -28, head: -8, yaw: 62, n: [30, 124], f: [74, 120], N: -0.62, F: [0.4, 0.1], h: 0.72 }, 5], [13, { lean: -4, yaw: 56, n: [34, 110], f: [66, 112], N: -0.46, F: 0.5, h: 0.72 }], [20, {}]],
  handspring: [[0, {}], [5, { lean: -34, head: -20, yaw: 20, ...HANDS_UP, N: { a: [30, -20] }, F: { a: [50, 10] }, turn: -56 }, 12], [10, { lean: -16, head: -20, yaw: 20, ...HANDS_UP, N: { a: [-30, -50] }, F: { a: [60, 40] }, turn: -186 }, 8], [15, { lean: 20, yaw: 20, n: [120, 150], f: [110, 140], ...TUCK, turn: -308 }, 16], [20, { turn: -360 }]],
  drift: [[0, {}], [6, { lean: 18, head: -12, yaw: 30, n: [60, 70], f: [70, 80], out: 60, N: { a: [20, -30] }, F: { a: [44, -6] } }, 20], [14, { lean: 8, head: -6, yaw: 34, n: [50, 80], f: [64, 90], out: 48, N: { a: [4, -30] }, F: { a: [30, -4] } }, 16], [20, {}]],
  rush: [[0, {}], [4, { lean: 40, head: -22, yaw: 60, n: [-34, 34], f: [44, 118], N: [-0.72, 0.18], F: 0.52, h: 0.74 }], [10, { lean: 38, head: -22, yaw: 0, n: [30, 116], f: [-30, 40], N: [0.4, 0.2], F: [-0.5, 0.06], h: 0.8 }, 4], [16, { lean: 26, head: -12, N: -0.4, F: 0.46, h: 0.78 }], [20, {}]],
  roll: [[0, {}], [4, { lean: 62, head: 30, yaw: 20, n: [80, 60], f: [84, 64], ...TUCK, turn: 50 }], [10, { lean: 70, head: 34, yaw: 20, n: [60, 130], f: [60, 130], N: { a: [120, -30] }, F: { a: [124, -28] }, turn: 210 }], [15, { lean: 50, head: 6, yaw: 30, n: [40, 110], f: [50, 110], ...SINK, turn: 346 }], [20, { turn: 360 }]],

  // ----- Getting up (16 frames) -----
  kipup: [[0, { lean: 6, head: 10, yaw: 20, n: [150, 200], f: [150, 200], N: { a: [100, 50] }, F: { a: [104, 60] }, turn: -96 }], [5, { lean: -24, head: -20, yaw: 20, n: [170, 190], f: [168, 188], N: { a: [30, -20] }, F: { a: [40, -10] }, turn: -58 }, 16], [10, { lean: -14, head: -8, yaw: 30, n: [120, 140], f: [110, 130], ...SINK, turn: -8 }, 12], [16, {}]],
  pushup: [[0, { lean: -8, head: -20, yaw: 10, n: [70, 120], f: [70, 120], ...FLAT, turn: 88, spin: 180 }], [6, { lean: 30, head: -20, yaw: 20, n: [56, 40], f: [50, 36], N: { a: [70, -50] }, F: { a: [10, -60] }, turn: 34, spin: 180 }], [11, { lean: 34, yaw: 30, n: [40, 90], f: [50, 96], ...SINK, spin: 270 }], [16, { spin: 360 }]],

  // ----- Habits while waiting (90 frames). The feet stay where they are. -----
  habit0: [[0, {}], [22, { yaw: 30, n: [60, 70], w: 200, head: 6 }], [40, { yaw: 24, n: [70, 84], w: 420, head: 4 }], [56, { yaw: 40, n: [24, 40], w: 400, f: [70, 130], head: -6 }], [72, { w: 470 }], [90, { w: 488 }]],
  habit1: [[0, {}], [20, { lean: -6, head: -10, n: [70, 130], f: [96, 150], out: 40 }], [40, { lean: 4, head: 8, n: [96, 140], f: [60, 110], out: 52 }], [60, { lean: -4, head: -6, n: [56, 110], f: [100, 150], out: 40 }], [90, {}]],
  habit2: [[0, {}], [20, { yaw: 26, n: [44, 146], f: [16, 50], w: 214 }], [44, { yaw: 26, head: -14, n: [44, 146], f: [16, 50], w: 214 }], [56, { yaw: 30, head: 10, n: [40, 140], f: [10, 40], w: 208 }], [72, { yaw: 24, n: [48, 100], w: 170, hold: 1 }], [90, {}]], // rests the hammer on his shoulder
  habit3: [[0, {}], [14, { head: 18, n: [10, 60], f: [20, 70] }], [26, { head: -26, n: [8, 50], f: [18, 60] }], [40, { yaw: 60, f: [86, 96], n: [20, 120] }], [48, { yaw: 60, f: [86, 156], n: [20, 120] }], [56, { yaw: 60, f: [86, 96], n: [20, 120] }], [64, { yaw: 60, f: [86, 156], n: [20, 120] }], [90, {}]],
  habit4: [[0, {}], [24, { lean: 0, head: 6, yaw: 50, n: [20, 118], f: [20, 40], w: 214 }], [58, { lean: -2, head: -14, yaw: 54, n: [22, 122], f: [16, 34], w: 218 }], [74, { n: [60, 80], w: 120 }], [90, {}]],
  habit5: [[0, {}], [16, { lean: -10, head: 24, yaw: 60, n: [30, 116], f: [30, 116], out: 62 }], [26, { lean: 6, head: -10, yaw: 60, n: [24, 90], f: [24, 90], out: 40 }], [36, { lean: -8, head: -24, yaw: 60, n: [30, 120], f: [30, 120], out: 62 }], [52, { lean: 34, head: -10, yaw: 10, n: [70, 50], f: [-50, -20] }], [70, { lean: -6, head: 10 }], [90, {}]],
  habit6: [[0, {}], ...[12, 32, 52].flatMap(t => [[t, { yaw: 50, n: [96, 160], f: [40, 70], out: 24 }], [t + 6, { yaw: 40, lean: 20, n: [52, 66], f: [50, 90], out: 20 }], [t + 10, { yaw: 40, n: [40, 80], f: [96, 160], out: 24 }], [t + 16, { yaw: 50, lean: 20, n: [44, 86], f: [52, 66], out: 20 }]]), [90, {}]],
  habit7: [[0, {}], [16, { lean: 6, head: -20, yaw: 50, n: [30, 120], f: [60, 40], out: 50 }], [22, { lean: 14, head: -8, yaw: 50, n: [24, 134], f: [50, 30], out: 24 }], [32, { lean: 6, head: -20, yaw: 50, n: [30, 120], f: [60, 40], out: 50 }], [38, { lean: 14, head: -8, yaw: 50, n: [24, 134], f: [50, 30], out: 24 }], [58, { lean: 40, head: -30, n: [-10, 40], f: [0, 50], out: 40 }], [70, { lean: 34, head: -14, n: [-6, 44], f: [4, 54], out: 40 }], [90, {}]],
  habit8: [[0, {}], [20, { lean: 2, head: 10, f: [106, 212], w: 40, n: [30, 40] }], [34, { lean: 14, head: 18, f: [100, 204], w: 30, n: [30, 40] }], [50, { lean: 0, head: -4, f: [60, 80], w: 40, n: [40, 60] }], [66, { n: [70, 80], w: 200, f: [-34, 30] }], [90, { w: 464 }]],
  habit9: [[0, {}], [20, { lean: -8, head: -8, yaw: 20, n: [120, 160], f: [40, 60], out: 50 }], [42, { lean: 6, head: 6, yaw: 60, n: [40, 60], f: [120, 160], out: 50 }], [64, { lean: -4, head: -8, yaw: 10, n: [96, 120], f: [80, 100], out: 60 }], [90, {}]],
  habit10: [[0, {}], [20, { yaw: 30, head: -22, lean: -4, n: [60, 100], f: [20, 40], w: 178, hold: 0 }], [48, { yaw: 30, head: -26, lean: -6, n: [150, 172], f: [16, 34], w: 182, hold: 0 }], [62, { yaw: 30, head: -20, n: [140, 164], f: [16, 34], w: 180, hold: 0 }], [90, {}]], // lifts the axe and listens to the sky
  habit11: [[0, {}], [16, { yaw: 46, n: [66, 104], w: 150 }], [30, { yaw: 40, n: [70, 100], w: 330 }], [44, { yaw: 46, n: [66, 104], w: 510 }], [58, { yaw: 34, head: 4, n: [40, 120], f: [84, 124], w: 552 }], [66, { yaw: 40, f: [66, 104], w: 560 }], [90, { w: 564 }]], // rolls the hammer once round in the fist
  habit12: [[0, {}], [18, { head: 34, lean: 2 }], [26, { head: -30, lean: -4 }], [44, { head: -30, lean: -4, f: [96, 100], out: 30 }], [60, { head: 16, f: [84, 156], out: 30 }], [68, { head: 16, f: [84, 156], out: 30 }], [90, {}]], // the head tips too far, and a hand closes on nothing
  habit13: [[0, {}], [22, { head: -8, f: [70, 132], out: 34 }], [40, { head: 14, f: [84, 168], out: 30 }], [54, { head: 6, f: [96, 150], out: 40 }], [66, { head: 14, f: [84, 168], out: 30 }], [90, {}]], // turns a small star over in his palm

  // ----- Winning. The last pose is held. -----
  win0: [[0, {}], [16, { ...WIN_STAND(), n: [150, 170], w: 200 }], [26, { ...WIN_STAND(), lean: 20, n: [40, 30], w: 20 }], [44, { ...WIN_STAND(), n: [60, 110], w: 210, head: 14 }], [64, { ...WIN_STAND(), head: 20, n: [20, 110], f: [20, 90], w: -40 }]], // flicks the blade clean and puts it away
  win1: [[0, {}], [24, { ...WIN_STAND(), lean: -12, head: -22, n: [110, 140], f: [110, 140], out: 60, N: { a: [6, -20] }, F: { a: [20, -8] } }, 30], [60, { ...WIN_STAND(), lean: -16, head: -30, n: [130, 160], f: [130, 160], out: 70, N: { a: [4, -24] }, F: { a: [22, -10] } }, 54], [84, { ...WIN_STAND(), lean: -8, head: -6, n: [60, 100], f: [66, 104], out: 60, N: { a: [4, -20] }, F: { a: [20, -8] } }, 44]],
  win2: [[0, {}], [14, { lean: -20, head: -20, n: [150, 190], f: [146, 186], out: 40, N: -0.4, F: 0.4, h: 0.96 }], [22, { lean: 36, n: [50, 30], f: [46, 28], N: -0.4, F: 0.4, h: 0.72 }], [40, { lean: -20, head: -20, n: [150, 190], f: [146, 186], out: 40, N: -0.4, F: 0.4, h: 0.96 }], [48, { lean: 36, n: [50, 30], f: [46, 28], N: -0.4, F: 0.4, h: 0.72 }], [72, { lean: -18, head: -26, n: [70, 150], f: [70, 150], out: 74, N: -0.36, F: 0.36, h: 0.94 }]],
  win3: [[0, {}], [10, { lean: 30, n: [-40, -10], f: [-40, -10], ...SINK }], [22, { lean: -10, head: -20, ...HANDS_UP, ...TUCK, turn: -170 }, 86], [36, { lean: 10, n: [100, 140], f: [100, 140], ...SINK, turn: -360 }], [58, { ...WIN_STAND(), lean: -6, head: 8, n: [40, 170], f: [10, 20], out: 40, turn: -360 }]],
  win4: [[0, {}], [20, { ...WIN_STAND(), n: [150, 172], w: 180, head: -16 }], [46, { ...WIN_STAND(), n: [160, 176], w: 178, head: -24, lean: -8 }], [70, { ...WIN_STAND(), n: [40, 60], f: [46, 70], w: 0, head: 10 }]],
  win5: [[0, {}], [12, { ...WIN_STAND(), lean: -14, head: -24, n: [30, 130], f: [30, 130], out: 60 }], [20, { ...WIN_STAND(), lean: 2, head: -4, n: [24, 110], f: [24, 110], out: 46 }], [28, { ...WIN_STAND(), lean: -14, head: -24, n: [30, 130], f: [30, 130], out: 60 }], [40, { ...WIN_STAND(), n: [150, 172] }], [60, { lean: 84, head: -10, yaw: 30, n: [70, 40], f: [-80, -60], N: -0.46, F: 0.2, h: 0.86 }], [84, { lean: 78, head: -40, yaw: 30, n: [70, 40], f: [-80, -60], N: -0.46, F: 0.2, h: 0.86 }]],
  win6: [[0, {}], ...[10, 26, 42].flatMap(t => [[t, { ...WIN_STAND(), n: [130, 186], f: [40, 80], h: 0.9 }], [t + 8, { ...WIN_STAND(), n: [46, 60], f: [130, 186], h: 0.84, lean: 14 }]]), [66, { ...WIN_STAND(), n: [150, 172], f: [144, 168], out: 40, head: -18, lean: -8 }]],
  win7: [[0, {}], [16, { lean: 40, head: 10, n: [20, 50], f: [24, 54], out: 30, N: -0.36, F: 0.36, h: 0.8 }], [34, { lean: -26, head: -34, n: [110, 150], f: [106, 146], out: 70, N: -0.36, F: 0.36, h: 0.95 }], [62, { lean: -26, head: -36, n: [114, 156], f: [110, 152], out: 72, N: -0.36, F: 0.36, h: 0.95 }], [84, { lean: 4, head: -6, n: [30, 130], f: [20, 50], out: 40, N: -0.3, F: 0.3, h: 0.96 }]],
  win8: [[0, {}], [18, { ...WIN_STAND(), n: [40, 50], w: 10 }], [36, { ...WIN_STAND(), n: [40, 50], f: [106, 212], w: 10, head: 14 }], [56, { ...WIN_STAND(), lean: 40, head: 10, n: [40, 46], f: [70, 60], w: 10 }], [84, { ...WIN_STAND(), n: [40, 50], f: [40, 60], w: 8, head: 4 }]],
  win9: [[0, {}], [16, { ...WIN_STAND(), n: [90, 90], f: [90, 90], out: 66, spin: 0 }], [54, { ...WIN_STAND(), n: [130, 150], f: [120, 140], out: 60, spin: -720 }], [76, { ...WIN_STAND(), lean: -10, head: -16, n: [160, 176], f: [40, 120], out: 40, spin: -720 }]],
  win10: [[0, {}], [16, { ...WIN_STAND(), lean: 14, n: [30, 40], f: [20, 40], w: 40 }], [36, { ...WIN_STAND(), lean: -10, head: -20, n: [160, 176], f: [30, 60], w: 182, out: 26 }], [60, { ...WIN_STAND(), lean: -12, head: -26, n: [164, 178], f: [100, 150], w: 182, out: 46 }], [90, { ...WIN_STAND(), lean: -6, head: -14, n: [160, 176], f: [10, 30], w: 180, out: 26 }]], // the axe up into the lightning
  win11: [[0, {}], [14, { ...WIN_STAND(), n: [110, 140], w: 330, f: [40, 80], lean: -8 }], [24, { ...WIN_STAND(), lean: 16, n: [34, 30], w: 364, f: [50, 90], h: 0.92 }], [44, { ...WIN_STAND(), n: [24, 34], w: 362, f: [156, 172], out: 30, head: -20, lean: -8 }], [84, { ...WIN_STAND(), n: [24, 34], w: 362, f: [150, 168], out: 30, head: -14, lean: -5 }]], // rests the hammer on the floor and lifts the shield to the sky
  win12: [[0, {}], [18, { ...WIN_STAND(), head: 24, n: [-6, 10], f: [6, 16], w: 30 }], [44, { ...WIN_STAND(), lean: -10, head: -26, n: [50, 64], f: [-46, -34], out: 50, w: 70, N: { a: [-8, -26] }, F: { a: [8, -18] } }, 34], [66, { ...WIN_STAND(), lean: -12, head: -30, n: [56, 72], f: [-52, -38], out: 54, w: 76, N: { a: [-10, -30] }, F: { a: [8, -20] } }, 40], [88, { ...WIN_STAND(), lean: -10, head: -22, n: [52, 67], f: [-48, -36], out: 52, w: 74, N: { a: [-10, -28] }, F: { a: [8, -20] } }, 36]], // leaves the floor, arms open
  win13: [[0, {}], [20, { ...WIN_STAND(), head: 8, n: [26, 80], f: [20, 90], w: 176 }], [44, { ...WIN_STAND(), lean: -8, head: -18, n: [34, 88], f: [140, 168], out: 34, w: 177, N: { a: [-14, -40] }, F: { a: [16, -30] } }, 52], [66, { ...WIN_STAND(), lean: -10, head: -22, n: [36, 90], f: [150, 176], out: 36, w: 178, N: { a: [-16, -44] }, F: { a: [18, -34] } }, 60], [88, { ...WIN_STAND(), lean: -8, head: -16, n: [34, 88], f: [142, 170], out: 34, w: 177, N: { a: [-14, -40] }, F: { a: [16, -30] } }, 53]], // rises, one hand open to the stars
};
function WIN_STAND() { return { lean: -2, head: -4, yaw: 40, n: [8, 20], f: [8, 22], N: -0.14, F: 0.14, h: 0.985, out: 16 }; }

const clipCache = new Map();
// The pose at one moment of a clip, with `spin` and `hop`
function clipAt(char, name, t, guard, d) {
  const id = `${char}:${name}`;
  if (!clipCache.has(id)) {
    let last = null;
    clipCache.set(id, CLIPS[name].map(([at, o, up = 0]) => {
      const p = poseFrom(o, guard, d); // turns and weapons that are not mentioned stay the way they were, instead of unwinding
      if (last) { if (o.turn === undefined) p[11] = nearest(0, last[11]); if (o.w === undefined) p[10] = nearest(p[10], last[10]); if (o.spin === undefined) p.spin = nearest(0, last.spin); }
      p.hop = up; last = p; return { at, p };
    }));
  }
  const keys = clipCache.get(id); let i = keys.findIndex(k => k.at > t); if (i < 0) i = keys.length - 1; i = Math.max(1, i);
  const a = keys[i - 1], b = keys[i], q = smooth(unit((t - a.at) / (b.at - a.at))), out = a.p.map((v, k) => v + (b.p[k] - v) * q);
  out.spin = a.p.spin + (b.p.spin - a.p.spin) * q; out.hop = a.p.hop + (b.p.hop - a.p.hop) * q; out.hold = a.p.hold + (b.p.hold - a.p.hold) * q;
  return out;
}
const nearest = (angle, to) => angle + Math.round((to - angle) / 360) * 360; // the same direction, in the whole turn closest to `to`

const dodgeOf = (char, back) => ACROBAT.has(char) ? (back ? "handspring" : "roll") : char === 1 ? "drift" : back ? "slip" : "rush";

// ===== Taking hits =====

const HURT = {
  head: { lean: -26, head: -34, yaw: 76, n: [10, 60], f: [70, 60], out: 34, N: -0.5, F: 0.34, h: 0.88 },
  turned: { lean: -8, head: 26, yaw: -58, n: [40, 20], f: [-20, 30], out: 40, N: -0.42, F: 0.42, h: 0.84 },          // the face whipped to the side
  chin: { lean: -34, head: -52, yaw: 34, n: [-20, 20], f: [40, 30], out: 46, N: -0.4, F: [0.3, 0.1], h: 0.96 },
  belly: { lean: 40, head: 12, yaw: 20, n: [40, 104], f: [46, 110], N: -0.5, F: 0.2, h: 0.8 },
  fold: { lean: 64, head: -14, yaw: 14, n: [70, 50], f: [76, 56], N: [-0.4, 0.06], F: 0.16, h: 0.76 },               // lifted off the heels, arms flung forward
  legs: { lean: 26, head: -14, yaw: 50, n: [50, 40], f: [80, 60], out: 40, N: -0.44, F: [0.1, 0.24], h: 0.76 },
  dip: { lean: 34, head: 16, yaw: 60, n: [20, 30], f: [60, 50], out: 50, N: [-0.5, 0.05], F: 0.34, h: 0.58 },          // one knee gives way
  reel: { lean: -40, head: -30, yaw: 90, n: [70, 40], f: [110, 80], out: 60, N: -0.66, F: [0.42, 0.14], h: 0.8 },
  spun: { lean: 10, head: 20, yaw: 0, n: [60, 40], f: [50, 30], out: 66, N: -0.4, F: 0.36, h: 0.82 },                  // knocked right round
};
const LANDS = { belly: "bash cleave buttend twinfall bodyhook knee kneeup side snap thrust farthrust shoulder palms halfmoon bodyslam", chin: "bashrise uppercut uplift palmrise flash highsnap riser risekick toss",
  turned: "rimshot thunderclap hookpull twirl scissor hook cross slap claw round high crescent heelhook chop club backfist reverse elbow", legs: "sweep lowspin lowkick lowcut lowblow stomp" };
const LANDED = Object.fromEntries(Object.entries(LANDS).flatMap(([k, names]) => names.split(" ").map(n => [n, k])));
// How a blow is taken: from what struck, how hard, and a little variety
function reaction(tech, move, heavy, seq) {
  const at = move === "low" ? "legs" : LANDED[tech] || (heavy ? "reel" : "head");
  if (!heavy) return at === "legs" && seq % 2 ? "dip" : at;
  return at === "belly" ? "fold" : at === "turned" ? "spun" : at === "legs" || seq % 3 === 2 ? "dip" : at;
}
// How they go down: on the back, turned round onto the face, or head over heels
const fallOf = (char, seq) => (HEAVY.has(char) ? ["back", "face"][seq % 2] : ["back", "face", "flip"][seq % 3]);
