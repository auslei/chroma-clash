# CHROMA CLASH

**A flashy pixel-art, two-board rune-matching roguelike for the browser.**

**Play online:** <https://auslei.github.io/chroma-clash/>

You solve a 6 × 7 rune puzzle to attack, ward, heal, and charge. Your monster opponent does exactly the same: after your runes settle, it takes its own swap on its own 6 × 7 board and triggers the same four effects. Out-puzzle it, earn XP, train at camp, and survive the ever-stronger rifts.

![Chroma Clash title screen](assets/screenshots/title.png)

## Play now

No install, build step, or network connection is needed.

- **Double-click `index.html`** to play directly in your browser.
- Or run the tiny local server:

```bash
npm start
# → http://127.0.0.1:4173
```

Current Chrome, Edge, Firefox, and Safari are supported. The layout covers desktop, tablet, and phone.

## Controls

| Input | Action |
| --- | --- |
| Click / tap two neighbouring runes | Swap them |
| Swipe / drag a rune toward a neighbour | Swap them |
| Arrow keys + Enter / Space | Move focus and select/swap along your board |
| Escape | Close the field guide (when not in onboarding) |

An invalid swap is free: it bounces back, costs no turn, and the monster does **not** get a puzzle turn. After a valid swap, your board resolves completely, then the monster takes one swap on its own board. If you idle for a few seconds, your board offers a tactical hint using the same priority logic as the monster's brain.

## How a duel works

1. **Your puzzle turn.** Swap two neighbouring runes on your board. Every rune in a match resolves in order: Yellow → Red → Green → Blue. Falling runes can make new matches and trigger another chain wave.
2. **The monster's puzzle turn.** If it survived, the AI reads its own 6 × 7 board and picks one legal swap. It animates the swap, then resolves its matches with the exact same engine rules and numbers you use.
3. **Next round.** When the monster's board settles, it is your turn again. There is no separate automatic enemy strike: every attack, heal, ward, and charge comes from a side's own puzzle.

The monster's brain is deliberately readable rather than omniscient: it takes a lethal red line when it sees one, heals when badly hurt, attacks when it has a red line, and otherwise charges, wards, or takes its best remaining move. It uses all four colours.

### Rune effects — identical for both duelists

| Runes matched | Red — Ember Fang (attack) | Blue — Tide Ward (block) | Green — Verdant Sigil (heal) | Yellow — Sun Charge (next red) |
| --- | --- | --- | --- | --- |
| 3 | 15 base damage | Ward 30% | Heal 15 | Next red +50% |
| 4 | ×1.5 base damage (23 at 15 ATK) | Ward 50% | Heal 23 | Next red +100% |
| 5 | ×2 base damage + **SUPER** | Ward 80% | **Full HP** | Next red +200% |
| 6 | ×2.5 base damage + **SUPER** | Ward 100% | Full HP | Next red +250% |
| 7 | ×3 base damage + **SUPER** | Ward 100% | Full HP | Next red +500% |

