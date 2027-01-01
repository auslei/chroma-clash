# CHROMA CLASH

**A flashy pixel-art, shared-board rune-matching roguelike for the browser.**

**Play online:** <https://auslei.github.io/chroma-clash/>

You and the monster take turns on **one shared 9 × 9 rune board**. Match elements, claim land, and read the monster's plan before it happens. Every rule works the same way for both of you.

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

**Sound:** the title screen and in-game topbar both have a sound toggle (`SOUND ON` / `MUTED`), and the choice is remembered. Browsers require a tap before audio may play; the game unlocks on the first touch (and retries after app switches). On Safari 17+ it asks for the `playback` audio session so the synth can play even when the iPhone ring switch is set to silent.

## Controls

| Input | Action |
| --- | --- |
| Click / tap two neighbouring runes | Swap them |
| Swipe / drag a rune toward a neighbour | Swap them |
| Rest the mouse on a rune | See what it does, and what a special rune would clear |
| Arrow keys + Enter / Space | Move focus and select/swap along your board |
| Escape | Close the field guide (when not in onboarding) |

A swap that does nothing is free, but the clock keeps running. Near the end of your time the board points out one possible swap. The turn timer can be switched off in the field guide (`RULES`); hints then suggest a good swap after a pause.

## Learning to play

A first visit offers a six-step practice fight with no clock. Play it again any time with `TUTORIAL` on the title screen.

## How a duel works

