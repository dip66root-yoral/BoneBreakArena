/*
 * server.js: serves the game files and referees online matches.
 *
 * Players only ever send their button presses. The server runs the real fight and
 * sends the result back 20 times a second, so nobody can fake their health or position.
 *
 * Anybody on the internet can send this server anything, so every message is checked, counted and
 * run inside a safety net (see "Keeping the server safe"): one bad visitor must never stop the game for the others.
 */
const path = require("path");
const http = require("http");
const { randomInt } = require("crypto");
const express = require("express");
const { Server } = require("socket.io");
const Sim = require("./public/sim.js");

const PORT = process.env.PORT || 3000;
const TICK_MS = 1000 / 60;
const SNAPSHOT_EVERY = 3;       // ticks between updates sent to the players
const MAX_INPUTS_AHEAD = 120;   // ignore button presses claiming to be from the far future
const MAX_ROOMS = 500;
const PAUSES = 2;               // how often each player may pause an online match
const PAUSE_MS = 30000;         // the longest one pause lasts, so nobody can hold the other there
const RESUME_MS = 3000;         // the countdown before the fight goes on
const MAX_PLAYERS = 700;        // connections at once, all together
const MAX_PER_ADDRESS = 24;     // connections at once from one internet address. A school or a family shares one
const MAX_MESSAGES = 200;       // messages a second from one player. A fight needs about 60
const MAX_WRONG_CODES = 12;     // wrong room codes a minute from one address, so nobody can guess their way into a room
const MAX_REQUESTS = 1500;      // files a minute for one address. Opening the game takes about 130
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0 or 1: easy to misread

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  transports: ["websocket"], maxHttpBufferSize: 2000, connectTimeout: 10000,
  allowRequest: (req, answer) => {
    const from = req.headers.origin, a = addressOf(req);
    const ownPage = !from || sameHost(from, req.headers.host); // other websites may not use this server for their pages
    answer(null, ownPage && io.engine.clientsCount < MAX_PLAYERS && (!a || (players.get(a) || 0) < MAX_PER_ADDRESS));
  },
});

// ---- Keeping the server safe -----------------------------------------------

const players = new Map(); // address -> how many connections it has
const counts = new Map();  // "what address" -> how often in this minute
setInterval(() => counts.clear(), 60000).unref();

// Render passes the visitor's address on in a header. If it ever stops, everybody would look like one visitor: then nobody is counted.
const addressOf = req => String(req.headers["cf-connecting-ip"] || (process.env.RENDER ? "" : req.socket.remoteAddress));
function sameHost(origin, host) { try { return new URL(origin).host === host; } catch { return false; } }
// Counts one more, and says whether that is still allowed
function allowed(what, address, most) {
  if (!address) return true;
  const key = `${what} ${address}`, n = (counts.get(key) || 0) + 1;
  if (n === 1 && counts.size > 50000) return false;
  counts.set(key, n);
  return n <= most;
}

io.engine.on("connection", raw => {
  const a = addressOf(raw.request), n = (players.get(a) || 0) + 1;
  players.set(a, n);
  raw.on("close", () => { const left = players.get(a) - 1; if (left > 0) players.set(a, left); else players.delete(a); });
  if (a && n > MAX_PER_ADDRESS) raw.close(); // many at the same moment
});

process.on("uncaughtException", e => { if (e.syscall === "listen") throw e; console.error("Went on after an error:", e); });
process.on("unhandledRejection", e => console.error("Went on after an error:", e));
// Render keeps connections open and uses them again, up to 75 seconds later. If we close one first, a visitor gets "502 Bad Gateway".
server.keepAliveTimeout = server.headersTimeout = 120000; server.requestTimeout = 125000; server.maxHeadersCount = 60;

