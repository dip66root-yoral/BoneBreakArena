/*
 * Makes a copy of the game that runs from any plain web host, with no server program:
 * against the computer, or two players on one keyboard. Online play needs server.js.
 *   node tools/web.mjs <output folder>
 */
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), out = path.resolve(process.argv[2] || path.join(root, "web"));
const copy = (from, to) => { mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); cpSync(path.join(root, from), path.join(out, to), { recursive: true }); };
copy("public", ".");
for (const f of ["three.module.js", "three.core.js"]) copy(`node_modules/three/build/${f}`, `vendor/${f}`);
const css = readFileSync(path.join(out, "style.css"), "utf8");
for (const [, f] of css.matchAll(/url\("fonts\/([^"]+)"\)/g)) copy(`node_modules/@fontsource/${f}`, `fonts/${f}`);

// Some hosts refuse unknown file types such as .bin, so the models travel as text inside .json files
for (const f of readdirSync(path.join(out, "models")).filter(f => f.endsWith(".bin"))) {
  const at = path.join(out, "models", f);
  writeFileSync(at.replace(/bin$/, "json"), JSON.stringify({ model: readFileSync(at).toString("base64") })); rmSync(at);
}
const loader = path.join(out, "fighters.js"), code = readFileSync(loader, "utf8"), before = "get(`models/${id}.bin`).then(r => r.arrayBuffer())";
if (!code.includes(before)) throw new Error("fighters.js loads its models differently now");
writeFileSync(loader, code.replace(before, "get(`models/${id}.json`).then(r => r.json()).then(j => Uint8Array.from(atob(j.model), c => c.charCodeAt(0)).buffer)"));
rmSync(path.join(out, "arena/layers.json"));
rmSync(path.join(out, "voice/HOW-TO.txt"), { force: true });

let html = readFileSync(path.join(out, "index.html"), "utf8");
const swap = (a, b) => { if (!html.includes(a)) throw new Error(`index.html no longer contains: ${a}`); html = html.replace(a, b); };
swap('  <script defer src="/socket.io/socket.io.js"></script>\n', "");
for (const act of ["quick", "room"]) swap(html.split("\n").find(line => line.includes(`<button data-act="${act}"`)) + "\n", ""); // no server, no online play
swap("<title>Bonebreak Arena</title>", `<title>Bonebreak Arena</title>
  <meta name="claude:search" content="Bonebreak Arena, an original 3D one-on-one fighting game with three arenas: a temple under a blood-red moon, a frozen bridge and a stormy mountain top. Pick one of twelve dark martial arts fighters and play against the computer or against a second player on the same keyboard, on a computer or a phone, best of three rounds, with combos, thrown fire and special moves.">`);
writeFileSync(path.join(out, "index.html"), html);
