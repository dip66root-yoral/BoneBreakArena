/*
 * audio-manager.js: plays the sounds from sounds.js.
 *
 * A blow is never one sound. It is a few layers, mixed by how hard it landed, and the path to the speakers is:
 *
 *   fight sounds -> slow-motion filter -+-> master volume -> soft low-pass -> compressor -> limiter -> speakers
 *   menu and match cues ----------------+      (and a little of each goes through the temple's echo)
 *   background music -------------------+
 *
 * In here, `power` runs 0 to 1, `pan` runs -1 (left) to 1 (right), and `throat` is a fighter's own depth.
 * The announcer lives in announcer.js.
 */
(function (root) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), OPEN = 15000, MOST = 28; // most sounds at the same time
  const LEVEL = {
    slap: 3.6, slap2: 3.6, thump: 1.2, crunch: 3, wood: 3, whoosh: 0.12, huff: 0.75, grunt: 0.55, blade: 2.6, blunt: 2.4, breakguard: 1.1, land: 0.35,
    jinzoCall: 0.22, jinzoStrike: 0.6, morwenCall: 0.45, morwenStrike: 0.75, magnarrCall: 0.45, magnarrStrike: 1, nyxCall: 0.3, nyxStrike: 0.65, skadeCall: 0.25, skadeStrike: 0.6, motleyCall: 0.5, motleyStrike: 0.45,
    adisaCall: 0.75, adisaStrike: 0.35, brakkaCall: 0.7, brakkaStrike: 1.05, corvinCall: 0.45, corvinStrike: 0.5, suriCall: 0.35, suriStrike: 0.85, thorCall: 0.6, thorStrike: 0.8, winterCall: 0.7, winterStrike: 0.6, voidCall: 0.6, voidStrike: 0.75, starxCall: 0.55, starxStrike: 0.75, zap: 0.75, freeze: 0.55, thunder: 1, boom: 1, fireball: 0.75,
    tick: 0.14, click: 1, back: 0.9, gong: 0.55, drums: 0.6, fight: 0.7, versus: 0.8, confirm: 0.85, sting: 0.6, drop: 0.9, ko: 1.9, kocall: 1.1,
  };
  // How much of each sound is heard in the temple's echo. Light hits, blocks and swings stay dry and tight.
  const ECHO = { thump: 0.05, crunch: 0.12, breakguard: 0.2, gong: 0.35, drums: 0.3, versus: 0.35, fight: 0.3, sting: 0.3, confirm: 0.2, drop: 0.5, ko: 0.35, kocall: 0.4, thunder: 0.35, boom: 0.3, fireball: 0.15, slap: 0, slap2: 0, wood: 0, whoosh: 0, huff: 0.04, grunt: 0.04, blade: 0, blunt: 0.03, land: 0, tick: 0, click: 0.05, back: 0.05 }, SPECIAL_ECHO = 0.2;

  // The background music: two recordings that run side by side, and how loud each is in the menus and under a fight.
  // tools/music.mjs makes them. `pad` is the bit before and after the part that repeats, `length` the part itself.
  const MUSIC = { pad: 0.3, length: 160 / 3, menu: { temple: 0.17, drums: 0.085 }, fight: { temple: 0.065, drums: 0.085 }, away: { temple: 0, drums: 0 } };

  class AudioManager {
    constructor() {
      this.ctx = null; this.kept = {}; this.last = {}; this.live = new Set(); this.played = []; this.mood = "menu"; this.songs = null; this.tries = 0; this.pressed = false; this.quiet = false;
      this.muted = false; this.level = 0; this.still = 0; this.clock = -1; this.restarts = 0; // every visit starts with sound on: one slip on the M key must not silence the game for good
    }

    // Browsers only allow sound after a click or a key, so this is called on every one of them (pressed: true), and once
    // at the very start: then everything is ready, and the music begins in the instant sound is allowed.
    wake(pressed) {
      if (pressed) this.pressed = true;
      if (this.ctx) { if (this.ctx.state !== "running" && pressed) this.ctx.resume().catch(() => {}); this.startMusic(); return; }
      const C = root.AudioContext || root.webkitAudioContext; if (!C) return;
      try { this.connect(new C()); } catch { this.ctx = null; return; }
      this.prepare(); this.startMusic();
    }

    connect(ctx) {
      this.ctx = ctx;
      const squeeze = (threshold, knee, ratio, attack, release) => { const c = ctx.createDynamicsCompressor(); Object.entries({ threshold, knee, ratio, attack, release }).forEach(([k, v]) => (c[k].value = v)); return c; };
      this.fight = ctx.createGain(); this.slow = ctx.createBiquadFilter(); this.slow.type = "lowpass"; this.slow.frequency.value = OPEN; this.slow.Q.value = 0.5;
      this.cues = ctx.createGain();
      this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 1;
      this.trim = ctx.createGain(); this.trim.gain.value = 0.75; // a compressor turns everything up again by itself; this takes that back
      const glue = squeeze(-16, 10, 4, 0.004, 0.16), limiter = squeeze(-5, 0, 20, 0.001, 0.08), last = ctx.createWaveShaper(), soft = ctx.createBiquadFilter();
      soft.type = "lowpass"; soft.frequency.value = 5200; soft.Q.value = 0.5; // takes the edge off everything
      this.echo = ctx.createConvolver(); this.echo.buffer = this.temple(1.5);
      // Straight up to 0.8, then it bends, so even the first instant of a huge hit cannot go past full volume
      last.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = i / 2048 - 1, a = Math.abs(x); return Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)); });
      this.music = ctx.createGain(); this.music.connect(this.master);
      this.fight.connect(this.slow); this.slow.connect(this.master); this.cues.connect(this.master);
      this.echo.connect(this.slow); this.master.connect(soft); soft.connect(glue); glue.connect(this.trim); this.trim.connect(limiter); limiter.connect(last); last.connect(ctx.destination);
      this.ear = ctx.createAnalyser(); this.ear.fftSize = 1024; this.heard = new Float32Array(1024); last.connect(this.ear); // listens to exactly what leaves the game
      this.limiter = limiter;
    }

    /*
     * Called a few times a second. Measures how loud the game is right now (level, 0 to 1), and starts the sound again if it
     * is stuck, which happens when headphones or speakers come and go. Returns "on", "off" or "blocked" by the browser.
     */
    check() {
      const { ctx } = this; if (!ctx) { this.level = 0; return this.muted ? "off" : "blocked"; }
      this.ear.getFloatTimeDomainData(this.heard); let top = 0; for (const v of this.heard) top = Math.max(top, Math.abs(v)); this.level = top;
      if (this.muted) return "off";
      const stuck = ctx.state === "closed" || ctx.state === "running" && ctx.currentTime === this.clock; this.clock = ctx.currentTime; this.still = stuck ? this.still + 1 : 0;
      if (this.still > 12 && this.pressed && this.restarts < 5) this.restart();
      return ctx.state === "running" && this.still < 4 ? "on" : "blocked";
    }
    restart() {
      const C = root.AudioContext || root.webkitAudioContext, old = this.ctx; this.restarts++; this.still = 0; this.clock = -1; this.songs = null; this.tries = 0; this.live.clear(); this.last = {};
      try { this.connect(new C()); old.close().catch(() => {}); this.ctx.resume().catch(() => {}); this.startMusic(); } catch { /* the next check tries again */ }
    }

    // The echo of a stone courtyard: noise that fades and gets duller
    temple(seconds) {
      const { ctx } = this, n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (0.22 - 0.17 * t); d[i] = i < 600 ? 0 : l * (1 - t) ** 2 * Math.exp(-t * 4); } }
      return b;
    }

    // Works the sounds out on another processor core. Where that is not allowed, one at a time in between pictures.
    async prepare() {
      const left = new Set(Sounds.names.filter(n => !this.kept[n]));
      const here = () => { const n = left.values().next().value; if (n) { left.delete(n); this.sound(n); setTimeout(here, 40); } };
      try {
        const code = await (await fetch("sounds.js")).text(), at = URL.createObjectURL(new Blob([code, "\nonmessage = e => { for (const n of e.data) { const s = Sounds.render(n); postMessage([n, s], [s.buffer]); } };"], { type: "text/javascript" }));
        const gate = globalThis.trustedTypes && trustedTypes.createPolicy("bonebreak-sounds", { createScriptURL: url => { if (url !== at) throw new TypeError("only our own sounds"); return url; } });
        const w = new Worker(gate ? gate.createScriptURL(at) : at); this.worker = true;
        w.onerror = () => { this.worker = false; w.terminate(); here(); };
        w.onmessage = ({ data: [n, s] }) => { left.delete(n); this.kept[n] ??= this.keep(s); if (!left.size) { w.terminate(); URL.revokeObjectURL(at); } };
        w.postMessage([...left]);
      } catch { this.worker = false; here(); }
    }
    keep(samples) { const b = this.ctx.createBuffer(1, samples.length, Sounds.RATE); b.copyToChannel(samples, 0); return b; }
    sound(name) { return (this.kept[name] ??= this.keep(Sounds.render(name))); }

    /*
     * One layer. rate: below 1 is deeper and slower. vary: random change in pitch, 0.05 is 5% up or down.
     * delay and gap are in seconds; the same sound is not started twice within `gap`.
     */
    play(name, { rate = 1, volume = 1, pan = 0, vary = 0.05, delay = 0, gap = 0.035, to = this.cues } = {}) {
      const { ctx } = this; if (!ctx || this.muted || this.quiet || !this.pressed && ctx.state !== "running") return; // quiet: the show fight behind the menu
      const at = ctx.currentTime + delay; if (Math.abs(at - (this.last[name] ?? -9)) < gap) return; this.last[name] = at;
      if (this.live.size >= MOST) this.stop(this.live.values().next().value);
      const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      s.buffer = this.sound(name); s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = LEVEL[name] * volume;
      s.connect(g); if (p) { p.pan.value = clamp(pan, -1, 1) * 0.6; g.connect(p); p.connect(to); } else g.connect(to);
      const wet = ECHO[name] ?? SPECIAL_ECHO; if (wet) { const e = ctx.createGain(); e.gain.value = wet; g.connect(e); e.connect(this.echo); }
      const one = { s, g, to }; this.live.add(one); s.onended = () => { this.live.delete(one); g.disconnect(); if (p) p.disconnect(); };
      s.start(at); this.played.push(name); if (this.played.length > 90) this.played.shift();
      return one;
    }
    stop(one) { this.live.delete(one); const t = this.ctx.currentTime; one.g.gain.setTargetAtTime(0, t, 0.008); try { one.s.stop(t + 0.05); } catch { /* it had ended */ } }

    // ----- Background music -----

    // Fetched once there is sound to play it with, so it never holds up the start of the game
    async startMusic() {
      const { ctx } = this; if (!ctx || this.muted || this.songs || this.tries > 2) return;
      const songs = (this.songs = {});
      try {
        const names = Object.keys(MUSIC.menu), clips = await Promise.all(names.map(async n => { const r = await fetch(`music/${n}.mp3`); if (!r.ok) throw new Error(n); return ctx.decodeAudioData(await r.arrayBuffer()); }));
        const at = ctx.currentTime + 0.05;
        names.forEach((n, i) => {
          const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = clips[i]; s.loop = true; s.loopStart = MUSIC.pad; s.loopEnd = MUSIC.pad + MUSIC.length;
          g.gain.value = 0; s.connect(g); g.connect(this.music); s.start(at, MUSIC.pad); songs[n] = g.gain;
        });
        this.mix(1.2);
      } catch { this.songs = null; this.tries++; } // no music is no reason to stop the game; the next press tries again
    }
    // Which mix is playing: "menu", "fight" (softer, more drums) or "away" (the tab is hidden)
    setMood(mood) { if (mood === this.mood) return; this.mood = mood; this.mix(mood === "away" ? 0.1 : 0.7); }
    mix(slowness) { for (const n in this.songs) { const g = this.songs[n], t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(MUSIC[this.mood][n], t, slowness); } }
    // Makes room for something more important, then comes back
    duck(level, seconds, back) { const { gain } = this.music, t = this.ctx.currentTime; gain.cancelScheduledValues(t); gain.setTargetAtTime(level, t, 0.06); gain.setTargetAtTime(1, t + seconds, back); }

    mute(off) {
      this.muted = off; if (!off) this.startMusic();
      if (this.ctx) {
        const { gain } = this.master, t = this.ctx.currentTime; gain.cancelScheduledValues(t); gain.setTargetAtTime(off ? 0 : 1, t, 0.01); // a tiny fade, so it does not pop
        if (off) for (const one of [...this.live]) this.stop(one); // or old echoes would come back when it is turned on again
      }
    }

    // ----- Blows -----

    // stop: how long the game holds still on this blow. The breath is knocked out of them when it lets go.
    hit({ damage = 40, heavy = false, launch = false, combo = 1, stop = 0, pan = 0, throat = 1, arm = null }) {
      const power = clamp(damage / 160, 0.2, 1), climb = 2 ** (Math.min(combo - 1, 9) / 12); // one piano key higher for each hit in the combo
      const vary = combo > 1 ? 0.015 : 0.05, one = 1 + (Math.random() * 2 - 1) * vary, L = o => ({ pan, vary: 0, to: this.fight, ...o }); // one random pitch for the whole blow, smaller in a combo so the climb stays clear
      if (arm) this.play(arm, L({ rate: (1.05 - 0.2 * power) * one * climb, volume: 0.55 + 0.6 * power })); // steel or stone, when a weapon did it
      if (heavy || launch) {
        const v = 0.62 + 0.38 * power;
        this.play("thump", L({ rate: one, volume: v })); // stays deep, however long the combo
        this.play("crunch", L({ rate: (1.06 - 0.14 * power) * one * climb, volume: v }));
        if (launch) this.play("whoosh", L({ rate: 0.8, delay: stop }));
        this.play("huff", L({ rate: throat, delay: stop + 0.03 }));
      } else this.play(Math.random() < 0.5 ? "slap" : "slap2", L({ rate: (1.08 - 0.2 * power) * one * climb, volume: (0.6 + 0.9 * power) * (arm ? 0.55 : 1) }));
    }
    block({ heavy = false, pan = 0 }) {
      this.play("wood", { rate: heavy ? 0.8 : 1, volume: heavy ? 1.2 : 0.9, pan, to: this.fight });
      if (heavy) this.play("thump", { rate: 1.2, volume: 0.35, pan, to: this.fight });
    }
    // startup: how many 60ths of a second the attack takes to come out. Quick attacks sound higher.
    swing({ startup = 6, heavy = false, pan = 0, throat = 1 }) {
      this.play("whoosh", { rate: clamp((7 / startup) ** 0.6, 0.55, 1.4), volume: heavy ? 1.5 : 1, pan, to: this.fight });
      if (heavy) this.play("grunt", { rate: throat, vary: 0.07, delay: Math.max(0, startup - 6) / 60, pan, to: this.fight, gap: 0.25 });
    }
    call(id, { pan = 0 }) { this.play(`${id}Call`, { rate: 0.84, volume: 1.1, pan, vary: 0.03, to: this.fight }); }
    strike(id, { pan = 0 }) { this.play(`${id}Strike`, { pan, vary: 0.03, to: this.fight }); }

    // ----- The match -----
    round() { this.play("gong", { vary: 0 }); this.play("drums", { vary: 0, delay: 0.35 }); }
    // The fight, its echo and the music get a little quieter while the announcer talks
    stepBack(seconds) { if (!this.ctx) return; const { gain } = this.fight, t = this.ctx.currentTime; gain.cancelScheduledValues(t); gain.setTargetAtTime(0.6, t, 0.04); gain.setTargetAtTime(1, t + seconds, 0.15); this.duck(0.55, seconds, 0.4); }
    confirm() { this.play("confirm", { vary: 0.02 }); }
    // The final blow: everything already sounding slows down and goes under water, then the bass falls away beneath it
    ko(slowSeconds) {
      const { ctx } = this; if (!ctx) return;
      if (!slowSeconds) return void this.play("gong", { rate: 0.8, vary: 0 }); // time ran out: no slow motion
      this.duck(0.1, slowSeconds * 1.2, 0.8);
      const { frequency } = this.slow, t = ctx.currentTime;
      frequency.cancelScheduledValues(t); frequency.setValueAtTime(Math.max(200, frequency.value), t); frequency.exponentialRampToValueAtTime(380, t + 0.16);
      frequency.setValueAtTime(380, t + slowSeconds * 0.75); frequency.exponentialRampToValueAtTime(OPEN, t + slowSeconds * 1.15);
      for (const { s, to } of this.live) if (to !== this.cues) { s.playbackRate.setValueAtTime(s.playbackRate.value, t); s.playbackRate.linearRampToValueAtTime(s.playbackRate.value * 0.5, t + 0.3); }
      this.play("ko", { vary: 0 }); this.play("drop", { vary: 0, delay: 0.12 });
    }
    // The drums that land together with the announcer's "K.O.!"
    koCall() { this.play("kocall", { vary: 0, delay: 0.07 }); }
    // A new fight starts with clear sound, even if the last one was left in slow motion
    clear() { if (!this.ctx) return; for (const one of [...this.live]) if (one.to !== this.cues) this.stop(one); const f = this.slow.frequency; f.cancelScheduledValues(0); f.setTargetAtTime(OPEN, this.ctx.currentTime, 0.01); }
  }
  AudioManager.LEVEL = LEVEL; AudioManager.MUSIC = MUSIC;
  root.AudioManager = AudioManager;
})(globalThis);