// Where the page may connect to: only this server. The browser is told its name by Render, never by what a visitor sends
const HOME = process.env.RENDER_EXTERNAL_HOSTNAME ? `'self' wss://${process.env.RENDER_EXTERNAL_HOSTNAME}` : "'self' ws:";
app.disable("x-powered-by");
app.use((req, res, next) => {
  if (!allowed("files", addressOf(req), MAX_REQUESTS)) return res.status(429).set("Retry-After", "60").send("Too many requests. Try again in a minute.");
  res.set({
    // The page may only run its own scripts and talk to its own server, no other website may show it inside its own page,
    // and text can only become page content through the one gate in game.js (ownHTML). So nobody can bring their own code to a player.
    "Content-Security-Policy": `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src ${HOME} data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bonebreak bonebreak-sounds`,
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), display-capture=(), usb=(), serial=(), hid=(), bluetooth=(), payment=(), clipboard-read=()", "Strict-Transport-Security": "max-age=31536000",
    "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Resource-Policy": "same-origin",
  });
  next();
});
app.use(express.static(path.join(__dirname, "public")));
app.use("/vendor", express.static(path.join(__dirname, "node_modules/three/build"), { maxAge: "1d" }));
app.use("/fonts", express.static(path.join(__dirname, "node_modules/@fontsource"), { maxAge: "30d" }));

app.use((req, res) => res.status(404).send("Not found"));
app.use((e, req, res, next) => { if (res.headersSent) return next(e); res.status(e.status || 500).send("That did not work."); }); // never shows visitors how the server is built

const rooms = new Map(); // code -> room
let waiting = null;      // the player waiting for a quick match

// ---- Rooms ---------------------------------------------------------------

function createRoom(isPrivate) {
  if (rooms.size >= MAX_ROOMS) return null;
  let code;
  do {
    code = Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
  } while (rooms.has(code));
  const room = {
    code, isPrivate, phase: "waiting", players: [null, null],
    picks: [{ char: 0, locked: false }, { char: 3, locked: false }],
    rematch: ["", ""], // what each player wants after a match: "again" (same fighters), "change" (choose again), or nothing yet
    wins: [0, 0],      // matches won in this room
    arena: randomInt(Sim.ARENAS.length), // which arena they fight in; the first player chooses it once both fighters are taken
    match: 0, state: null, inputs: null, events: [],
    pauses: [PAUSES, PAUSES], pause: null, // pause: { by: which player, until: when it ends }
  };
  rooms.set(code, room);
  return room;
}

function join(room, socket) {
  const slot = room.players.indexOf(null);
  room.players[slot] = socket;
  socket.data.room = room;
  socket.data.slot = slot;
  socket.join(room.code);
  if (room.players.every(Boolean)) room.phase = "select";
  sendRoom(room);
}

function leave(socket) {
  if (waiting === socket) waiting = null;
  const room = socket.data.room;
  if (!room) return;
  socket.data.room = null;
  socket.leave(room.code);
  // Walking out of a fight loses it, so nobody can save a streak by leaving.
  const fled = room.phase === "fight";
  if (fled) { socket.data.streak = 0; const stayed = room.players[1 - socket.data.slot]; if (stayed) stayed.data.streak++; }
  // A match needs both players, so the room closes when either one leaves.
  rooms.delete(room.code);
  for (const other of room.players) {
    if (!other || other === socket) continue;
    other.data.room = null;
    other.leave(room.code);
    other.emit("opponentLeft", { fled, streak: other.data.streak });
  }
}

// Matches in a row each player has won. It belongs to the player, so it goes along to the next opponent.
const streaks = room => room.players.map(p => (p ? p.data.streak : 0));

function sendRoom(room) {
  room.players.forEach((socket, slot) => {
    if (socket) socket.emit("room", {
      code: room.code, isPrivate: room.isPrivate, phase: room.phase, slot,
      picks: room.picks, rematch: room.rematch, wins: room.wins, streaks: streaks(room), arena: room.arena,
    });
  });
}

function countMatch(room) {
  const w = room.state.matchWinner;
  if (w < 0) return; // a draw changes nothing
  room.wins[w]++;
  room.players[w].data.streak++;
  room.players[1 - w].data.streak = 0;
}

