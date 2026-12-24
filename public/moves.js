/*
 * moves.js: how every attack looks. The rules (damage, speed, reach) are in sim.js; this is only the acting.
 *
 * An attack is three key poses. The body coils (wind), drives through the target (hit), and is carried on by
 * its own weight (past), then settles back on guard. In between, hips and chest move first and the hand, foot
 * or blade follows a moment later, the way real blows travel up from the floor.
 *
 * In a pose:
 *   lean, head   degrees forward                    yaw    chest turned to the camera (+) or away (-)
 *   n, f         near and far arm [upper, lower]: 0 hangs down, 90 points at the opponent, 180 points up
 *   N, F         near and far leg. A number is where the foot stands, in leg lengths ahead of the hips; [x, up] lifts it;
 *                { a: [thigh, shin] } gives angles instead, for kicks and jumps
 *   h            how high the hips are, 1 is straight legs      out    elbows away from the body
 *   w            weapon angle          turn   somersault          spin   turning round on the spot
 *   hold         1: the other hand is on a heavy weapon too. It is in the guard, and in attacks made with the weapon
 * Anything left out stays as in the fighter's own guard.
 *   limb: what does the hitting (n, f, N, F, w, butt for the other end of the weapon, head, elbow, knee, shoulder)   plant: the foot that keeps its place on the floor   hop: height of the leap
 */
const BACK = { N: -0.5, F: 0.32, h: 0.86 }, LUNGE = { N: [-0.62, 0.07], F: 0.5, h: 0.78 }, DEEP = { N: [-0.72, 0.12], F: 0.62, h: 0.67 },
  SINK = { N: -0.36, F: 0.44, h: 0.52 }, TALL = { N: [-0.3, 0.05], F: 0.26, h: 0.95 }, TUCK = { N: { a: [30, -70] }, F: { a: [84, -28] } }, TRAIL = { N: { a: [-40, -82] }, F: { a: [48, -44] } };