![A duel in Frostdeep, with land, locks and the monster's plan](assets/screenshots/gameplay.png)

1. **Your turn.** Swap two neighbouring runes to line up three or more in a row, column or diagonal, or to make a 2×2 square of one colour. Falling runes can set off chains.
2. **The monster's turn.** It swaps on the same board with the same rules.
3. Drop it to 0 HP to clear the rift.

You have **20 seconds** to swap, and camp can add more. The clock pauses while a menu is open. Out of time or out of moves passes the turn. If both duelists pass in a row, each takes a random attack and the board is recast.

### Runes

| Rune | Effect | Match of 3 / 4 / 5 |
| --- | --- | --- |
| Fire | Attack. May **burn**: 40% of the hit at the start of each of the target's next three turns | 90% / 135% / 198% of attack |
| Ice | Attack. Frosts the target. May **chill**: half the time for you, missed moves for the monster | 80% / 120% / 176% |
| Lightning | Attack. **Double damage** to a frosted target. May **stun**: no attack runes next turn | 100% / 150% / 220% |
| Bronze | Attack. Destroys a ward and ignores it. May **trip**: the target loses its next turn | 125% / 188% / 275% |
| Ward | Blocks part of the next attack | 40% / 60% / 80% |
| Power | Boosts your next attack | +75% / +125% / +200% |
| Heal | Restores part of your max HP | 15% / 23% / 33% |

Matches of 6 and 7 are stronger still. Only the strongest ward and power are kept.

The chance of an attack's effect grows with the match: 15% for 3, 35% for 4, certain for 5 or more. Trip has half those odds. Chains never cause effects, and nobody is stunned or tripped two turns in a row.

### What makes it tactical

- **Elemental Burst.** Swap so a 2×2 square holds one of each attack rune: 300% of attack.
- **Land.** Runes you match turn their tiles into your land. Each rune matched on your own land adds 15% to an attack.
- **Eruption.** With 10 or more land, spend your turn to blow it all up. It starts at 700% of attack and grows with every tile up to 25. You keep the land you took on your last turn. Wards block it.
- **Special runes.** Matching 4 with a swap leaves a row rune, which clears its row. Matching 5 leaves a bomb, which clears the tiles around it. Match one to set it off: every rune it clears does its own job at double strength (half of that in a chain), and its tile becomes yours. Locked land is spared. Yours is locked to the monster for one turn; after that it can steal it.
- **Locked land.** Tiles you take in a turn, chains included, are locked to your opponent for their next turn: no moving or matching runes there, whatever their colour. Locked runes sit out of a match; the free ones still count. Use it to deny what they need.
- **Foothold.** A match needs at least one tile outside your opponent's land. Chains are exempt.
- **Captures.** Fully enclose up to 8 connected tiles to take them. The board edge counts as a wall. Each tile deals 20% of your attack, straight through wards.
- **The monster's plan.** It announces the colour it wants next, or an eruption, and does it if it still can. Take those runes first, or cut its land below 10, and you deny it.
- **Weak spots.** Each monster takes 50% more damage from one element and half from another.
- **Skills.** Beat a monster to win its skill. Clear runes of its colour to fill it, then use it without losing your turn. The monster fills its own in plain sight: every rune of that colour you clear takes one charge off it, even when it is full.
- **Rift surge.** From turn 7 both duelists hit 25% harder every turn, so fights stay short.
- **Chains** work at half strength and never spend your power. Falling runes need a straight line: diagonals and squares only count when a swap makes them. So luck matters less than planning.

## Realms and monsters

A run passes through four realms. Each has its own scenery, music, two monsters and a boss. Beat a realm's boss and your hero earns a new look.

| Rift | Realm | Monster | Weak to | Tough against | Skill | Filled by |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Gloomwood | Gloom Slime | Fire | Bronze | **Ooze**: claims 6 random tiles as land | Heal |
| 2 | Gloomwood | Hexcap | Bronze | Ice | **Drain**: steals the other side's ward and power | Power |
| 3 | Gloomwood | Thornlord (**boss**) | Fire | Lightning | **Bramble**: locks 6 random tiles to the other side for a turn | Bronze |
| 4 | Frostdeep | Frost Wisp | Bronze | Ice | **Cold Snap**: chills the other side for a turn | Ice |
| 5 | Frostdeep | Crystal Crab | Lightning | Bronze | **Harden**: raises a 40% ward | Ward |
| 6 | Frostdeep | Rime Wyrm (**boss**) | Fire | Ice | **Blizzard**: turns 6 random runes into ice and frosts the other side | Ice |
| 7 | Emberforge | Cinder Bat | Ice | Fire | **Ignite**: turns 4 random runes into fire | Fire |
| 8 | Emberforge | Slag Golem | Ice | Lightning | **Quake**: breaks up to 6 tiles of the other side's land | Bronze |
| 9 | Emberforge | Forge Titan (**boss**) | Lightning | Fire | **Meltdown**: plants a bomb rune the other side cannot use for a turn | Fire |
| 10 | Void Gate | Void Eye | Bronze | Lightning | **Siphon**: hits for 1.5 times attack, through a ward, and heals as much | Heal |
| 11 | Void Gate | Echo Shade | Fire | Bronze | **Shadowstep**: takes up to 4 tiles of the other side's land | Lightning |
| 12 | Void Gate | Rift Knight (**boss**) | Lightning | Fire | **Knight's Charge**: a second swap this turn | Ward |

A skill takes 6 runes to fill and starts empty every fight. A monster's also gains 2 on each of its turns, and it uses a full skill at the start of its next turn. Clear runes of that colour to take charge off it. You carry two skills and can trade one for a newly won one in camp. Beating the same kind again makes its skill fill one rune faster, down to 3.

After rift 12 the realms repeat. Monsters grow 30% in health and attack each rift. A boss adds 25% health and 18% attack on top, and opens with a 30% ward and +50% power. When it first drops to half health it turns: its skill fills at once.

Their play sharpens too. **Scout** (Rift 1) only looks at damage and healing. **Tactician** (Rift 2) weighs everything, including land. **Mastermind** (every boss, and Rift 4 on) also considers your best reply.

## Camp and saves

Clearing a rift awards 100 XP, rising 40% per rift. Spend it on **+10 attack**, **+70 max HP** or **+3 seconds** of turn time. Each starts at 45 XP and rises 30% per rank. You start every rift at full health.

Every win also offers three **perks**; pick one for free. Taking the same perk again makes it stronger. A loss offers a perk too, once per monster, and the rematch keeps it.

| Perk | Each rank |
| --- | --- |
| Long Embers | Burns last 1 turn longer |
| Cruel Runes | Chill and stun 10% likelier, trip 5% (5 ranks) |
| Thin Crust | Erupt with 2 less land (2 ranks) |
| Blast Core | Runes cleared by special runes work 50% better |
| Home Ground | +6% more per rune matched on your land |
| Wellspring | Heal 3% of max HP each turn (5 ranks) |
| First Guard | Start fights with a ward: 30%, 50%, 70% |

Wins also pay **coins**: 30, or 60 from a boss. Spend them in camp or after a loss. The bag holds 3 items, and every run starts with one potion.

| Item | Cost | Effect |
| --- | --- | --- |
| Healing Potion | 25 | Restores 40% of max HP |
| Fire Flask | 30 | Hits for 4 times your attack, straight through a ward |
| Shuffle Scroll | 15 | Deals a fresh board; land stays |

Skills and items sit beside the `ERUPT` button. The first tap says what one does, the second uses it. You can use one skill and one item a turn. A retry gives back the items used in the lost fight.

The run saves after every round. **Retry Rift** restarts a lost fight with your training intact. Runs from before the 9 × 9 board cannot continue, but your best-rift record is kept.

## Phones

<img src="assets/screenshots/mobile.png" alt="Phone layout with the whole duel on one screen" width="320">

The whole duel fits on one screen, and the board never moves between turns. `RULES` opens the full field guide.

## Project layout

```text
chroma-clash/
├── index.html                 # Semantic shell and all dialogs
├── css/styles.css             # Pixel-art design system, shared-board layout, motion, responsive rules
├── js/
│   ├── engine.js              # Pure, DOM-free symmetric rules engine + monster/player AI (browser + Node)
│   ├── sprites.js             # Hand-built pixel matrices → crisp SVG art
│   ├── audio.js               # Web Audio chiptune + SFX synth
│   ├── tutorial.js            # The practice fight's six fixed boards
│   └── game.js                # DOM rendering, input, animation sequencing, saves, flows
├── assets/
│   ├── favicon.svg
│   ├── fonts/                 # Locally bundled woff2 + OFL licenses
│   └── screenshots/
├── tests/                     # Rule and acceptance tests, plus the balance simulator
├── server.mjs                 # Zero-dependency static server for `npm start`
├── package.json
└── README.md
```

## Tests

```bash
npm test                  # rules, saves, AI and acceptance tests
node tests/acceptance.test.cjs 1/4   # one of four parts, to run them side by side
node tests/simulate.cjs   # balance: careful, casual and random play
```

In simulation without retries, careful play clears about 9 rifts per run, a casual player about 6 and random play about 3. A casual player's fights last about 6 to 9 turns.

## Credits & licenses

- Game design, code, pixel art, sound synthesis, and layout: built for this project.
- **Press Start 2P** — Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), SIL Open Font License 1.1 (`assets/fonts/PressStart2P-OFL.txt`).
- **Pixelify Sans** — Copyright 2021 The Pixelify Sans Project Authors, SIL Open Font License 1.1 (`assets/fonts/PixelifySans-OFL.txt`).
- No external JavaScript libraries, images, audio files, trackers, or network requests at runtime.
