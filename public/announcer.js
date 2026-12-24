/*
 * announcer.js: the deep voice that calls the names, the rounds and the winner.
 *
 * Every line is a recording. The names, wins and rounds are the player's own clip; k-o, perfect, draw, end-it, the win streaks and
 * the lines for Thor, Captain Winter, Void and Star X are a computer voice (Kokoro, free to use) lowered to match it. Overwrite those files to use your own.
 *
 * ===== TO CHANGE OR ADD VOICE RECORDINGS =====
 * 1. Put the .mp3 or .wav files in  public/voice/
 * 2. Name each file after its line, in small letters with dashes:
 *      brakka.mp3   brakka-wins.mp3   round-1.mp3   final-round.mp3   fight.mp3   k-o.mp3   perfect.mp3   draw.mp3
 * 3. Add its name to VOICE_FILES just below, for example "round-3.mp3". To replace a line, just overwrite its file.
 * Any line without a file is still spoken by the computer's own voice, so you can add them one at a time.
 * The full list of names is in public/voice/HOW-TO.txt.
 */
const VOICE_FILES = [
  "brakka.mp3", "suri.mp3", "skade.mp3", "motley.mp3", "jinzo.mp3", "morwen.mp3", "magnarr.mp3", "nyx.mp3", "adisa.mp3", "dr-corvin.mp3", "thor.mp3", "captain-winter.mp3", "void.mp3", "star-x.mp3",
  "brakka-wins.mp3", "suri-wins.mp3", "skade-wins.mp3", "motley-wins.mp3", "jinzo-wins.mp3",
  "morwen-wins.mp3", "magnarr-wins.mp3", "nyx-wins.mp3", "adisa-wins.mp3", "dr-corvin-wins.mp3", "thor-wins.mp3", "captain-winter-wins.mp3", "void-wins.mp3", "star-x-wins.mp3",
  "round-1.mp3", "fight.mp3", "round-2.mp3", "final-round.mp3", "k-o.mp3", "perfect.mp3", "draw.mp3",
  "end-it.mp3", "three-in-a-row.mp3", "unstoppable.mp3", "legendary.mp3",
];