const TECH = {
  // ----- Hands -----
  jab: { limb: "f", wind: { lean: 6, yaw: 30, f: [36, 144], n: [30, 138], h: 0.9 }, hit: { lean: 18, yaw: 68, f: [88, 91], n: [28, 144], N: -0.56, F: 0.42, h: 0.85 }, past: { lean: 14, yaw: 58, f: [78, 106], n: [30, 140], N: -0.52, F: 0.38, h: 0.87 } },
  cross: { limb: "n", wind: { lean: 2, yaw: 66, n: [-14, 116], f: [72, 118], ...BACK }, hit: { lean: 26, yaw: -30, n: [90, 90], f: [36, 142], ...LUNGE }, past: { lean: 32, yaw: -46, n: [78, 66], f: [40, 140], ...LUNGE } },
  hook: { limb: "n", wind: { lean: -4, yaw: 74, n: [30, 104], f: [60, 120], out: 58, ...BACK }, hit: { lean: 16, yaw: -28, n: [86, 112], f: [40, 136], out: 50, N: [-0.48, 0.08], F: 0.4, h: 0.83 }, past: { lean: 20, yaw: -66, n: [82, 152], f: [40, 130], out: 40, N: [-0.46, 0.1], F: 0.4, h: 0.83 } },
  bodyhook: { limb: "n", wind: { lean: 28, yaw: 68, n: [-26, 54], f: [66, 124], N: -0.44, F: 0.36, h: 0.72 }, hit: { lean: 24, yaw: -20, n: [64, 98], f: [36, 138], ...LUNGE }, past: { lean: 4, yaw: -46, n: [104, 146], f: [30, 130], N: [-0.5, 0.08], F: 0.42, h: 0.86 } },
  elbow: { limb: "elbow", wind: { lean: -2, yaw: 74, n: [20, 150], f: [84, 96], ...BACK }, hit: { lean: 28, yaw: -36, n: [98, 222], f: [20, 100], ...LUNGE }, past: { lean: 32, yaw: -62, n: [116, 236], f: [10, 90], ...LUNGE } },
  overhand: { limb: "n", wind: { lean: -20, yaw: 72, n: [158, 214], f: [84, 98], N: -0.52, F: [0.4, 0.1], h: 0.88 }, hit: { lean: 40, yaw: -30, n: [84, 72], f: [-24, 40], ...DEEP }, past: { lean: 54, yaw: -50, n: [36, 18], f: [-40, 20], ...DEEP } },
  hammer: { limb: "n", wind: { lean: -26, head: -10, yaw: 14, n: [178, 210], f: [170, 206], N: -0.46, F: [0.34, 0.08], h: 0.93 }, hit: { lean: 44, yaw: -2, n: [76, 66], f: [70, 62], ...DEEP }, past: { lean: 60, yaw: -2, n: [32, 14], f: [28, 12], ...DEEP, h: 0.62 } },
  drums: { limb: "n", wind: { lean: -14, yaw: 58, n: [172, 214], f: [96, 130], ...BACK }, hit: { lean: 30, yaw: -26, n: [82, 70], f: [150, 200], ...LUNGE }, past: { lean: 34, yaw: 34, n: [34, 60], f: [74, 60], ...LUNGE } },
  uppercut: { limb: "n", wind: { lean: 36, yaw: 66, n: [-28, 46], f: [72, 120], ...SINK }, hit: { lean: -6, head: -14, yaw: -28, n: [126, 164], f: [6, 90], N: [-0.36, 0.12], F: 0.3, h: 0.96 }, past: { lean: -18, head: -22, yaw: -48, n: [166, 184], f: [-10, 70], N: [-0.28, 0.12], F: 0.2, h: 1 } },
  backfist: { limb: "n", wind: { lean: 8, yaw: 10, n: [56, 158], f: [60, 150], h: 0.82, spin: -80 }, hit: { lean: 10, yaw: -14, n: [90, 88], f: [-30, 20], out: 30, ...LUNGE, spin: -338 }, past: { lean: 12, yaw: -40, n: [80, 60], f: [-40, 10], out: 34, ...LUNGE, spin: -384 }, end: -360 },
  palms: { limb: "n", wind: { lean: -10, yaw: 26, n: [12, 134], f: [24, 138], ...BACK }, hit: { lean: 32, yaw: 4, n: [88, 94], f: [86, 92], ...DEEP }, past: { lean: 34, yaw: 4, n: [94, 102], f: [92, 100], ...DEEP } },
  claw: { limb: "n", wind: { lean: -8, yaw: 74, n: [128, 206], f: [50, 90], out: 42, ...BACK }, hit: { lean: 24, yaw: -30, n: [82, 76], f: [0, 60], out: 30, ...LUNGE }, past: { lean: 30, yaw: -58, n: [16, 22], f: [-20, 50], out: 24, ...LUNGE } },
  slap: { limb: "n", wind: { lean: 10, yaw: -50, n: [70, 170], f: [30, 60], h: 0.88 }, hit: { lean: 8, yaw: 24, n: [92, 96], f: [-20, 20], out: 40, N: -0.5, F: 0.44, h: 0.86 }, past: { lean: -4, yaw: 72, n: [104, 100], f: [-30, 20], out: 64, N: -0.5, F: 0.44, h: 0.88 } },
  drag: { limb: "n", wind: { lean: -16, head: -10, yaw: 40, n: [150, 178], f: [140, 170], out: 26, ...BACK }, hit: { lean: 26, yaw: -10, n: [98, 84], f: [88, 72], out: 10, ...LUNGE }, past: { lean: 46, head: -14, yaw: -24, n: [24, 40], f: [10, 60], out: 16, ...DEEP } },
  burst: { limb: "f", wind: { lean: 26, head: 16, yaw: 20, n: [60, 150], f: [70, 160], out: -8, N: -0.24, F: 0.24, h: 0.74 }, hit: { lean: -6, head: -12, yaw: 30, n: [100, 100], f: [92, 90], out: 58, N: -0.4, F: 0.4, h: 0.9 }, past: { lean: -14, head: -22, yaw: 36, n: [116, 124], f: [104, 104], out: 76, N: -0.42, F: 0.42, h: 0.92 } },
  whirl: { limb: "n", wind: { lean: 14, yaw: 40, n: [40, 90], f: [40, 90], out: 20, h: 0.8, spin: -70 }, hit: { lean: 6, yaw: 0, n: [92, 92], f: [94, 92], out: 62, h: 0.88, N: -0.4, F: 0.4, spin: -330 }, past: { lean: 0, yaw: -10, n: [100, 110], f: [100, 110], out: 66, h: 0.92, N: -0.36, F: 0.34, spin: -388 }, end: -360 },
  uplift: { limb: "n", wind: { lean: 30, yaw: 30, n: [6, 36], f: [10, 40], ...SINK }, hit: { lean: -8, head: -14, yaw: 12, n: [130, 158], f: [126, 152], ...TALL }, past: { lean: -16, head: -22, yaw: 12, n: [164, 180], f: [160, 176], out: 30, ...TALL, h: 1 } },
  glide: { limb: "n", hop: 16, wind: { lean: -14, yaw: 40, n: [-34, 40], f: [-24, 50], N: { a: [-10, -60] }, F: { a: [44, -30] } }, hit: { lean: 50, head: -20, yaw: 6, n: [84, 86], f: [88, 90], N: { a: [-56, -78] }, F: { a: [-26, -66] } }, past: { lean: 40, head: -14, yaw: 6, n: [94, 100], f: [96, 104], ...LUNGE } },
  shoulder: { limb: "shoulder", wind: { lean: 2, yaw: 40, n: [0, 80], f: [30, 130], ...BACK }, hit: { lean: 44, head: -20, yaw: 82, n: [-10, 50], f: [40, 160], ...DEEP }, past: { lean: 50, head: -22, yaw: 86, n: [-20, 40], f: [46, 164], ...DEEP } },
  headbutt: { limb: "head", wind: { lean: -28, head: -26, yaw: 20, n: [70, 70], f: [76, 78], ...BACK }, hit: { lean: 50, head: 18, yaw: 6, n: [10, 80], f: [4, 70], ...LUNGE }, past: { lean: 58, head: 24, yaw: 4, n: [-10, 70], f: [-16, 60], ...DEEP } },
  clap: { limb: "n", wind: { lean: -16, yaw: 24, n: [98, 78], f: [84, 70], out: 84, ...BACK }, hit: { lean: 30, yaw: 4, n: [90, 92], f: [90, 92], out: 2, ...DEEP }, past: { lean: 36, yaw: 4, n: [80, 86], f: [80, 86], out: 2, ...DEEP } },
  gore: { limb: "head", wind: { lean: 44, head: -14, yaw: 34, n: [-46, 16], f: [-36, 26], ...DEEP }, hit: { lean: 74, head: -36, yaw: 10, n: [-70, -36], f: [-60, -26], N: [-0.8, 0.16], F: 0.5, h: 0.7 }, past: { lean: 46, head: -58, yaw: 6, n: [-50, -10], f: [-40, 0], ...DEEP } },
  toss: { limb: "head", wind: { lean: 72, head: -10, yaw: 20, n: [-30, 30], f: [-20, 40], ...SINK }, hit: { lean: 14, head: -46, yaw: 10, n: [-60, -10], f: [-50, 0], N: [-0.4, 0.08], F: 0.4, h: 0.9 }, past: { lean: -24, head: -40, yaw: 10, n: [-70, 10], f: [-60, 20], ...TALL } },
  superman: { limb: "n", hop: 34, wind: { lean: 0, yaw: 68, n: [4, 142], f: [92, 110], N: { a: [-10, -70] }, F: { a: [86, -14] } }, hit: { lean: 46, head: -18, yaw: -34, n: [86, 82], f: [10, 120], N: { a: [-52, -86] }, F: { a: [20, -56] } }, past: { lean: 44, yaw: -46, n: [60, 44], f: [0, 110], ...DEEP } },
  leapsmash: { limb: "n", hop: 52, wind: { lean: -24, head: -12, yaw: 10, n: [186, 220], f: [180, 216], N: { a: [-10, -84] }, F: { a: [70, -34] } }, hit: { lean: 48, yaw: 0, n: [72, 60], f: [68, 56], ...SINK, F: 0.56 }, past: { lean: 66, yaw: 0, n: [24, 4], f: [22, 2], ...SINK, F: 0.56, h: 0.46 } },
  lowblow: { limb: "n", wind: { lean: 36, yaw: 60, n: [-10, 90], f: [60, 130], ...SINK }, hit: { lean: 48, head: -16, yaw: -24, n: [60, 66], f: [30, 110], ...SINK, F: 0.6 }, past: { lean: 50, head: -16, yaw: -36, n: [44, 40], f: [30, 110], ...SINK, F: 0.6 } },

  chop: { limb: "n", wind: { lean: -10, yaw: 70, n: [168, 246], f: [80, 100], ...BACK }, hit: { lean: 26, yaw: -26, n: [86, 80], f: [20, 90], out: 26, ...LUNGE }, past: { lean: 34, yaw: -50, n: [44, 26], f: [10, 80], out: 20, ...LUNGE } },
  palmrise: { limb: "n", wind: { lean: 22, yaw: 64, n: [-20, 64], f: [76, 116], N: -0.42, F: 0.4, h: 0.68 }, hit: { lean: 6, head: -10, yaw: -36, n: [116, 130], f: [0, 80], ...TALL }, past: { lean: -8, head: -18, yaw: -50, n: [140, 158], f: [-20, 60], ...TALL, h: 0.99 } },
  club: { limb: "n", wind: { lean: 6, yaw: 84, n: [66, 130], f: [120, 176], out: 44, ...BACK }, hit: { lean: 24, yaw: -22, n: [90, 94], f: [80, 104], out: 40, ...DEEP }, past: { lean: 26, yaw: -78, n: [84, 130], f: [70, 130], out: 34, ...DEEP } }, // both arms swung together
  bodyslam: { limb: "shoulder", plant: "", hop: 44, wind: { lean: 14, head: -14, yaw: 40, ...TUCK, n: [110, 140], f: [110, 140], out: 40 }, hit: { lean: 74, head: -36, yaw: 20, n: [120, 130], f: [110, 124], out: 50, ...TRAIL }, past: { lean: 84, head: -30, yaw: 14, n: [70, 60], f: [66, 56], out: 50, N: [-0.7, 0.14], F: 0.3, h: 0.44 } },

  // ----- Feet -----
  kneeup: { limb: "knee", plant: "F", wind: { lean: -4, yaw: 40, N: { a: [-24, -86] }, F: 0.04, h: 0.92, n: [104, 100], f: [106, 102] }, hit: { lean: -12, head: -4, yaw: -34, N: { a: [110, 2] }, F: 0, h: 0.98, n: [46, 58], f: [50, 64] }, past: { lean: 4, yaw: -30, N: { a: [66, -16] }, F: 0, h: 0.95, n: [40, 80], f: [46, 90] } },
  heelhook: { limb: "N", plant: "F", wind: { lean: -10, yaw: -50, N: { a: [76, 10] }, F: 0.04, h: 0.95, n: [40, 110], f: [80, 120] }, hit: { lean: -40, head: 22, yaw: 24, N: { a: [108, 106] }, F: 0, h: 0.97, n: [-40, 0], f: [80, 120], out: 36 }, past: { lean: -30, head: 14, yaw: 84, N: { a: [94, 10] }, F: 0, h: 0.96, n: [-46, 0], f: [70, 120], out: 44 } },
  stomp: { limb: "N", plant: "F", wind: { lean: -18, head: 6, yaw: 0, N: { a: [126, 30] }, F: 0, h: 0.96, n: [60, 120], f: [70, 124] }, hit: { lean: 14, yaw: -10, N: { a: [66, 52] }, F: -0.06, h: 0.9, n: [-20, 40], f: [60, 110] }, past: { lean: 34, yaw: -14, N: 0.42, F: [-0.5, 0.08], h: 0.74, n: [-30, 30], f: [50, 110] } },
  lowkick: { limb: "N", plant: "F", wind: { lean: 12, yaw: 66, N: { a: [0, -70] }, F: 0.12, h: 0.84, n: [50, 130] }, hit: { lean: -16, head: 10, yaw: -50, N: { a: [56, 58] }, F: 0.04, h: 0.84, n: [-40, 0], f: [70, 128] }, past: { lean: -8, head: 6, yaw: -82, N: { a: [48, 20] }, F: 0.04, h: 0.85, n: [-46, 0], f: [70, 126] } },
  lowspin: { limb: "N", plant: "F", wind: { lean: 34, yaw: 50, N: { a: [10, -84] }, F: 0.2, h: 0.48, n: [30, 60], f: [40, 80], spin: -100 }, hit: { lean: 22, head: -10, yaw: -40, N: { a: [66, 68] }, F: 0.12, h: 0.46, n: [10, 20], f: [70, 110], spin: -342 }, past: { lean: 16, yaw: -70, N: { a: [58, 40] }, F: 0.12, h: 0.48, n: [-20, 10], f: [70, 120], spin: -388 }, end: -360 },
  risekick: { limb: "F", plant: "", hop: 46, wind: { lean: 10, yaw: 30, N: { a: [96, -20] }, F: { a: [10, -80] }, n: [-20, 50], f: [100, 130] }, hit: { lean: -30, head: 10, yaw: 44, N: { a: [20, -80] }, F: { a: [104, 106] }, n: [40, 100], f: [-50, -10] }, past: { lean: -14, yaw: 40, N: { a: [10, -60] }, F: { a: [80, 40] }, n: [30, 100], f: [-40, 10] } },
  snap: { limb: "F", wind: { lean: 0, yaw: 40, F: { a: [98, -26] }, N: -0.1, h: 0.95 }, hit: { lean: -20, head: 6, yaw: 52, F: { a: [93, 94] }, N: -0.06, h: 0.96, n: [0, 96], f: [36, 90] }, past: { lean: -10, yaw: 48, F: { a: [88, 16] }, N: -0.06, h: 0.96 } },
  round: { limb: "N", plant: "F", wind: { lean: 8, yaw: 70, N: { a: [10, -74] }, F: 0.1, h: 0.93, n: [60, 134], f: [84, 118] }, hit: { lean: -36, head: 16, yaw: -58, N: { a: [95, 93] }, F: 0, h: 0.95, n: [-40, 4], f: [70, 134] }, past: { lean: -26, head: 10, yaw: -92, N: { a: [84, 54] }, F: 0, h: 0.95, n: [-50, 10], f: [70, 130] } },
  high: { limb: "N", plant: "F", wind: { lean: 4, yaw: 64, N: { a: [70, -60] }, F: 0.08, h: 0.94 }, hit: { lean: -50, head: 24, yaw: -62, N: { a: [126, 124] }, F: 0, h: 0.97, n: [-50, -14], f: [60, 130] }, past: { lean: -38, head: 16, yaw: -96, N: { a: [112, 84] }, F: 0, h: 0.96, n: [-50, 0], f: [66, 130] } },
  side: { limb: "N", plant: "F", wind: { lean: 0, yaw: 0, N: { a: [100, -40] }, F: 0.04, h: 0.94, n: [50, 130], f: [50, 130] }, hit: { lean: -54, head: 34, yaw: -76, N: { a: [93, 92] }, F: 0.02, h: 0.94, n: [10, 50], f: [-40, 20] }, past: { lean: -40, head: 26, yaw: -70, N: { a: [92, 30] }, F: 0.02, h: 0.94, n: [20, 80], f: [-20, 50] } },
  sweep: { limb: "N", plant: "F", wind: { lean: 30, yaw: 66, N: { a: [16, -84] }, F: 0.24, h: 0.5, n: [40, 110] }, hit: { lean: 6, head: 6, yaw: -56, N: { a: [64, 67] }, F: 0.12, h: 0.48, n: [-46, -14], f: [70, 128] }, past: { lean: 4, head: 6, yaw: -96, N: { a: [58, 50] }, F: 0.12, h: 0.48, n: [-50, -20], f: [70, 124] } },
  spinkick: { limb: "N", plant: "F", wind: { lean: 12, yaw: 50, N: { a: [4, -76] }, F: 0.06, h: 0.9, n: [50, 146], f: [56, 146], spin: -90 }, hit: { lean: -44, head: 24, yaw: -58, N: { a: [99, 97] }, F: 0, h: 0.96, n: [-40, 0], f: [60, 128], spin: -342 }, past: { lean: -30, head: 14, yaw: -84, N: { a: [84, 48] }, F: 0, h: 0.95, n: [-40, 10], f: [60, 128], spin: -388 }, end: -360 },
  tornado: { limb: "N", plant: "", hop: 42, wind: { lean: 8, yaw: 40, ...TUCK, n: [120, 160], f: [110, 160], spin: -110 }, hit: { lean: -34, head: 20, yaw: -56, N: { a: [106, 104] }, F: { a: [24, -58] }, n: [-50, -10], f: [70, 128], spin: -344 }, past: { lean: -20, head: 10, yaw: -80, N: { a: [76, 40] }, F: { a: [10, -20] }, n: [-50, 0], f: [70, 120], spin: -392 }, end: -360 },
  axe: { limb: "N", plant: "F", wind: { lean: -32, head: 14, yaw: -34, N: { a: [158, 170] }, F: 0, h: 0.98, n: [-30, 20], f: [40, 120] }, hit: { lean: 10, yaw: -24, N: { a: [82, 76] }, F: -0.06, h: 0.94, n: [-44, 0], f: [50, 120] }, past: { lean: 28, yaw: -26, N: 0.46, F: [-0.46, 0.06], h: 0.8, n: [-40, 20], f: [50, 120] } },
  knee: { limb: "knee", plant: "", hop: 22, wind: { lean: 14, yaw: 40, N: { a: [-34, -96] }, F: { a: [30, -20] }, n: [100, 110], f: [100, 108] }, hit: { lean: -8, head: -4, yaw: -34, N: { a: [112, -6] }, F: { a: [-14, -44] }, n: [40, 60], f: [44, 64] }, past: { lean: 6, yaw: -30, N: { a: [70, -20] }, F: { a: [-20, -40] }, n: [30, 80], f: [40, 90] } },
  flykick: { limb: "N", plant: "", hop: 50, wind: { lean: 16, yaw: 40, N: { a: [20, -84] }, F: { a: [96, -20] }, n: [-30, 40], f: [110, 130] }, hit: { lean: -42, head: 26, yaw: -58, N: { a: [90, 91] }, F: { a: [74, -56] }, n: [-20, 40], f: [60, 126] }, past: { lean: -24, head: 14, yaw: -50, N: { a: [78, 70] }, F: { a: [40, -40] }, n: [-20, 50], f: [60, 120] } },
  dropkick: { limb: "N", plant: "", hop: 46, wind: { lean: 0, yaw: 30, N: { a: [112, -14] }, F: { a: [108, -18] }, n: [70, 120], f: [70, 120] }, hit: { lean: -72, head: 44, yaw: -10, N: { a: [88, 90] }, F: { a: [83, 85] }, n: [-60, -30], f: [120, 150] }, past: { lean: -46, head: 30, yaw: 0, N: { a: [70, 40] }, F: { a: [64, 30] }, n: [-40, 0], f: [90, 120] } },
  wheel: { limb: "N", plant: "", hop: 30, wind: { lean: 40, yaw: 20, N: { a: [-60, -70] }, F: { a: [40, -20] }, n: [130, 160], f: [140, 166], turn: 40 }, hit: { lean: 10, yaw: -20, N: { a: [88, 82] }, F: { a: [30, 10] }, n: [-30, 0], f: [120, 150], turn: 356 }, past: { lean: 24, yaw: -20, N: 0.44, F: -0.44, h: 0.74, n: [-40, 10], f: [80, 120], turn: 366 }, end2: 360 }, // tumbles over the hands, heel first
  flash: { limb: "N", plant: "", hop: 84, wind: { lean: 30, yaw: 40, n: [-40, 0], f: [-30, 10], ...SINK, turn: 6 }, hit: { lean: -30, head: -10, yaw: -20, N: { a: [112, 112] }, F: { a: [40, -20] }, n: [150, 170], f: [140, 160], turn: -66 }, past: { lean: -14, head: -10, yaw: 0, ...TUCK, n: [120, 160], f: [110, 150], turn: -318 }, end2: -360 }, // backward somersault, kicking up
  crescent: { limb: "N", plant: "F", wind: { lean: 0, yaw: -30, N: { a: [60, 30] }, F: 0.04, h: 0.95, n: [40, 90], f: [90, 100], out: 40 }, hit: { lean: -26, yaw: 20, N: { a: [110, 108] }, F: 0, h: 0.97, n: [-40, -10], f: [90, 96], out: 50 }, past: { lean: -14, yaw: 70, N: { a: [84, 70] }, F: 0, h: 0.96, n: [-50, 0], f: [90, 100], out: 60 } },
  highsnap: { limb: "N", plant: "F", wind: { lean: 20, yaw: 40, N: { a: [70, -70] }, F: 0.06, h: 0.86 }, hit: { lean: -40, head: 8, yaw: -20, N: { a: [150, 156] }, F: 0, h: 0.99, n: [-40, -10], f: [-50, -10] }, past: { lean: -46, head: 6, yaw: -30, N: { a: [166, 170] }, F: 0, h: 1, n: [-50, -20], f: [-60, -20] } },

  // ----- Blades and canes -----
  cut: { limb: "w", wind: { lean: -8, yaw: 68, n: [150, 206], f: [74, 108], w: 240, ...BACK }, hit: { lean: 24, yaw: -18, n: [78, 82], f: [14, 60], w: 86, ...LUNGE }, past: { lean: 36, yaw: -48, n: [18, 24], f: [-16, 40], w: 6, ...LUNGE } },
  rise: { limb: "w", wind: { lean: 30, yaw: -34, n: [14, 30], f: [10, 60], w: -20, N: -0.4, F: 0.4, h: 0.78 }, hit: { lean: 8, yaw: 18, n: [94, 102], f: [-10, 40], w: 108, ...LUNGE, h: 0.84 }, past: { lean: -10, yaw: 58, n: [152, 180], f: [-20, 40], w: 212, N: -0.5, F: 0.4, h: 0.9 } },
  draw: { limb: "w", wind: { lean: 20, yaw: -52, n: [40, 128], f: [24, 70], w: -50, N: -0.4, F: 0.34, h: 0.78 }, hit: { lean: 24, yaw: 26, n: [88, 88], f: [-30, 10], w: 92, out: 24, ...DEEP }, past: { lean: 16, yaw: 82, n: [76, 70], f: [-40, 10], w: 58, out: 60, ...DEEP } },
  thrust: { limb: "w", wind: { lean: 0, yaw: 70, n: [-34, 82], f: [86, 92], w: 92, ...BACK }, hit: { lean: 30, yaw: -30, n: [88, 90], f: [-44, -20], w: 90, ...DEEP }, past: { lean: 28, yaw: -24, n: [80, 96], f: [-40, -10], w: 91, ...DEEP } },
  overhead: { limb: "w", wind: { lean: -26, head: -8, yaw: 28, n: [176, 214], f: [168, 216], w: 258, N: -0.48, F: [0.36, 0.1], h: 0.92 }, hit: { lean: 42, yaw: -12, n: [76, 70], f: [64, 78], w: 76, ...DEEP }, past: { lean: 58, yaw: -16, n: [32, 22], f: [26, 30], w: 12, ...DEEP, h: 0.6 } },
  spincut: { limb: "w", wind: { lean: 14, yaw: 60, n: [60, 50], f: [40, 100], w: 54, h: 0.8, spin: -80 }, hit: { lean: 20, yaw: -18, n: [86, 86], f: [-40, 0], w: 88, out: 40, ...DEEP, spin: -340 }, past: { lean: 22, yaw: -46, n: [78, 60], f: [-50, 0], w: 64, out: 40, ...DEEP, spin: -388 }, end: -360 },
  riser: { limb: "w", wind: { lean: 42, yaw: -24, n: [2, 14], f: [20, 60], w: -44, ...SINK }, hit: { lean: -4, yaw: 18, n: [124, 138], f: [0, 50], w: 144, ...TALL }, past: { lean: -20, head: -18, yaw: 50, n: [170, 186], f: [-20, 40], w: 206, ...TALL, h: 1 } },
  leapcut: { limb: "w", hop: 54, wind: { lean: -26, head: -8, yaw: 26, n: [180, 220], f: [172, 220], w: 268, N: { a: [-14, -88] }, F: { a: [72, -36] } }, hit: { lean: 44, yaw: -8, n: [72, 66], f: [62, 74], w: 70, ...SINK, F: 0.6 }, past: { lean: 62, yaw: -12, n: [26, 14], f: [22, 22], w: 4, ...SINK, F: 0.6, h: 0.46 } },
  dashcut: { limb: "w", wind: { lean: 44, head: -20, yaw: -56, n: [36, 134], f: [20, 74], w: -64, ...SINK }, hit: { lean: 40, head: -20, yaw: 30, n: [88, 88], f: [-50, -20], w: 92, out: 20, N: [-0.82, 0.14], F: 0.6, h: 0.62 }, past: { lean: 34, head: -14, yaw: 88, n: [78, 62], f: [-60, -10], w: 40, out: 62, N: [-0.82, 0.14], F: 0.6, h: 0.62 } },
  farthrust: { limb: "w", wind: { lean: 30, head: -14, yaw: 74, n: [-44, 78], f: [88, 92], w: 92, ...SINK }, hit: { lean: 48, head: -26, yaw: -36, n: [86, 88], f: [-70, -50], w: 89, N: [-0.84, 0.14], F: 0.62, h: 0.6 }, past: { lean: 44, head: -22, yaw: -30, n: [80, 94], f: [-60, -40], w: 90, N: [-0.82, 0.14], F: 0.6, h: 0.62 } },
  lowcut: { limb: "w", wind: { lean: 32, yaw: 56, n: [96, 160], f: [60, 110], w: 200, ...SINK }, hit: { lean: 44, head: -14, yaw: -20, n: [54, 60], f: [0, 60], w: 74, ...SINK, F: 0.6 }, past: { lean: 46, head: -14, yaw: -52, n: [4, 12], f: [-10, 50], w: 10, ...SINK, F: 0.6 } },

  halfmoon: { limb: "w", wind: { lean: 18, yaw: 84, n: [40, 10], f: [60, 100], w: -10, out: 60, N: -0.44, F: 0.36, h: 0.74 }, hit: { lean: 24, yaw: 0, n: [84, 84], f: [-30, 10], w: 88, out: 44, ...DEEP }, past: { lean: 22, yaw: -72, n: [80, 128], f: [-40, 0], w: 118, out: 30, ...DEEP } },
  reverse: { limb: "w", wind: { lean: 4, yaw: -66, n: [84, 168], f: [30, 60], w: 214, N: -0.42, F: 0.3, h: 0.84 }, hit: { lean: 18, yaw: 34, n: [92, 92], f: [-30, 10], w: 92, out: 40, ...LUNGE }, past: { lean: 8, yaw: 90, n: [84, 70], f: [-40, 0], w: 44, out: 70, ...LUNGE } },
  skewer: { limb: "w", wind: { lean: 34, yaw: 40, n: [-14, 56], f: [6, 76], w: 78, ...SINK }, hit: { lean: 18, head: -12, yaw: -10, n: [100, 104], f: [92, 112], w: 108, ...DEEP }, past: { lean: 6, head: -16, yaw: -10, n: [118, 126], f: [110, 130], w: 130, ...LUNGE } },
  pommel: { limb: "n", wind: { lean: -4, yaw: 74, n: [-6, 140], f: [76, 104], w: 206, ...BACK }, hit: { lean: 28, yaw: -32, n: [88, 92], f: [10, 80], w: 244, ...LUNGE }, past: { lean: 32, yaw: -44, n: [80, 96], f: [0, 70], w: 226, ...LUNGE } }, // the butt of the weapon

  // ----- Heavy weapons, held in both hands -----
  cleave: { limb: "w", wind: { lean: 12, yaw: 66, n: [54, 60], f: [66, 90], w: 96, ...BACK, spin: 62 }, hit: { lean: 26, yaw: 4, n: [84, 86], f: [70, 84], w: 90, ...DEEP, spin: 0 }, past: { lean: 20, yaw: -60, n: [88, 120], f: [50, 90], w: 104, ...DEEP, spin: -66 } }, // the whole body turned behind a level swing
  hookpull: { limb: "w", wind: { lean: 24, yaw: 40, n: [100, 120], f: [70, 100], w: 150, ...LUNGE }, hit: { lean: 34, yaw: -20, n: [92, 92], f: [60, 80], w: 88, ...DEEP }, past: { lean: -12, yaw: 50, n: [20, 100], f: [40, 110], w: 82, ...BACK } }, // hooked behind the neck and dragged in
  twirl: { limb: "w", endw: 360, wind: { lean: -6, yaw: 60, n: [40, 90], f: [30, 96], w: 170, ...BACK }, hit: { lean: 22, yaw: -20, n: [86, 88], f: [-30, 20], w: 446, ...DEEP }, past: { lean: 24, yaw: -44, n: [60, 70], f: [-40, 10], w: 540, ...DEEP }, hold: 0 }, // the staff spun once round in one hand
  buttend: { limb: "butt", wind: { lean: -4, yaw: 60, n: [60, 120], f: [40, 110], w: 176, ...BACK }, hit: { lean: 28, yaw: -30, n: [70, 100], f: [80, 96], w: 282, ...LUNGE }, past: { lean: 30, yaw: -36, n: [66, 110], f: [76, 104], w: 292, ...LUNGE }, hold: 1 },
  // ----- A weapon in each hand -----
  scissor: { limb: "n", wind: { lean: -8, yaw: 14, n: [136, 180], f: [30, 30], out: 64, ...BACK }, hit: { lean: 28, yaw: 2, n: [84, 76], f: [88, 104], out: 6, ...DEEP }, past: { lean: 36, yaw: -6, n: [30, 40], f: [120, 140], out: -8, ...DEEP } },
  twinfall: { limb: "n", wind: { lean: -24, head: -8, yaw: 16, n: [170, 206], f: [160, 200], out: 26, N: -0.46, F: [0.34, 0.08], h: 0.93 }, hit: { lean: 40, yaw: 0, n: [80, 76], f: [76, 72], out: 10, ...DEEP }, past: { lean: 54, yaw: 0, n: [34, 22], f: [30, 20], out: 12, ...DEEP } },

  // ----- Behind a shield -----
  bash: { limb: "f", wind: { w: 228, lean: -4, yaw: 6, n: [-10, 84], f: [18, 130], ...BACK }, hit: { w: 216, lean: 30, yaw: 62, n: [-36, 60], f: [82, 96], ...DEEP }, past: { w: 228, lean: 26, yaw: 54, n: [-30, 70], f: [76, 100], ...LUNGE } }, // the whole body behind its face
  rimshot: { limb: "f", wind: { w: 228, lean: 8, yaw: -44, n: [20, 100], f: [30, 158], ...BACK }, hit: { w: 216, lean: 20, yaw: 60, n: [-30, 50], f: [92, 104], out: 26, ...LUNGE }, past: { w: 228, lean: 12, yaw: 84, n: [-40, 40], f: [104, 92], out: 48, ...LUNGE } }, // backhanded, with the edge
  bashrise: { limb: "f", wind: { w: 228, lean: 38, yaw: 20, n: [-30, 60], f: [4, 74], ...SINK }, hit: { w: 216, lean: -4, head: -12, yaw: 58, n: [-40, 40], f: [118, 150], ...TALL }, past: { w: 228, lean: -14, head: -20, yaw: 64, n: [-46, 30], f: [152, 174], ...TALL, h: 1 } },
  discus: { limb: "f", wind: { w: 228, lean: 26, yaw: -60, n: [40, 90], f: [-30, 30], ...SINK, spin: 60 }, hit: { w: 216, lean: 24, yaw: 60, n: [-50, 10], f: [92, 90], out: 18, ...DEEP, spin: 0 }, past: { w: 228, lean: 32, yaw: 78, n: [-60, 0], f: [84, 70], out: 30, ...DEEP, spin: -24 } }, // wound up like a discus thrower
  rimspin: { limb: "f", wind: { w: 228, lean: 12, yaw: -40, n: [30, 90], f: [30, 130], h: 0.78, spin: -80 }, hit: { w: 216, lean: 16, yaw: 58, n: [-44, 20], f: [92, 92], out: 30, ...DEEP, spin: -338 }, past: { w: 228, lean: 10, yaw: 80, n: [-50, 10], f: [100, 88], out: 50, ...LUNGE, spin: -390 }, end: -360 }, // once round, and the edge arrives
  gatedrop: { limb: "f", hop: 54, wind: { w: 228, lean: -22, head: -8, yaw: 24, n: [110, 150], f: [172, 206], N: { a: [-14, -88] }, F: { a: [76, -34] } }, hit: { w: 216, lean: 48, yaw: 50, n: [-44, 20], f: [66, 54], ...SINK, F: 0.6 }, past: { w: 228, lean: 58, yaw: 56, n: [-54, 10], f: [40, 26], ...SINK, F: 0.6, h: 0.46 } }, // falls on them behind the shield
  skyhurl: { limb: "f", hop: 24, wind: { w: 228, lean: 14, yaw: -64, n: [50, 100], f: [-34, 40], N: { a: [-16, -80] }, F: { a: [60, -30] }, spin: 70 }, hit: { w: 216, lean: 26, yaw: 62, n: [-60, -10], f: [92, 90], out: 20, ...DEEP, spin: -330 }, past: { w: 228, lean: 34, yaw: 80, n: [-70, -20], f: [82, 66], out: 30, ...DEEP, spin: -384 }, end: -360 }, // a whole turn in the air behind the throw
  thunderclap: { limb: "n", wind: { lean: -18, head: -8, yaw: 40, n: [150, 200], f: [84, 104], out: 40, ...BACK }, hit: { lean: 34, yaw: -20, n: [80, 74], f: [74, 100], out: 4, ...DEEP }, past: { lean: 40, yaw: -34, n: [52, 40], f: [80, 104], out: 8, ...DEEP } }, // hammer over the shield's rim
  skyfall: { limb: "w", wind: { lean: -20, head: -26, yaw: 34, n: [172, 184], f: [166, 182], w: 184, N: -0.34, F: [0.24, 0.05], h: 0.97 }, hit: { lean: 58, head: -8, yaw: 4, n: [44, 24], f: [36, 20], w: 52, ...SINK, F: 0.58, h: 0.5 }, past: { lean: 60, head: -20, yaw: 4, n: [40, 20], f: [32, 16], w: 46, ...SINK, F: 0.58, h: 0.48 } }, // calls the storm down into the axe, and drives it into the ground

  // ----- Void: one hand on the sword, the other for everything else -----
  riftfall: { limb: "w", hop: 44, wind: { lean: -10, head: -6, yaw: 50, n: [160, 190], f: [30, 60], out: 34, w: 216, N: { a: [-14, -34] }, F: { a: [10, -22] } }, hit: { lean: 40, yaw: -24, n: [70, 62], f: [-50, -20], w: 66, ...DEEP }, past: { lean: 52, head: -14, yaw: -40, n: [24, 14], f: [-60, -30], w: 8, ...DEEP, h: 0.6 } }, // rises as if nothing held him, then falls like a tower
  riftdash: { limb: "w", hop: 12, wind: { lean: 6, head: 6, yaw: 74, n: [-40, 60], f: [70, 90], w: 90, N: { a: [-10, -40] }, F: { a: [16, -30] } }, hit: { lean: 38, head: -18, yaw: -38, n: [88, 90], f: [-60, -40], w: 90, N: { a: [-46, -60] }, F: { a: [-24, -50] } }, past: { lean: 30, head: -14, yaw: -30, n: [84, 92], f: [-50, -30], w: 91, ...LUNGE } }, // glides in behind the point, feet off the floor
  grasp: { limb: "f", wind: { lean: -8, head: 8, yaw: -20, n: [-20, 0], f: [10, 110], w: 40, ...BACK }, hit: { lean: 18, head: 4, yaw: 64, n: [-34, -14], f: [90, 92], w: 40, ...LUNGE }, past: { lean: 2, head: 10, yaw: 40, n: [-30, -10], f: [66, 134], w: 40, ...BACK } }, // an open hand, and then it closes
  engulf: { limb: "f", wind: { lean: -10, head: 12, yaw: 10, n: [-20, 6], f: [-20, 50], w: 40, ...TALL }, hit: { lean: 4, head: -4, yaw: 58, n: [-34, -10], f: [98, 100], w: 40, out: 34, N: -0.42, F: 0.34, h: 0.9 }, past: { lean: -6, head: 8, yaw: 52, n: [-30, -6], f: [84, 150], w: 40, out: 30, N: -0.42, F: 0.34, h: 0.92 } },

  // ----- Star X: magic first, the staff second. He hardly seems to touch the floor -----
  mindpush: { limb: "f", hop: 10, wind: { lean: -10, head: 4, yaw: -30, n: [30, 70], f: [-10, 96], w: 172, ...BACK }, hit: { lean: 16, head: -4, yaw: 62, n: [10, 60], f: [92, 90], w: 178, ...LUNGE }, past: { lean: 12, head: -2, yaw: 56, n: [14, 64], f: [84, 96], w: 176, ...LUNGE } }, // an open palm, and the air does the rest
  orbitspin: { limb: "w", hop: 16, wind: { lean: -6, yaw: 70, n: [110, 150], f: [60, 110], out: 40, w: -40, ...BACK }, hit: { lean: 14, yaw: -10, n: [86, 92], f: [-30, 30], out: 40, w: 450, ...LUNGE }, past: { lean: 20, yaw: -40, n: [70, 60], f: [-44, 20], out: 40, w: 520, ...LUNGE } }, // the staff goes once round like a planet
  starfall: { limb: "w", hop: 58, wind: { lean: -14, head: -10, yaw: 40, n: [170, 196], f: [150, 190], out: 30, w: 214, N: { a: [-6, -50] }, F: { a: [22, -34] } }, hit: { lean: 38, yaw: -14, n: [66, 60], f: [56, 60], w: 70, ...DEEP }, past: { lean: 46, head: -10, yaw: -20, n: [30, 20], f: [24, 24], w: 24, ...DEEP } }, // floats up, hangs there, and drops a star
  starlift: { limb: "f", hop: 30, wind: { lean: 6, head: 10, yaw: 40, n: [20, 70], f: [-6, 60], w: 176, out: 24, N: { a: [-6, -26] }, F: { a: [10, -20] } }, hit: { lean: -12, head: -20, yaw: 52, n: [34, 84], f: [150, 172], w: 178, out: 36, N: { a: [-12, -34] }, F: { a: [12, -22] } }, past: { lean: -8, head: -14, yaw: 50, n: [32, 82], f: [140, 176], w: 177, out: 34, N: { a: [-8, -24] }, F: { a: [10, -16] } } }, // lifts one hand, and the sky answers

  // ----- In the air -----
  airpunch: { limb: "n", wind: { lean: -4, yaw: 60, n: [0, 96], f: [40, 110], ...TUCK }, hit: { lean: 32, yaw: -26, n: [72, 68], f: [-30, 20], ...TRAIL }, past: { lean: 34, yaw: -36, n: [54, 44], f: [-30, 30], ...TRAIL } },
  airsmash: { limb: "n", wind: { lean: -24, head: -8, yaw: 24, n: [188, 214], f: [178, 210], ...TUCK }, hit: { lean: 44, yaw: -8, n: [62, 54], f: [56, 50], ...TRAIL }, past: { lean: 56, yaw: -10, n: [20, 0], f: [16, 0], ...TRAIL } },
  airkick: { limb: "N", wind: { lean: 12, yaw: 40, ...TUCK }, hit: { lean: -16, yaw: -40, N: { a: [72, 70] }, F: { a: [46, -62] }, n: [60, 120], f: [-40, 20] }, past: { lean: -12, yaw: -40, N: { a: [66, 60] }, F: { a: [40, -62] }, n: [50, 120], f: [-40, 20] } },
  airaxe: { limb: "N", wind: { lean: -16, yaw: 0, N: { a: [150, 130] }, F: { a: [30, -70] }, n: [100, 140], f: [80, 120] }, hit: { lean: 6, yaw: -30, N: { a: [66, 58] }, F: { a: [14, -76] }, n: [-60, -20], f: [50, 100] }, past: { lean: 20, yaw: -30, N: { a: [30, 14] }, F: { a: [4, -76] }, n: [-60, -10], f: [40, 100] } },
  airwheel: { limb: "N", wind: { lean: 40, yaw: 10, ...TUCK, n: [70, 130], f: [70, 130], turn: 70 }, hit: { lean: 0, yaw: -20, N: { a: [84, 76] }, F: { a: [30, -40] }, n: [-40, 0], f: [60, 100], turn: 350 }, past: { lean: 10, yaw: -20, N: { a: [50, 30] }, F: { a: [20, -40] }, n: [-40, 0], f: [60, 100], turn: 366 }, end2: 360 },
  aircut: { limb: "w", wind: { lean: -4, yaw: 60, n: [140, 196], f: [40, 110], w: 226, ...TUCK }, hit: { lean: 28, yaw: -20, n: [66, 68], f: [10, 60], w: 62, ...TRAIL }, past: { lean: 34, yaw: -44, n: [10, 10], f: [-10, 50], w: -6, ...TRAIL } },
  aircleave: { limb: "w", wind: { lean: -28, head: -8, yaw: 20, n: [190, 220], f: [176, 214], w: 262, ...TUCK }, hit: { lean: 44, yaw: -10, n: [56, 52], f: [50, 58], w: 48, ...TRAIL }, past: { lean: 58, yaw: -14, n: [14, 0], f: [10, 6], w: -14, ...TRAIL } },

  // ----- Throwing fire -----
  throwfire: { limb: "n", wind: { lean: -18, head: -6, yaw: 70, n: [-30, 58], f: [70, 96], ...BACK }, hit: { lean: 28, yaw: -26, n: [94, 92], f: [-30, 30], ...LUNGE }, past: { lean: 34, yaw: -34, n: [88, 84], f: [-46, 20], ...LUNGE } },
  spitfire: { limb: "f", wind: { lean: 16, yaw: -50, n: [40, 120], f: [10, 120], turn: -80, ...BACK }, hit: { lean: 20, yaw: 44, n: [-50, 0], f: [96, 94], turn: 0, ...LUNGE }, past: { lean: 26, yaw: 52, n: [-60, -10], f: [90, 86], ...LUNGE } },
  heave: { limb: "n", wind: { lean: -20, head: -14, yaw: 20, n: [170, 206], f: [160, 200], out: 24, ...BACK }, hit: { lean: 40, yaw: 4, n: [86, 78], f: [80, 74], out: 10, ...DEEP }, past: { lean: 46, yaw: 4, n: [66, 54], f: [60, 50], out: 10, ...DEEP } },
  swordfire: { limb: "w", wind: { lean: -10, yaw: 60, n: [-20, 60], f: [50, 90], w: -60, ...BACK }, hit: { lean: 26, yaw: -20, n: [92, 96], f: [-40, 10], w: 96, ...LUNGE }, past: { lean: 30, yaw: -30, n: [120, 134], f: [-50, 0], w: 140, ...LUNGE } },

  // ----- Special moves -----
  slashdash: { limb: "w", wind: { lean: 40, head: -18, yaw: -50, n: [34, 136], f: [18, 74], w: -70, ...SINK }, hit: { lean: 44, head: -22, yaw: 0, n: [88, 90], f: [-60, -50], w: 90, N: [-0.84, 0.16], F: 0.6, h: 0.6 }, past: { lean: 30, head: -10, yaw: 84, n: [72, 50], f: [-60, -10], w: 30, out: 50, N: [-0.8, 0.14], F: 0.6, h: 0.62 } },
  hurl: { limb: "n", wind: { lean: -14, head: -10, yaw: 58, n: [150, 178], f: [128, 170], out: 26, ...BACK }, hit: { lean: 26, yaw: -4, n: [92, 90], f: [82, 88], ...DEEP }, past: { lean: 30, yaw: -10, n: [84, 82], f: [76, 80], ...DEEP } },
  quake: { limb: "w", hop: 40, wind: { w: 236, lean: -26, head: -16, yaw: 40, n: [184, 200], f: [176, 196], out: 26, N: { a: [-10, -70] }, F: { a: [50, -40] } }, hit: { lean: 64, head: -10, yaw: 6, n: [36, 10], f: [28, 6], w: 56, ...SINK, F: 0.56, h: 0.46 }, past: { lean: 68, head: -14, yaw: 6, n: [32, 6], f: [26, 4], w: 40, ...SINK, F: 0.56, h: 0.44 } },
  blink: { limb: "N", plant: "", hop: 20, wind: { lean: 40, yaw: 20, n: [80, 140], f: [40, 120], ...TUCK, spin: -120 }, hit: { lean: -44, head: 24, yaw: -60, N: { a: [94, 92] }, F: { a: [40, -60] }, n: [-60, -30], f: [60, 120], spin: -350 }, past: { lean: -30, head: 16, yaw: -80, N: { a: [80, 60] }, F: { a: [30, -40] }, n: [-60, -20], f: [60, 120], spin: -384 }, end: -360 },
  breath: { limb: "f", wind: { lean: -12, head: -12, yaw: 56, n: [40, 150], f: [70, 176], out: 18, ...BACK }, hit: { lean: 28, head: -6, yaw: 60, n: [20, 60], f: [92, 96], w: 40, out: 20, ...DEEP }, past: { lean: 32, head: -8, yaw: 56, n: [10, 50], f: [96, 100], w: 30, out: 20, ...DEEP } },
  lob: { limb: "n", wind: { lean: -20, yaw: 74, n: [196, 232], f: [90, 104], N: -0.5, F: [0.4, 0.14], h: 0.92 }, hit: { lean: 32, yaw: -28, n: [98, 84], f: [-44, 10], ...LUNGE }, past: { lean: 42, yaw: -48, n: [40, 20], f: [-60, 0], ...LUNGE } },
  summon: { limb: "n", wind: { lean: 26, head: -20, yaw: 40, n: [-24, 70], f: [6, 90], ...SINK }, hit: { lean: -14, head: -18, yaw: 24, n: [164, 178], f: [156, 174], out: 34, ...TALL, h: 0.98 }, past: { lean: 14, head: -6, yaw: 24, n: [96, 88], f: [90, 84], out: 34, ...LUNGE } },
  scatter: { limb: "w", wind: { lean: -4, yaw: 64, n: [120, 164], f: [-20, 40], w: 196, ...BACK }, hit: { lean: 28, yaw: -8, n: [72, 60], f: [-44, 0], w: 60, ...LUNGE }, past: { lean: 32, yaw: 50, n: [40, 30], f: [-50, 0], w: 20, out: 40, ...LUNGE } },
  charge: { limb: "head", wind: { lean: 32, head: -22, yaw: 40, n: [-34, 50], f: [10, 104], N: -0.6, F: 0.36, h: 0.7, out: 30 }, hit: { lean: 62, head: -36, yaw: -4, n: [40, 124], f: [28, 112], out: 34, N: { a: [-50, -84] }, F: { a: [62, -4] } }, past: { lean: 62, head: -36, yaw: -4, n: [40, 124], f: [28, 112], out: 34, ...DEEP } },
  pyre: { limb: "n", wind: { lean: 36, head: -16, yaw: 30, n: [16, 60], f: [26, 70], ...SINK, out: 30 }, hit: { lean: -8, head: -12, yaw: 20, n: [166, 176], f: [152, 172], out: 40, N: { a: [66, -40] }, F: { a: [0, -14] } }, past: { lean: -4, head: -10, yaw: 20, n: [150, 170], f: [140, 164], out: 56, N: { a: [50, -40] }, F: { a: [0, -20] } } },
};

