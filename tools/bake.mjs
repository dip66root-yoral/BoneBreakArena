/*
 * Rebuilds public/models and public/arena after a change to tools/fighters.js, sculpt.js or stage.js.
 * Players never need this. To use it:  npm install --no-save playwright meshoptimizer  then  npm run bake
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const need = createRequire(import.meta.url), root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = need(process.env.PLAYWRIGHT || "playwright");
const only = process.argv[2]; // "fighters", "faces", "arena" (the temple), "bridge" or "peak" to redo one part; add a fighter's id to redo only that one
const { LAYERS, FLOOR } = need("../public/arena/layers.json"), ids = need("../public/sim.js").CHARS.map(c => c.id);
const app = express();
app.use("/tools", express.static(path.join(root, "tools")));
app.use("/vendor", express.static(path.join(root, "node_modules/three/build")));
app.use("/meshopt", express.static(process.env.MESHOPT || path.join(root, "node_modules/meshoptimizer")));
const server = app.listen(0), url = `http://localhost:${server.address().port}/tools/bake.html`;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const open = async () => { const p = await browser.newPage(); p.on("pageerror", e => console.log(e.message)); p.on("console", m => m.type() === "error" && console.log(m.text().slice(0, 900))); await p.goto(url); await p.waitForFunction(() => window.bake); return p; };
const save = (name, data) => { const f = path.join(root, "public", name), b = Buffer.from(data.replace(/^data:[^,]*,/, ""), "base64"); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, b); return `${name} ${Math.round(b.length / 1024)} KB`; };
const jobs = [];
if (!["arena", "bridge", "peak"].includes(only)) ids.forEach((id, i) => (!process.argv[3] || process.argv[3] === id) && jobs.push(async p => {
  if (only !== "faces") { const g = await p.evaluate(i => bake.fighter(i), i); console.log(save(`models/${id}.bin`, g.data), g.vertices, "points", g.triangles, "triangles, simple version", g.simple); }
  const face = await p.evaluate(i => bake.face(i), i); if (face) console.log(save(`models/${id}.webp`, face));
}));
for (const place of ["bridge", "peak"]) if (!only || only === place) jobs.push(async p => { const a = await p.evaluate(n => bake.arena(null, null, n), place); for (const k in a) console.log(save(`arena/${place}/${k}.webp`, a[k].url), a[k].pieces, "pieces"); writeFileSync(path.join(root, `public/arena/${place}/layers.json`), JSON.stringify(Object.fromEntries(Object.entries(a).filter(([, v]) => v.cut).map(([k, v]) => [k, v.cut])))); });
if (!only || only === "arena") jobs.push(async p => { const a = await p.evaluate(([l, f]) => bake.arena(l, f), [LAYERS, FLOOR]); for (const k in a) console.log(save(`arena/${k}.webp`, a[k].url), a[k].pieces, "pieces"); });
await Promise.all([0, 1, 2].map(async () => { for (let job; (job = jobs.shift());) { const p = await open(); await job(p); await p.close(); } }));
const p = await open(); writeFileSync(path.join(root, "public/models/fighters.json"), JSON.stringify(await p.evaluate(() => bake.details())));
await browser.close(); server.close();
