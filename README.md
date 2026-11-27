# Friend Group Arena

A fast-paced anime arena fighter built from scratch for you and your friends. Browser based, room-code multiplayer, five custom characters, PC + phone support.

## Run it

**Windows:** double-click `start.bat`  
**Mac / Linux:** `bash start.sh`  
**Or manually:** `npm install` then `npm start`

Open **http://localhost:3000**. To play with people on the same WiFi, share the `Network:` URL printed in the terminal.

## Deploy online with Render (free)

The server already binds `0.0.0.0`, reads `PORT` from the environment, and serves HTTP + WebSockets from the same process, so no code changes are needed for hosting.

1. Create a GitHub account if you don't have one, then make a **new public repository** (e.g. `friend-group-arena`). Do **not** initialize it with a README.
2. In this folder, run these commands (PowerShell or Git Bash):
   ```bash
   git init
   git add .
   git commit -m "Friend Group Arena"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/friend-group-arena.git
   git push -u origin main
   ```
   (`node_modules` is excluded by `.gitignore`.)
3. Sign up at **https://render.com** and click **New + → Web Service**.
4. Connect the GitHub repository you just pushed.
5. Fill in:
   - **Name:** `friend-group-arena` (this becomes your URL)
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
   - Leave **Root Directory** blank.
6. Click **Create Web Service**. Wait for the first deploy to finish (about 1–2 minutes).
7. Open the URL Render gives you, e.g. `https://friend-group-arena.onrender.com`. Check `https://YOUR-URL/health` — it should return `{"ok":true,...}`.
8. Send that URL to your friends. On **PC** they open it in a browser; on **phone** they open it in mobile Safari/Chrome. The mobile touch controls appear automatically. One person creates a room and shares the 5-letter code.

**Free-tier note:** Render puts free services to sleep after ~15 minutes of inactivity, so the first join after a quiet period can take ~30–60 seconds to wake up. If that annoys you, upgrade the instance or add a simple uptime ping.

## How to play

1. Enter a name.
2. **Create Room** or enter a friend's 5-letter **room code** and Join.
3. Pick one of the five fighters. Host picks `1v1 Duel` or `Free For All` (up to 5).
4. Everyone presses **READY UP**, host presses **START MATCH**.
5. After the match: **Rematch** (same fighters) or **Change Fighter** (back to character select).

### Controls

| Action | PC | Phone |
|---|---|---|
| Move | A/D or arrows | Left stick |
| Jump / double-jump | W / Space | JUMP |
| Sprint | Shift | RUN |
| Block | K | BLOCK |
| M1 combo (5 hits) | J or left-click | M1 |
| Dash (4 directions + up/down) | L or Q, with direction | DASH + stick direction |
| Skills 1–4 | 1 / 2 / 3 / 4 | 1 / 2 / 3 / 4 |
| Awakening | G | G |

**Tip:** hold Jump on the 5th M1 hit to launch the opponent upward instead of knocking them back, enabling aerial combos.

## Mechanics included

- Smooth walk, sprint, double-jump, 4-direction dash with i-frames + cooldown indicator.
- Block with guard meter drain/regen, chip damage, guard-breaks and stun.
- 5-hit M1 chain with light stagger, knockback finisher and uptilt launcher.
- Every character: 1 passive + 4 active skills on cooldowns.
- Awakening meter from dealing/taking damage; at 100% press **G** for a 28-second transformation: 35% HP heal, speed/damage boost, dramatic aura + catchphrase banner, and 4 replacement overpowered moves.
- Hit-stop, screen shake, knockback, wall/ground slams, floating damage numbers.
- Arena HUD: HP, guard, awakening (glows + `[G] AWAKEN` prompt), skill cooldowns, dash cooldown, combo counter.
- Character select with procedural portraits, archetype tags, passive/skill details and awakening previews.
- 1v1 and FFA, K.O. / ring-out / time-out resolution, rematch and fighter-swap flow.
- Server-authoritative 60 Hz simulation with 20 Hz snapshots, room codes, reconnection-friendly lobby.

## Roster

| Fighter | Archetype | Passive | Awakening |
|---|---|---|---|
| **Muteb** – fluffy brown hair, black compression shirt, loose light pants | Rushdown / Aerial, 95 HP | Jetstream – gas boost on double-jump | GEAR 5: RUBBER GAS GOD |
| **Yoseph** – heavy build, afro, brown hoodie | Zoner / Trapper, 100 HP | Secret Recipe – every 4th shot burns | THE WORLD: FINGER LICKIN' TIME (time stop) |
| **Malek** – big build, black graphic tee + baggy pants | Tank / Grappler, 130 HP | Calorie Absorption – up to +25% damage | MAX CALORIE BURN: BURGER SMASH |
| **Faisal** – glasses, styled hair, tracksuit | Mid-range / Precision, 100 HP | Snowstorm Aura – 5 hits trigger blizzard | STAR FINGER: OVERDRIVE |
| **Samer** – checkered jacket, torso-sized buck teeth | Heavy Melee / Aerial, 105 HP | Overbite Reach – longest M1 reach | ENAMEL ASCENSION: SPIRIT BOMB |

All 40 moves (5 characters × 4 base + 4 awakening) are implemented, with distinct projectile, hazard, counter, grab, shockwave, stance, vault and meteor behaviour.

## Files

```
server.js              HTTP + WebSocket room server, authoritative game loop
shared/data.js         Character roster, stats, moves, constants (server + browser)
shared/engine.js       Combat simulation
public/                Browser client (menu, lobby, HUD, renderer, input, audio)
tests/engine.js        Headless test: every skill and awakening for all 5 characters
tests/smoke.js         Two-client multiplayer smoke test (requires running server)
```

Run tests with `node tests/engine.js` and, while the server is running, `node tests/smoke.js`.

## Notes

- Portraits and fighters are drawn procedurally with canvas vectors, so no image assets are required. If you want exact hand-drawn art later, drop sprites into `public/` and the renderer can be swapped to use them.
- Sound effects are synthesized in the browser with WebAudio — no audio files.
- This is a friends-only server: room codes are the only access control. Don't expose it publicly without adding a password if you care about who joins.