// Which techniques each fighter uses for each attack: l1 l2 l3 step low heavy heavy2 launch long airL airH special fire.
// Where there are two, they take turns, so the same button does not always look the same.
const FORMS = [
  "cut/halfmoon rise/snap draw/pommel thrust/reverse lowcut/lowkick overhead/skewer spincut/reverse riser dashcut/leapcut aircut aircleave slashdash swordfire",        // Jinzo: one clean blade line after another
  "cut/claw rise/hookpull reverse/halfmoon hookpull/palms lowcut/drag overhead/cleave spincut/burst riser/uplift leapcut/glide aircut aircleave hurl throwfire",       // Morwen: reaps, and drags them back in
  "buttend/bodyhook halfmoon/cut skewer/headbutt shoulder/thrust lowcut/stomp overhead/cleave spincut/overhead riser/uplift leapcut/bodyslam aircut aircleave quake heave", // Magnarr: a rockfall with a handle
  "cut/jab reverse/heelhook scissor/kneeup draw/side lowspin/lowcut scissor/spinkick tornado/spincut flash/riser flykick/dashcut airkick/aircut airaxe/aircleave blink spitfire", // Nyx: two claws, and never the right way up
  "thrust/cut draw/snap cut/reverse thrust/pommel lowcut/lowkick spincut/skewer overhead/halfmoon riser leapcut/farthrust aircut aircleave breath swordfire",         // Skade: a hunter's spear work with a sword
  "slap/cut snap/rise round/reverse thrust/knee lowspin/lowcut overhead/wheel spincut/tornado highsnap/riser leapcut/dropkick aircut/airkick aircleave/airaxe lob throwfire/spitfire", // Motley: a tumbler with a club
  "jab/chop cross/hook drums/elbow twinfall/kneeup lowblow/lowkick hammer/drums backfist/twinfall uppercut/uplift leapsmash/superman airpunch airsmash summon throwfire", // Adisa: beats them in drum time
  "cut/buttend halfmoon/elbow rise/headbutt skewer/shoulder lowcut/stomp cleave/overhead spincut/cleave riser/toss leapcut/gore aircut aircleave charge heave",        // Brakka: a woodcutter's swing behind horns
  "thrust/snap cut/pommel snap/rise thrust/reverse lowcut/lowkick draw/halfmoon spincut/overhead riser farthrust/dashcut aircut aircleave scatter swordfire",          // Dr. Corvin: fences with a cane
  "thrust/buttend twirl/crescent halfmoon/kneeup thrust/skewer lowcut/sweep spincut/tornado twirl/overhead riser/flash farthrust/flykick aircut/airkick aircleave/airwheel pyre swordfire/spitfire", // Suri: a burning staff that never stops turning
  "cut/buttend rise/hookpull cleave/elbow shoulder/skewer lowcut/stomp overhead/cleave spincut/leapcut riser/uplift leapcut/dashcut aircut aircleave skyfall swordfire/heave", // Thor: an axe swung the way weather moves
  "rimshot/bash twirl/cut rimspin/thunderclap side/bash lowspin/lowcut overhead/rimspin spincut/gatedrop bashrise/riser gatedrop/dashcut aircut/airkick aircleave/airwheel skyhurl swordfire/throwfire", // Captain Winter: never still, shield and hammer taking turns
  "cut/grasp halfmoon/reverse grasp/draw riftdash/shoulder lowcut/drag riftfall/thrust spincut/halfmoon rise/uplift riftdash/riftfall aircut aircleave engulf throwfire/swordfire", // Void: slow, upright, and suddenly there
  "thrust/mindpush cut/reverse mindpush/buttend glide/farthrust lowcut/drag starfall/spincut orbitspin/overhead uplift/riser farthrust/starfall aircut aircleave starlift throwfire/swordfire", // Star X: a staff for those who come close, an open hand for the rest
].map(line => Object.fromEntries("l1 l2 l3 step low heavy heavy2 launch long airL airH special fire".split(" ").map((k, i) => [k, line.split(" ")[i].split("/")])));

