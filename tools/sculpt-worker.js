// Sculpts fighters in the background so the menus stay smooth.
import { pack } from "./fighters.js";
self.onmessage = ({ data: char }) => {
  const parts = pack(char), move = [];
  for (const g of Object.values(parts)) for (const v of Object.values(g)) move.push((Array.isArray(v) ? v[0] : v).buffer);
  self.postMessage({ char, parts }, [...new Set(move)]);
};