function startMatch(room, quick = false) {
  room.phase = "fight";
  room.match++;
  room.state = Sim.createMatch(room.picks[0].char, room.picks[1].char, quick);
  room.inputs = [0, 1].map(() => ({ byFrame: new Map(), last: 0, late: 0, newest: 0 }));
  room.events = [];
  room.pauses = [PAUSES, PAUSES];
  room.pause = null;
  io.to(room.code).emit("start", { match: room.match, chars: room.picks.map(p => p.char), quick, wins: room.wins, streaks: streaks(room), arena: room.arena });
}

// Tells both players how long the pause still lasts. No time left means the fight goes on.
function sendPause(room) {
  const left = room.pause ? Math.max(0, room.pause.until - performance.now()) : 0;
  io.to(room.code).emit("pause", { m: room.match, by: room.pause ? room.pause.by : -1, left, pauses: room.pauses });
}

// ---- Messages from players -------------------------------------------------

io.on("connection", socket => {
  const address = addressOf(socket.request);
  let second = 0, sent = 0;
  socket.data.streak = 0;
  socket.on("error", () => socket.disconnect(true));
  // Every message goes through here: too many, or one that breaks something, costs the sender the connection and nobody else anything
  const on = (name, run) => socket.on(name, msg => {
    const now = Math.floor(performance.now() / 1000);
    if (now !== second) { second = now; sent = 0; }
    if (++sent > MAX_MESSAGES) return socket.disconnect(true);
    try { run(msg); } catch (e) { console.error(`Bad "${name}" message:`, e.message); socket.disconnect(true); }
  });

  on("quick", () => {
    leave(socket);
    if (waiting && waiting.connected) {
      const opponent = waiting;
      const room = createRoom(false);
      if (!room) return socket.emit("problem", "The server is full. Try again in a minute.");
      waiting = null;
      join(room, opponent);
      join(room, socket);
    } else {
      waiting = socket;
      socket.emit("searching");
    }
  });

  on("create", () => {
    leave(socket);
    const room = createRoom(true);
    if (!room) return socket.emit("problem", "The server is full. Try again in a minute.");
    join(room, socket);
  });

  on("join", code => {
    leave(socket);
    const room = typeof code === "string" && code.length < 20 ? rooms.get(code.trim().toUpperCase()) : null;
    if (!room && !allowed("wrong code", address, MAX_WRONG_CODES)) return socket.emit("problem", "Too many wrong codes. Wait a minute, then try again.");
    if (!room) return socket.emit("problem", "No room has that code. Check it with your friend.");
    if (room.phase !== "waiting") return socket.emit("problem", "That room already has two players.");
    join(room, socket);
  });

  on("leave", () => leave(socket));

  on("pick", pick => {
    const room = socket.data.room;
    if (!room || room.phase !== "select" || !pick) return;
    const mine = room.picks[socket.data.slot];
    if (mine.locked || !Number.isInteger(pick.char) || !Sim.CHARS[pick.char]) return;
    mine.char = pick.char;
    mine.locked = !!pick.locked;
    if (room.picks.every(p => p.locked)) room.phase = "arena";
    sendRoom(room);
  });

  // Comes after both fighters are taken. The first player looks at the arenas, then takes one, and the fight starts.
  on("arena", msg => {
    const room = socket.data.room;
    if (!room || room.phase !== "arena" || socket.data.slot !== 0 || !msg || !Number.isInteger(msg.n) || !Sim.ARENAS[msg.n]) return;
    room.arena = msg.n;
    if (msg.go) startMatch(room);
    else sendRoom(room);
  });

  on("input", msg => {
    const room = socket.data.room;
    if (!room || room.phase !== "fight" || !msg || msg.m !== room.match) return;
    const { f: frame, b: bits } = msg;
    if (!Number.isInteger(frame) || !Number.isInteger(bits) || bits < 0 || bits > 255) return;
    const now = room.state.frame, input = room.inputs[socket.data.slot];
    if (frame > now + MAX_INPUTS_AHEAD) return;
    if (frame >= input.newest) input.newest = frame;
    if (frame >= now) input.byFrame.set(frame, bits);
    else {
      // Too late for its own frame. Use it on the next one so the press is not lost.
      input.late |= bits;
      input.last = bits;
    }
  });

  // The fight stands still for both. Only the player who paused can end it early, and it always ends by itself.
  on("pause", on => {
    const room = socket.data.room, slot = socket.data.slot;
    if (!room || room.phase !== "fight") return;
    if (on && !room.pause && room.pauses[slot] > 0) {
      room.pauses[slot]--;
      room.pause = { by: slot, until: performance.now() + PAUSE_MS };
    } else if (!on && room.pause && room.pause.by === slot) {
      room.pause.until = Math.min(room.pause.until, performance.now() + RESUME_MS);
    } else return;
    sendPause(room);
  });

  // Both want the same fight again: it starts at once. If one wants another fighter, the other keeps theirs.
  on("rematch", wish => {
    const room = socket.data.room;
    if (!room || room.phase !== "over") return;
    room.rematch[socket.data.slot] = wish === "change" ? "change" : "again";
    if (room.rematch.every(Boolean)) {
      const kept = room.rematch.map(w => w === "again");
      room.rematch = ["", ""];
      if (kept.every(Boolean)) return startMatch(room, true);
      room.phase = "select";
      room.arena = (room.arena + 1) % Sim.ARENAS.length; // somewhere else this time
      room.picks.forEach((p, i) => { p.locked = kept[i]; });
    }
    sendRoom(room);
  });

  on("lag", reply => { if (typeof reply === "function") reply(); });
  socket.on("disconnect", () => leave(socket));
});