// ===== Turning the descriptions into angles =====

const DEGREE = Math.PI / 180;
// Two bones reaching from the hip to a point on the floor, knee forward
function legTo(x, down, T, S) {
  let r = Math.hypot(x, down); const far = (T + S) * 0.995;
  if (r > far) { x *= far / r; down *= far / r; r = far; }
  const a = Math.atan2(x, down) + Math.acos(Math.max(-1, Math.min(1, (T * T + r * r - S * S) / (2 * T * r))));
  return [a / DEGREE, Math.atan2(x - T * Math.sin(a), down - T * Math.cos(a)) / DEGREE];
}
// A described pose becomes the 14 angles the bodies understand, for one fighter's own guard and leg length.
// The result also carries `spin`.
const carriedAt = (upper, fore) => fore + 15 + 0.35 * Math.max(-40, Math.min(130, fore - upper)); // as carried() in fighters.js: a weapon with no angle of its own goes where the forearm goes
function poseFrom(o, guard, d) {
  const p = guard.slice(), long = d.thigh + d.shin, h = (o.h || 0.92) * long;
  const put = (i, v) => { if (v !== undefined) p[i] = v; }, leg = (i, v, stand) => {
    if (v && v.a) return void ([p[i], p[i + 1]] = v.a);
    const [x, up] = Array.isArray(v) ? v : [v === undefined ? stand : v, 0];
    [p[i], p[i + 1]] = legTo(x * long, h - up * long, d.thigh, d.shin);
  };
  put(0, o.lean); put(1, o.head); if (o.n) [p[2], p[3]] = o.n; if (o.f) [p[4], p[5]] = o.f;
  leg(6, o.N, -0.44); leg(8, o.F, 0.24); put(10, o.w ?? (d.weapon && d.weapon.carry && o.n ? carriedAt(p[2], p[3]) : undefined)); p[11] = o.turn || 0; put(12, o.yaw); put(13, o.out);
  p.spin = o.spin || 0; p.hold = o.hold ?? (o.n || o.f ? 0 : 1);
  return p;
}

