# Bonebreak Arena

An original dark martial arts 1v1 fighting game for the browser: fourteen 3D fighters, three arenas, online play, and touch controls for phones. Made by Dip.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer.

**Windows:** double-click `start.bat`. The first time it downloads what the game needs, then it opens the game in your browser. Keep the black window open while you play.

**Any system:** open a terminal in the folder that contains `package.json`, then:

```
npm install
npm start
```

Then open http://localhost:3000 in your browser. Press Ctrl+C in the terminal to stop.

To use another port: `PORT=4000 npm start` (Mac/Linux) or `$env:PORT=4000; npm start` (Windows PowerShell).

## Play with someone else

- **Try it alone:** open http://localhost:3000 in two browser windows side by side (a hidden tab pauses). Create a room in one and join with the code in the other.
- **Same Wi-Fi:** find your computer's local address (`ipconfig` on Windows, `ipconfig getifaddr en0` on Mac, `hostname -I` on Linux). Your friend opens `http://THAT-ADDRESS:3000`. Allow Node through the firewall if asked.
- **On a phone:** open the same address in the phone's browser. It can play against a computer online.
- **Arenas:** the Blood Moon Temple, the Frozen Bridge and Thunder Peak. After both fighters are taken you choose where to fight. Online the player who made the room chooses, and a rematch stays in the same arena. The health bars and menus take on the colors of the arena. The arena changes nothing in the rules.
- **Finishing moves:** when the blow that wins the match lands, the loser is left standing, dazed, and the announcer calls “End it!”. The winner has four seconds to press Special (H, or the Special button on a phone) for a scene of their own. Each of the fourteen fighters has a different one. Time slows down before the blow, the picture freezes in black and white as it lands, and a shockwave runs through the hall. Not pressing it is fine too: the loser falls over by themselves.
- **Again:** after a match, Rematch starts the same fight at once, and Change fighter goes back to the fighters. Online both players have to agree. The score between you stays on screen for as long as you keep playing, and wins in a row are counted from one opponent to the next. Leaving in the middle of a fight loses it.
- **Over the internet:** put the folder on a host that keeps a Node server running, with `npm install` as the build command and `npm start` as the start command. The game uses the port the host provides.

To feel what a slow connection is like, add `?lag=100` to the address. It delays every message by 100 ms each way.

## The fighters

| Fighter | Weapon | Special |
|---|---|---|
| Jinzo, Cyber-Ronin | Katana | Katana Slash Dash: cuts straight through the opponent |
| Morwen, Shadow Alchemist | Reaper's scythe | Umbral Orb: dark projectile that crosses the arena |
| Magnarr, Lava Golem | Magma hammer | Magma Slam: shockwave both ways, jump it |
| Nyx, Void Acrobat | Twin moon blades | Blink Strike: vanishes, then strikes from behind |
| Skade, Frost Huntress | Ice blade | Winter's Breath: slow frost that freezes them solid |
| Motley, Gallows Jester | Jester's mace | Last Laugh: lobs a powder bomb |
| Adisa, Storm Drummer | Storm beaters | Thunder Call: lightning falls where they stand |
| Brakka, Iron Ox | Double axe | Stampede: armored charge |
| Dr. Corvin, Plague Doctor | Needle cane | Black Miasma: poison cloud that blocks the way |
| Suri, Flame Dancer | Burning staff | Rising Pyre: spinning column of fire |
| Thor, God of Thunder | Storm axe | Wrath of the Sky: lightning marches across the arena |
| Captain Winter, Keeper of the Gate | Shield and thunder hammer | Homeward Shield: flies out, breaks any fire on the way, and comes back |
| Void, The Empty Crown | Shattered sword | Event Horizon: a hole in the air that drags the opponent in and then collapses. Blocking holds you back from it |
| Star X, Mage from Beyond | Star staff | Starlift: a seal follows the opponent over the floor, locks, and a beam of light throws them into the air |

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | A D | Left Right |
| Jump | W | Up |
| Crouch and block | S | Down |
| Light attack | F | K or numpad 1 |
| Heavy attack | G | L or numpad 2 |
| Throw fire | R | I or numpad 0 |
| Special (half the meter) | H | ; or numpad 3 |