// ---- Running the fights ----------------------------------------------------

function takeInput(input, frame) {
  let bits = input.byFrame.get(frame);
  if (bits === undefined) bits = input.last; // nothing arrived yet: assume they still hold the same buttons
  else input.last = bits;
  input.byFrame.delete(frame);
  bits |= input.late;
  input.late = 0;
  return bits;
}

function tickRoom(room) {
  const s = room.state, frame = s.frame;
  const used = room.inputs.map(input => takeInput(input, frame));
  room.events.push(...Sim.step(s, used[0], used[1]));

  const over = s.phase === "over";
  if (over) { room.phase = "over"; countMatch(room); }
  if (over || s.frame % SNAPSHOT_EVERY === 0) {
    room.players.forEach((socket, slot) => socket.emit("snap", {
      m: room.match, s, held: used, ev: room.events,
      // How early this player's presses are arriving. Their browser uses it to stay in step.
      ahead: room.inputs[slot].newest - frame,
    }));
    room.events = [];
  }
  if (over) sendRoom(room);
}

function runRoom(room, now) {
  if (room.pause) {
    if (now < room.pause.until) return;
    room.pause = null;
    sendPause(room);
  }
  tickRoom(room);
}

function closeBroken(room, e) {
  console.error("Closed a broken room:", e);
  rooms.delete(room.code);
  for (const p of room.players) if (p) { p.data.room = null; p.leave(room.code); p.emit("opponentLeft", { fled: false, streak: p.data.streak }); }
}

let last = performance.now(), owed = 0;
setInterval(() => {
  const now = performance.now();
  owed = Math.min(owed + now - last, 250);
  last = now;
  while (owed >= TICK_MS) {
    owed -= TICK_MS;
    for (const room of rooms.values()) {
      if (room.phase !== "fight") continue;
      try { runRoom(room, now); } catch (e) { closeBroken(room, e); } // a fight that breaks takes no other fight with it
    }
  }
}, 5);

server.on("error", e => {
  if (e.code !== "EADDRINUSE") throw e;
  console.log(`Port ${PORT} is already in use. Bonebreak Arena may be running in another window: try http://localhost:${PORT}`);
  process.exit(1);
});
server.listen(PORT, () => {
  console.log(`Bonebreak Arena is open: http://localhost:${PORT}`);
  console.log("Press Ctrl+C to stop.");
});