- **Red** uses the attacker's own base ATK: yours from training, or the monster's current red base. A 5+ red first lands its boosted hit (reduced by the defender's ward). It then tries to take **50% of the defender's remaining HP** (rounded up), also reduced by that ward. If the normal hit already killed, there is nothing left to remove. A full ward blocks both parts and is spent.
- **Blue** keeps only the strongest ward for its duelist. A ward is not wasted on a turn: it waits for the next incoming red match, blocks that percentage of both its normal and SUPER portions, and is then consumed — even across several turns.
- **Green** of 5+ restores that duelist to full HP no matter how much is missing. It cannot overheal.
- **Yellow** applies *after* the red size bonus. Example: a 4-red at 15 base ATK is 23; a +100% Sun Charge then makes it 46. Only the strongest charge is kept, it waits for that duelist's next red match, and that match consumes it — even if it lands later in the same cascade.
- **Cascade order:** Yellow → Red → Green → Blue. A Yellow + Red made by one swap combos together. Both sides keep their own separate charge and ward values, shown live in the stat strips.
- **Shapes:** runs of 3+ horizontal or vertical. Intersecting runs (L, T, cross) merge and count every unique rune once. Sizes beyond 7 use the 7-rune tier.

![A charged five-red SUPER hitting the Rift Knight](assets/screenshots/combat.png)

*A charged 5-red SUPER at Rift 4: 225 normal damage (75 ATK × 2, plus the +75 Sun Charge), then 57 more torn from what remained.*

![The monster solving its own puzzle](assets/screenshots/monster-turn.png)

*The monster's board lights up on its turn; it swaps, its runes settle, and its effects hit the same stats the player's do.*

## Enemies and endless growth

Both sides start Rift 1 at **100 HP**. Your rune-forged red base is 15; the monster's starting red base is 10 (its scaling attack stat). Every effect, threshold, and chain bonus uses the same table for both. The four enemy types rotate forever:

| Rift | Enemy | Notes |
| --- | --- | --- |
| 1 | Gloom Slime | Oozes out of the first gate |
| 2 | Cinder Bat | Hears every rune you touch |
| 3 | Hexcap | Spores and bad intentions |
| 4 | Rift Knight | **BOSS** — guardian of the broken gate |

Later cycles add *Elder*, *Abyssal*, and other prefixes. Every fourth rift is a Rift Knight. Each new enemy grows **+50% in both HP and red ATK** over the previous one, rounded; for example Rift 2 opens with 150 HP and a 15 red base, Rift 3 with 225 HP and a 23 red base. Your camp upgrades are intentionally larger, letting a prepared Wayfarer pull ahead. Camp always previews the next enemy.

## Camp, XP, and upgrades

Clearing a rift awards **100 XP × 1.4^(rift − 1)**. Unspent XP is kept when you advance.

At camp you spend XP on either stat:

- **Attack +30** — adds 30 to your base ATK. Costs start at 20 XP and rise by roughly 15% per rank in that stat.
- **Vitality +50** — adds 50 to max HP, and immediately adds 50 to current HP too. Costs use the same curve.

Buy several ranks if you can afford them. Camp restores you to full HP before the next rift. Your run auto-saves after every settled round, at camp, and on defeat. Refreshing or closing the tab does not lose stable progress.

If you fall, **Retry Rift** restores the stats, full HP, and enemy you had when the rift began — with fresh boards for both duelists. **New Run** wipes the run and starts at Rift 1; your best-rift record stays.

## Screens

| Your turn | Training camp |
| --- | --- |
| ![Player turn screenshot](assets/screenshots/gameplay.png) | ![Training camp screenshot](assets/screenshots/training.png) |

The live **Rune Codex** on the right explains every colour and match length, while the **Field Guide** (`RULES`) covers the shared rules, wards, SUPER, the monster's puzzle turn, and growth.

## Features

- **True symmetric puzzle combat:** both duelists get their own 6 × 7 rune board, their own red base, HP, charge, and ward; all four effects use the same rules and chain table for both, and each side's red uses its own base stat.
- **Monster puzzle AI** that reads its board, shows its chosen line before animating (`4-RED`, `5-GREEN`, `3-RED + 3-GREEN`…), and uses the same engine resolution path — including cascades and dead-board recasts.
- Flashy feedback: tile selection, firing, clearing, drops and swaps; beams; shockwaves; pixel particle bursts; floaters; screen flashes; shakes; enemy hit/lunge/defeat poses; rotating portals; a motion-rich title lockup.
- Synthesised 8-bit sound effects and a looping chiptune built in Web Audio (no audio downloads). Sound can be muted; the preference is saved.
- Title screen, guided onboarding, Field Guide, combat log, turn ribbon, live monster readout, Codex, boss chip, camp, Retry Rift, New Run confirm, best-rift record.
- Autosave/localStorage with corrupted-save fallback and **automatic migration of earlier single-board saves** (schema v1 → v2): old runs receive a settled monster board and continue from the same stage.
- Responsive two-board layout. On phones the central stage swaps to the active duelist's board during the monster's turn, so its puzzle stays large and watchable; desktop keeps both boards on screen at once.
- Mouse, touch, and keyboard controls; ARIA labels/live regions; focus-trapped dialogs; reduced-motion support.

## Project layout

```text
chroma-clash/
├── index.html                 # Semantic shell and all dialogs
├── css/styles.css             # Pixel-art design system, two-board layout, motion, responsive rules
├── js/
│   ├── engine.js              # Pure, DOM-free symmetric rules engine + monster/player AI (browser + Node)
│   ├── sprites.js             # Hand-built pixel matrices → crisp SVG art
│   ├── audio.js               # Web Audio chiptune + SFX synth
│   └── game.js                # DOM rendering, input, animation sequencing, saves, flows
├── assets/
│   ├── favicon.svg
│   ├── fonts/                 # Locally bundled woff2 + OFL licenses
│   └── screenshots/
├── tests/engine.test.cjs      # 44 rule, symmetric-combat, AI, progression and migration tests
├── server.mjs                 # Zero-dependency static server for `npm start`
├── package.json
└── README.md
```

## Tests

```bash
npm test
```

The Node suite covers board generation and long-move openings, cluster merging (including loose same-colour neighbours), drop/refill, every colour table with exact rounding, YELLOW → RED ordering, wards that persist until the next red match, charge/ward consumption, SUPER math from both sides, monster-puzzle AI priorities, player hint chooser, upgrade costs, 50% enemy growth, retry checkpoints, state validation, and v1 → v2 save migration.

The browser build was play-tested end to end in Chromium at 1440×900, 1366×768, 1280×720, 1024×768, 768×1024, 390×844, 360×740, and 320×568: mouse, touch, keyboard, `file://` loading, complete player→monster rounds, mobile active-board switching, all four enemy types, victory → camp → upgrades → next rift, retry, New Run confirm, live defeat by the monster's red line, legacy-save migration, and reload persistence.

## Design notes

- The board is **6 columns × 7 rows** (42 runes), for you and for the monster.
- The five yellow percentages and the colour thresholds map to chain lengths **3, 4, 5, 6, 7**. Blue reaches 100% at 6+; green restores full HP at 5+.
- A ward reduces **both** parts of an incoming red match (normal and 5+ SUPER); it then expires. The strongest Blue line in a cascade sets the ward; charges and wards never stack.
- Each side's red attack uses its own base: the player's trained ATK or the monster's `attack` stat. Monster red base also grows +50% per rift alongside HP.
- If a normal hit or super is fully warded, the game says so explicitly and consumes the ward; a 5+ SUPER still computes its blocked portion so the log is transparent.
- **Balance was retuned for symmetric combat:** the monster's starting red base is 10 versus your 15 (both still have 100 HP), camp upgrades are +30 ATK / +50 HP, camp costs rise gently (about 15% per rank), and the monster uses a readable priority-based "brain" rather than a flawless search. In an 80-seed simulation where the player followed the in-game tactical hint policy, the median run cleared 7 rifts and about 3 in 4 runs won Rift 1 (retry is always available if a cascade goes badly).
- Rune colours are reinforced by four silhouettes and ARIA labels for colour-blind accessibility.
- Save schema is **v2**. Older v1 saves (no `enemyBoard`/`enemyPending`/`enemyWard`) are upgraded in place on load; the same save key is kept so existing runs can continue.

## Credits & licenses

- Game design, code, pixel art, sound synthesis, and layout: built for this project.
- **Press Start 2P** — Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), SIL Open Font License 1.1 (`assets/fonts/PressStart2P-OFL.txt`).
- **Pixelify Sans** — Copyright 2021 The Pixelify Sans Project Authors, SIL Open Font License 1.1 (`assets/fonts/PixelifySans-OFL.txt`).
- No external JavaScript libraries, images, audio files, trackers, or network requests at runtime.