Alone or online, either set works. Gamepads work too (the triggers throw fire). Esc, Start on a gamepad or the button under the clock pauses and M turns the sound off and on. Sound is on at the start of every visit, a notice stays on screen while it is off, and the bars beside the sound setting move whenever the game is sending sound to the speakers. While working on the game, add `?debug` to the address and B shows the hit areas.

Online, a pause stops the fight for both players. Each has two pauses in a match, and a pause ends by itself after 30 seconds.

- Throw fire: hits from right across the arena, costs no meter, but the hands need about two seconds to heat up again (the flame beside your portrait fills up)
- Full combo: light, light, light, heavy, heavy. Fire or a special also works after the first heavy
- Long attack: forward + heavy
- Stepping strike: forward + light
- Dodge: tap back twice. Hits miss you for the first moment of it
- Rush: tap forward twice, then attack out of it
- Skip a fighter's entrance: any attack button, Enter or a click
- Low sweep: down + light
- Launcher: down + heavy, then jump and hit them in the air
- Blocking too much breaks your guard

### On a phone or tablet

A stick appears under your left thumb: slide to move, up to jump, down to crouch and block. Light, Heavy, Fire, Special, Jump, Block and Dodge are buttons under your right thumb. Combos and "forward + heavy" work the same way. Hold the phone sideways; if its screen is locked upright, the game turns itself.

## Where things are

| File | What it does |
|---|---|
| `server.js` | Serves the game, pairs players, and referees online fights |
| `public/sim.js` | The rules: fighters, moves, damage, rounds, computer opponent. Shared by the browser and the server |
| `public/moves.js` | How every attack looks: wind-up, hit and follow-through, and which fighter uses which |
| `public/acting.js` | Everything that is not an attack: dodges, hit reactions, falls, getting up, idle habits and win poses |
| `public/fire.js`, `public/fire/` | Every flame in the fights and menus, and the pictures it is made of (burned ahead of time by `tools/fire.mjs`) |
| `public/touch.js` | The stick and buttons on phones and tablets |
| `public/entrances.js` | The six-second entrance of each fighter |
| `public/finishers.js` | The finishing move of each fighter | At its end, `CUTS` says how each move cuts the loser into pieces (drawn by `cutUp` in fighters.js).
| `public/places.js` | The three arenas: their layers, fires, snow, rain and lightning |
| `public/fighters.js` | Loads the fighter models, colors them and moves them |
| `public/stage.js` | The 3D world, the camera and the automatic graphics quality |
| `public/models/`, `public/arena/` | Finished fighter models and arena pictures, made by `tools/` |
| `tools/` | Sculpts the fighters and draws the arenas. Only needed to change how they look (see `tools/bake.mjs`) |
| `public/audio-manager.js` | Plays and mixes the sounds: layered hits, combo pitch, K.O. slow motion, compressor and limiter |
| `public/announcer.js` | The announcer. Plays the recordings in `public/voice/` (K.O., Perfect, Draw and the lines for Thor, Captain Winter, Void and Star X are a computer voice made with Kokoro), and uses the browser's own speech for any line without one (see `HOW-TO.txt` there) |
| `public/sounds.js` | Makes every sound effect from numbers, no recordings |
| `public/music/` | The background music, composed by `tools/music.mjs`. How loud it is: `MUSIC` in `public/audio-manager.js` |
| `public/game.js` | Keyboard, effects, health bars, menus and online smoothing |
| `public/portraits/` | The small pictures in the menus |
| `public/index.html`, `public/style.css` | The menus and how they look |

## If it runs slowly

The picture fills the window whatever its shape: a wide or tall window shows more of the arena, and nobody is stretched. The rules of the fight are the same for everyone. **Full screen** in the top corner (in the pause menu, the bottom corner) hides the browser as well.

The game lowers its 3D detail by itself until it is smooth. You can also pick **Graphics: Low** in the main menu or the pause menu. On the opening screen and in the menu, two fighters controlled by the computer fight behind the buttons. Press **P** to see the speed and which graphics chip the browser is using. If that says "SwiftShader" or "Basic Render", the browser is not using your graphics chip: in Chrome, turn on Settings > System > "Use graphics acceleration when available" and restart it.

To tune the fighters, edit `CHARS` and `BASE` at the top of `public/sim.js`, then restart the server.