const techCache = new Map();
// seq: how many attacks this fighter has made, which decides between two techniques
function techniqueOf(char, move, guard, d, seq) {
  const list = FORMS[char][move], name = list[seq % list.length], key = `${char}:${move}:${name}`;
  if (!techCache.has(key)) {
    const t = TECH[name], end = guard.slice(); end.spin = t.end || 0; end[11] = t.end2 || 0; end[10] += t.endw || 0;
    techCache.set(key, { name, limb: t.limb, hold: t.hold ?? (t.limb === "w" ? 1 : 0), hop: t.hop || 0, plant: t.plant === undefined ? (t.hop ? "" : "N") : t.plant, wind: poseFrom(t.wind, guard, d), hit: poseFrom(t.hit, guard, d), past: poseFrom(t.past, guard, d), end });
  }
  return techCache.get(key);
}

const smooth = t => t * t * (3 - 2 * t), unit = t => Math.max(0, Math.min(1, t));
// How far ahead (+) or behind (-) of the hips each angle runs, in frames: this is what makes a strike whip
const LAG = [1, 0.4, 0.2, -0.5, 0.2, -0.5, 0.7, 0.3, 0.7, 0.3, -0.9, 1, 1, 0];
/*
 * The pose at a moment of an attack. `from` is the pose the fighter was in when it began.
 * m: the move in sim.js. Returns the angles, plus spin and hop.
 */