(function (root) {
  const fileKey = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); // "Brakka Wins!" becomes "brakka-wins"
  const named = key => VOICE_FILES.find(f => f.replace(/\.\w+$/, "") === key);
  // The recording for a line, or one for each of its parts: "K.O.! Perfect!" can be k-o-perfect.mp3, or k-o.mp3 and perfect.mp3
  function filesFor(text) {
    const whole = named(fileKey(text)); if (whole) return [whole];
    const parts = text.split(/(?<=!)\s+/).map(t => named(fileKey(t))); return parts.length > 1 && parts.every(Boolean) ? parts : null;
  }
  const DEEP = [/\bguy\b/i, /christopher/i, /\bdavid\b/i, /\beric\b/i, /roger/i, /steffan/i, /\bmark\b/i, /\bgeorge\b/i, /ryan/i, /\bdaniel\b/i, /\balex\b/i, /\bfred\b/i, /\bravi\b/i, /prabhat/i, /\bmale\b/i];
  const HIGH = /female|zira|hazel|susan|heera|neerja|jenny|aria|michelle|sonia|libby|samantha|victoria|karen|moira|tessa|fiona|catherine|linda|heather|google us english/i;

  // The deepest English voice this computer has. Voices built into the computer come first: they start at once.
  function pickVoice(voices) {
    const score = v => {
      if (!/^en/i.test(v.lang)) return -100;
      const i = DEEP.findIndex(d => d.test(v.name));
      return (HIGH.test(v.name) ? -50 : 0) + (i >= 0 ? 40 - i : 0) + (v.localService ? 20 : 0) + (/^en.(US|GB)/i.test(v.lang) ? 3 : 0);
    };
    return [...voices].sort((a, b) => score(b) - score(a))[0] || null;
  }

  class Announcer {
    constructor(audio) {
      this.audio = audio; this.synth = root.speechSynthesis || null; this.voice = null; this.clips = {}; this.playing = []; this.turn = 0; this.said = [];
      const find = () => { try { this.voice = pickVoice(this.synth.getVoices()); } catch { this.voice = null; } };
      if (this.synth) { find(); if (this.synth.addEventListener) this.synth.addEventListener("voiceschanged", find); } // browsers load their voices a little late
    }

    // dramatic: deeper and slower. sting: a dark drum underneath, for names and wins.
    speak(text, { dramatic = true, sting = false } = {}) {
      this.stop();
      if (this.audio.muted) return;
      const turn = ++this.turn, files = filesFor(text);
      this.said.push(text); if (this.said.length > 40) this.said.shift();
      if (sting) this.audio.play("sting", { vary: 0 });
      if (files) this.playFiles(files, turn).catch(() => { if (turn === this.turn) this.speakAloud(text, dramatic); });
      else this.speakAloud(text, dramatic);
    }

    // Loads a recording once and keeps it
    clip(file) {
      const { ctx } = this.audio; if (!ctx) return Promise.reject(new Error("no sound yet"));
      return (this.clips[file] ??= fetch(`voice/${file}`).then(r => { if (!r.ok) throw new Error(file); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)).catch(e => { delete this.clips[file]; throw e; }));
    }
    prepare() { for (const f of VOICE_FILES) this.clip(f).catch(() => {}); } // ahead of time, so names are called at once

    // Recordings go through the same mixer as every other sound, so Sound: Off and the limiter apply to them too.
    async playFiles(files, turn) {
      const { audio } = this, buffers = await Promise.all(files.map(f => this.clip(f)));
      if (turn !== this.turn || audio.muted) return; // something else was said, or sound was switched off, while they loaded
      let at = audio.ctx.currentTime;
      this.playing = buffers.map(b => { const s = audio.ctx.createBufferSource(); s.buffer = b; s.connect(audio.cues); s.start(at); at += b.duration * 0.8; return s; }); // the next line starts in the echo of the last
      this.quieten(at - audio.ctx.currentTime);
    }

    // The browser's own speech. It cannot be sent through our mixer, so the fight steps back a little instead.
    speakAloud(text, dramatic) {
      const { synth } = this; if (!synth || !root.SpeechSynthesisUtterance) return;
      const line = new SpeechSynthesisUtterance(text.replace("Dr.", "Doctor").replace(/K\.O\./g, "K O").replace(/Round (\d)/, (_, n) => `Round ${["", "One", "Two", "Three", "Four", "Five"][n] || n}`));
      if (this.voice) { line.voice = this.voice; line.lang = this.voice.lang; } else line.lang = "en-US";
      line.pitch = dramatic ? 0.3 : 0.45; line.rate = dramatic ? 0.8 : 0.88; line.volume = 1;
      const turn = this.turn;
      line.onstart = () => { if (turn === this.turn) this.quieten(1.4); };
      this.line = line; // kept, or some browsers throw it away half way through
      // Chrome can lose a line that is spoken in the same instant as the last one was cancelled
      clearTimeout(this.wait); this.wait = setTimeout(() => { if (turn !== this.turn || this.audio.muted) return; try { synth.resume(); synth.speak(line); } catch { /* this browser cannot speak */ } }, 40);
    }

    quieten(seconds) { this.audio.stepBack(seconds); }

    // Cuts off whatever is being said, so lines never pile up
    stop() {
      this.turn++; clearTimeout(this.wait);
      if (this.synth) try { this.synth.cancel(); } catch { /* nothing to stop */ }
      for (const s of this.playing) try { s.stop(); } catch { /* it had ended */ }
      this.playing = [];
    }
  }
  Announcer.fileKey = fileKey; Announcer.pickVoice = pickVoice;
  root.Announcer = Announcer;
})(globalThis);
