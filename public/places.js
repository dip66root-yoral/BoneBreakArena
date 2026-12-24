/*
 * places.js: the arenas. Each was built, lit and drawn ahead of time (tools/places.js), so here it is a floor
 * picture and a few flat layers at different depths, plus what moves: fire, snow, rain, lightning.
 *
 * light: how the arena changes the light on a fighter, compared with the temple, as [red, green, blue]
 *        from the front, from behind, from the side and from all around.
 * build: puts the pictures up. k is the box of parts in stage.js.
 */
import * as THREE from "./vendor/three.module.js";

const TEMPLE_FIRES = [[250, -215], [1350, -215], [-150, -330], [1750, -330]];
const TEMPLE_BLAZE = [[330, -300, 0.05], [455, -330, 0.5], [575, -345, 0.75], [690, -350, 0.35], [910, -350, 0.6], [1025, -345, 0.3], [1145, -330, 0.8], [1270, -300, 0.15], [-330, -300, 0.4], [1930, -300, 0.45]]; // fires along the steps: x, z, and how hot the fight must be before each one is lit
const TEMPLE_BANNERS = [[-40, -380], [180, -520], [1420, -520], [1640, -380]];
const BRIDGE_POSTS = [[-430, 0.7], [-80, 0.5], [270, 0], [590, 0.65], [1010, 0.4], [1330, 0], [1680, 0.55], [2030, 0.75]]; // x, and how hot the fight must be before its fire is lit
const PEAK_MARKS = [[215, 324, 0], [215, 262, 0.35], [215, 200, 0.6], [1390, 354, 0], [1390, 292, 0.45], [1390, 230, 0.7], [505, 186, 0.2], [505, 124, 0.5], [1105, 214, 0.3], [1105, 152, 0.65]]; // the marks on the stones: x, y, and how hot the fight must be before each one glows

export const PLACES = {
  temple: {
    light: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    pictures: ["sky", "temple", "floor", "steps", "banner", "gate", "bowl", "mist"], still: "arena/",
    build(k) {
      // The temple, the steps and the floor go on past the edge of their pictures, mirrored, for windows wider than 16:9.
      k.flat("sky", [-2600, 4200], [-1270, 2130], -3000, 0, { solid: true, color: "#c9c0c0" });
      k.flat("temple", [-520, 2120], [60, 960], -940, 1, { parts: [[-0.4, 0.2, 0.34, 0.9], [0.66, 0.2, 1.4, 0.9], [0.34, 0.86, 0.66, 1]] });
      k.floor([-500, 2100], [-480, 400], 2, "#c4bcbc");
      k.flat("steps", [-460, 2060], [-60, 860], -470, 3, { parts: [[-0.4, 0.74, 1.4, 0.96], [0.14, 0.36, 0.3, 0.74], [0.69, 0.36, 0.86, 0.74]] });
      TEMPLE_BANNERS.forEach(([x, z], i) => k.flat("banner", [x - 60, x + 60], [165, 495], z, 4, { sway: i + 1, color: "#8a6f6c" }));
      k.flat("gate", [40, 1560], [-60, 700], -400, 5, { parts: [[0, 0, 1, 0.35], [0.14, 0.35, 0.24, 0.96], [0.76, 0.35, 0.86, 0.96], [0.27, 0.35, 0.73, 0.66]] });
      k.mist(["#3d3842", "#543836", "#3d3842"], 0.3, 6);
      for (const [x, z] of TEMPLE_FIRES) k.flat("bowl", [x - 100, x + 100], [-40, 160], z, 7);
      TEMPLE_FIRES.forEach(([x, z], i) => k.burn(x, 128, z, 230, i * 0.37 + 0.1, { value: 1 }, 7.3));
      TEMPLE_BLAZE.forEach(([x, z, from], i) => k.whenHot(from, 0.72, lit => k.burn(x, 2, z, 120 + (i * 53) % 60, i * 0.29, lit, 6.5)));
      k.embers();
    },
  },

  bridge: {
    light: [[0.8, 1.08, 1.6], [0.3, 1.7, 5.4], [0.7, 1.35, 1.1], [0.85, 1.05, 1.25]],
    pictures: ["sky", "keep", "cliffs", "towers", "floor", "rail"], still: "arena/bridge/",
    build(k) {
      k.flat("sky", [-2600, 4200], [-1270, 2130], -3000, 0, { solid: true, color: "#c4ccd6" });
      k.cut("keep", 1, "#b4bcc8"); k.cut("cliffs", 2, "#c4ccd6"); k.mist(["#4d6c8c", "#3c587a", "#4d6c8c"], 0.34, 2.5, -700, 1.9); k.cut("towers", 3, "#ccd4de");
      k.floor([-500, 2100], [-240, 400], 4, "#b8c0ca");
      for (const [x] of BRIDGE_POSTS) k.flat("bowl", [x - 82, x + 82], [36, 200], -268, 4.5, { color: "#8ea4c0" });
      k.cut("rail", 5, "#c4ccd6");
      BRIDGE_POSTS.forEach(([x, from], i) => k.whenHot(from, 1, lit => k.burn(x, 172, -262, 150, i * 0.31, lit, 5.5, true)));
      k.mist(["#54708e", "#486484", "#54708e"], 0.24, 6);
      k.snow();
    },
  },

  peak: {
    light: [[0.82, 1.03, 1.5], [0.85, 1.7, 2], [1.1, 1.1, 1.15], [0.95, 1, 1.1]],
    pictures: ["sky", "crags", "trees", "floor", "stones", "marks"], still: "arena/peak/",
    build(k) {
      k.flat("sky", [-2600, 4200], [-1270, 2130], -3000, 0, { solid: true, color: "#e4e4ec", flare: 2.2 });
      k.lightning();
      k.cut("crags", 1, "#e6e6f0", 0.5); k.mist(["#5a586c", "#48465a", "#5a586c"], 0.4, 2, -640, 1.9); k.cut("trees", 3, "#f0f0f8", 0.4);
      k.floor([-500, 2100], [-345, 400], 4, "#e2e2e8", 0.8); k.cut("stones", 5, "#fff", 0.9);
      const glow = { value: 0.5 }; k.cut("marks", 5.2, "#3d8dff", 0, glow); k.each(t => (glow.value = 0.5 + 0.35 * k.heat() + 0.12 * Math.sin(t * 1.7)));
      PEAK_MARKS.forEach(([x, y, from], i) => k.whenHot(from, 1, lit => k.shine(x, y, -300, 160, i * 0.4, lit, 5.3, "#2f7dff")));
      k.mist(["#3e3e50", "#4a485a", "#3e3e50"], 0.3, 6);
      k.rain();
    },
  },
};