function attackPose(tech, from, m, t, out) {
  const hitAt = m.startup - 0.4, windAt = hitAt * (m.startup > 11 ? 0.56 : 0.5), pastAt = m.startup + m.active + 1, hold = pastAt + m.recover * 0.22, done = m.startup + m.active + m.recover;
  const at = (a, b, c, d, e, t) => {
    if (t <= 0) return a;
    if (t < windAt) { const q = t / windAt; return a + (b - a) * (1 - (1 - q) * (1 - q)); }        // coils quickly, then hangs
    if (t < hitAt) { const q = (t - windAt) / (hitAt - windAt); return b + (c - b) * q * q * (1.6 - 0.6 * q); } // and explodes
    if (t < pastAt) { const q = (t - hitAt) / (pastAt - hitAt); return c + (d - c) * (1 - (1 - q) * (1 - q)); }
    if (t < hold) return d;
    return d + (e - d) * smooth(unit((t - hold) / (done - hold)));
  };
  for (let i = 0; i < 14; i++) out[i] = at(from[i], tech.wind[i], tech.hit[i], tech.past[i], tech.end[i], t + LAG[i] * Math.min(1, m.startup / 12));
  out.spin = at(0, tech.wind.spin, tech.hit.spin, tech.past.spin, tech.end.spin, t);
  const q = unit((t - windAt * 0.5) / (pastAt + 2 - windAt * 0.5)); out.hop = tech.hop * 4 * q * (1 - q);
  return out;
}
