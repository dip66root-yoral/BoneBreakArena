/*
 * touch.js: playing with your thumbs. A stick under the left one, buttons under the right one.
 *
 * It turns fingers into the same button presses as the keyboard (see IN in sim.js), so the fight cannot tell the
 * difference. The stick appears wherever the left thumb lands. On a phone held upright the whole game is turned a
 * quarter, so it works even when the screen is locked upright.
 */
const thumbs = {
  on: false, turned: false, bits: 0, quick: 0, script: [], stick: null, dodge: false,

  start(force) {
    this.on = force || (matchMedia("(pointer: coarse)").matches && navigator.maxTouchPoints > 0);
    document.body.classList.toggle("touch", this.on); for (const el of document.querySelectorAll("[data-tap]")) el.textContent = this.on ? el.dataset.tap : el.dataset.key; // only the one prompt that fits if (!this.on || this.ready) return; this.ready = true;
    const pad = document.getElementById("touch"), zone = document.getElementById("stickZone"), ring = document.getElementById("stick"), knob = ring.firstElementChild, R = 52;
    // Where a finger is, counted the way the game is turned
    const at = e => (this.turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);
    const move = e => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
      const [x, y] = at(e); let dx = x - this.stick.x, dy = y - this.stick.y; const far = Math.hypot(dx, dy);
      if (far > R) { dx *= R / far; dy *= R / far; if (far > R * 1.5) { this.stick.x = x - dx * 1.5; this.stick.y = y - dy * 1.5; ring.style.left = `${this.stick.x}px`; ring.style.top = `${this.stick.y}px`; } } // the stick follows a thumb that wanders off
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const { LEFT, RIGHT, UP, DOWN } = Sim.IN; this.stick.bits = (dx < -R * 0.36 ? LEFT : dx > R * 0.36 ? RIGHT : 0) | (dy < -R * 0.55 ? UP : dy > R * 0.5 ? DOWN : 0);
    };
    const letGo = e => { if (!this.stick || e.pointerId !== this.stick.id) return; this.stick = null; knob.style.transform = ""; ring.classList.remove("held"); ring.style.left = ring.style.top = ""; };
    zone.addEventListener("pointerdown", e => {
      e.preventDefault(); if (this.stick) return; const [x, y] = at(e); try { zone.setPointerCapture(e.pointerId); } catch { /* still works inside the zone */ }
      this.stick = { id: e.pointerId, x, y, bits: 0 }; ring.classList.add("held"); ring.style.left = `${x}px`; ring.style.top = `${y}px`; move(e);
    });
    zone.addEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) zone.addEventListener(n, letGo);
    for (const b of pad.querySelectorAll("[data-press]")) {
      const bit = Sim.IN[b.dataset.press], up = () => { this.bits &= ~bit; b.classList.remove("held"); };
      b.addEventListener("pointerdown", e => {
        e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* as above */ }
        b.classList.add("held"); if (navigator.vibrate) navigator.vibrate(8);
        if (bit) { this.bits |= bit; this.quick |= bit; } else this.dodge = true;
      });
      for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, bit ? up : () => b.classList.remove("held"));
    }
    addEventListener("contextmenu", e => { if (this.on) e.preventDefault(); }); // a long press is not a right click
  },

  // What is pressed this tick. face: which way the player's fighter looks, 1 or -1.
  read(face) {
    if (!this.on) return 0;
    const { LEFT, RIGHT } = Sim.IN, held = this.bits | this.quick, lean = this.stick ? this.stick.bits : 0; this.quick = 0;
    if (this.dodge) { // the same double tap a keyboard player makes: away from the opponent, or towards them if the stick points there
      this.dodge = false; const toward = face > 0 ? RIGHT : LEFT, way = lean & toward ? toward : toward ^ (LEFT | RIGHT); this.script = [0, way, 0, way, 0];
    }
    if (this.script.length) return this.script.shift() | (held & ~(LEFT | RIGHT));
    return held | lean;
  },
  release() { this.bits = this.quick = 0; this.script = []; this.dodge = false; },

  // Special fills up with the meter, and fire with the heat of the hands. colors: the fighter's own, for those two buttons
  show(fighting, meter, heat, colors) {
    const key = `${fighting}|${meter.toFixed(2)}|${heat.toFixed(2)}|${colors}`; if (key === this.shown) return; this.shown = key;
    document.body.classList.toggle("fighting", fighting); if (!fighting) this.release();
    [["SPECIAL", meter], ["FIRE", heat]].forEach(([name, v], i) => { const b = document.querySelector(`[data-press="${name}"]`); if (colors) b.style.setProperty("--color", colors[i]); b.style.setProperty("--full", v); b.classList.toggle("ready", v >= 1); });
  },
};
