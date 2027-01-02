# CHROMA CLASH

**A flashy pixel-art, shared-board rune-matching roguelike for the browser.**

**Play online:** <https://auslei.github.io/chroma-clash/>

You and the monster take turns on **one shared 7 × 7 rune board**. Line up three to attack, heal or defend, and every touching rune of that colour joins in. Each new rift you beat unlocks one more tool, and there is no last rift.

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
| Rest the mouse on a rune | See what it does, and what a special block would clear |
| Arrow keys + Enter / Space | Move focus and select/swap along your board |
| Escape | Close the field guide (when not in onboarding) |

A swap that does nothing is free, and a hint shows a good one after a pause. From rift 4 a turn timer runs too, and the board points out one possible swap near the end. You can switch the timer off in the field guide (`RULES`).

## Learning to play

A first visit offers a three-step practice fight. Play it again any time with `TUTORIAL` on the title screen.

## How a duel works

![A duel in Frostdeep, with land, locks and the monster's plan](assets/screenshots/gameplay.png)

1. **Your turn.** Swap two neighbouring runes to line up three or more of a colour, across or down. Every rune of that colour touching the line, side by side, is cleared too and counts towards the size of the match. Falling runes can set off chains.
2. **The monster's turn.** It swaps on the same board with the same rules.
3. Drop it to 0 HP to clear the rift.

From rift 4 you have **20 seconds** to swap, and camp can add more. The clock pauses while a menu is open. Out of time passes the turn. If no swap is left on your turn, new runes fall in. If both duelists pass in a row, each takes a random attack and the board is recast.

### One new thing at a time

Rift 1 has the board, two health bars, and land to take and erupt. Until something is unlocked it is not on screen, not in the field guide, and the monster does not have it either.

| Beat rift | Unlocks |
| --- | --- |
| 1 | Row and column blocks |
| 2 | Bomb block |
| 3 | Hero paths. The turn timer, the monster's plan and its weak spots also start |
| 4 | Skills, for you and the monsters |
| 5 | The shop |
| 6 | Perks |
| 7 | Attack effects: burn, chill, stun and trip |

Unlocks are yours for good, in every later run. The `COLLECTION` page shows what you have found and what is to come.

The **journey map** on the title, camp and loss screens shows how far you are, with your **next goal** under it: the next unlock, boss or path reward. After a loss you also see how much health the monster had left.

### Runes

| Rune | Effect | Match of 3 / 4 / 5 |
| --- | --- | --- |
| Fire | Attack. May **burn**: 40% of the hit at the start of each of the target's next three turns | 125% / 188% / 275% of attack |
| Ice | Attack. Frosts the target. May **chill**: half the time for you, missed moves for the monster | 110% / 165% / 242% |
| Lightning | Attack. **Double damage** to a frosted target. May **stun**: no attack runes next turn | 135% / 203% / 297% |
| Bronze | Attack. Destroys a ward and ignores it. May **trip**: the target loses its next turn | 170% / 255% / 374% |
| Ward | Blocks part of the next attack | 40% / 60% / 80% |
| Power | Boosts your next attack | +75% / +125% / +200% |
| Heal | Restores part of your max HP | 15% / 23% / 33% |

Matches of 6 and 7 are stronger still. Only the strongest ward and power are kept.

Burn, frost, chill, stun and trip start once rift 7 is beaten. Their chance grows with the match: 15% for 3, 35% for 4, certain for 5 or more. Trip has half those odds. Chains never cause effects, and nobody is stunned or tripped two turns in a row.

### What makes it tactical

- **Special blocks.** Match 4 in a line to leave a gold-edged block: a sideways swap leaves a row block, an up or down swap a column block. Match 5 in a line, an L or a T for a bomb. Runes that only touch the line do not count towards a block. In your own swap a block **matches with any colour** and adds its own as a match of 3: a heal block and two fires make a fire attack that also heals you. It then clears its row, its column or the tiles around it: every rune it clears does its own job at double strength (half of that in a chain). Locked land is spared. Only you can make one or set one off; to the monster it is a plain rune.
- **Land.** Runes you match turn their tiles into your land. Each rune matched on your own land adds 15% to an attack.
- **Eruption.** With 8 or more land, spend your turn to blow it all up. It starts at 350% of attack and grows by 90% with every tile, up to 1430% at 20. So an early blast is small, and saving up pays. You keep the land you took on your last turn. Wards block it. Monsters can erupt from rift 4, when you can see their plan.
- **Fury.** From turn 8 both sides hit 25% harder, and 25% more each turn after that, so no fight drags on.
- **Locked land.** Tiles you take in a turn, chains included, are locked to your opponent for their next turn: no moving or matching runes there, whatever their colour. Locked runes sit out of a match; the free ones still count. Use it to deny what they need.
- **Foothold.** A match needs at least one tile outside your opponent's land. Chains are exempt.
- **Captures.** Fully enclose up to 8 connected tiles to take them. The board edge counts as a wall. Each tile deals 20% of your attack, straight through wards.
- **The monster's plan.** It announces the colour it wants next, or an eruption, and does it if it still can. Take those runes first, or cut its land below 8, and you deny it.
- **Weak spots.** Each monster takes 50% more damage from one element and half from another.
- **Skills.** Beat a monster to win its skill. Clear runes of its colour to fill it, then use it without losing your turn. The monster fills its own in plain sight: every rune of that colour you clear takes one charge off it, even when it is full.
- **Ready buttons.** When your power, a skill or an eruption becomes ready, its button flashes `READY!` with a chime. It keeps moving on your turns until you use it.
- **Chains** work at half strength and never spend your power. So luck matters less than planning.

## Hero paths

![The Flame path, with one choice taken and the next one open](assets/screenshots/path.png)

Once rift 3 is beaten, follow one of four paths. Each has a power with its own button. Using it does not cost your turn.

| Path | Power | Choice 1 (rift 3) | Choice 2 (rift 6) | Final form (rift 9) |
| --- | --- | --- | --- | --- |
| Flame | **Fire Wall**: for 3 turns the monster burns each time it attacks | Lasts 5 turns, or burns hotter | Burns away wards, or heals you with each burn | Halves the monster's hits, or ends in a big blast |
| Frost | **Cone of Cold**: hits, chills, and turns a cone of runes to ice | Wider cone, or harder hit | Drains skill charge, or raises a ward | Freezes the monster for a turn, or triple damage to a frosted target |
| Storm | **Chain Lightning**: hits once, then again for each lightning rune on the board, up to 5 | Up to 8 jumps, or a stronger first hit | One more swap, or a stun | Jumps clear their runes, or it strikes again next turn |
| Steel | **Deadly Strike**: one huge hit, doubled on a monster below 30% health | Doubles below 45%, or harder hit | Ignores wards, or trips | A kill keeps the charge, or triple damage when powered up |

Each choice also has a third pick, which strengthens your matches instead of the power. The picks add up, and block blasts get them too:

| Choice 1 | Choice 2 | Final form |
| --- | --- | --- |
| Your path's colour hits 40% harder | All attack colours hit 20% harder | Your path's colour hits 100% harder |

A power needs 8 charge: 1 comes each turn, and 1 for each rune of its colour you clear. Your first three bosses each open a choice, and every boss makes the power stronger. Changing path in camp or after a loss is free, and you make the choices you have earned again. A path lasts for one run.

Tap your hero during a fight to see the whole path. All four are also in the `COLLECTION`.

### Path rewards

Beat rift 12 on a path and you earn its perk for good. From then on, in every run, it is one of the perks you can be offered. That is one reward per run, so all four take four runs.

| Path | Perk | Effect |
| --- | --- | --- |
| Flame | Scorched Earth | Your eruptions set the monster burning for 3 turns |
| Frost | Deep Frost | Lightning no longer uses up the frost on the monster |
| Storm | Live Wire | Each chain adds 2 charge to your path's power |
| Steel | Iron Border | You can capture areas of up to 12 tiles, not 8 |

## Realms and monsters

A run passes through four realms. Each has its own scenery, music, two monsters and a boss. Beat a realm's boss and your hero earns a new look.

| Rift | Realm | Monster | Weak to | Tough against | Skill | Filled by |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Gloomwood | Gloom Slime | Fire | Bronze | **Ooze**: claims 6 random tiles as land<br>**Regrow**: heals 12% of max health | Heal |
| 2 | Gloomwood | Hexcap | Bronze | Ice | **Drain**: steals the other side's ward and power<br>**Hex**: the other side's next attack is halved | Power |
| 3 | Gloomwood | Thornlord (**boss**) | Fire | Lightning | **Bramble**: locks 6 random tiles to the other side for a turn | Bronze |
| 4 | Frostdeep | Frost Wisp | Bronze | Ice | **Cold Snap**: chills the other side for a turn<br>**Ice Shackles**: locks a whole row to the other side for a turn | Ice |
| 5 | Frostdeep | Crystal Crab | Lightning | Bronze | **Harden**: raises a 40% ward<br>**Spikes**: returns half of the next hit | Ward |
| 6 | Frostdeep | Rime Wyrm (**boss**) | Fire | Ice | **Blizzard**: turns 6 random runes into ice and frosts the other side | Ice |
| 7 | Emberforge | Cinder Bat | Ice | Fire | **Ignite**: turns 4 random runes into fire<br>**Screech**: halves the other side's skill charge | Fire |
| 8 | Emberforge | Slag Golem | Ice | Lightning | **Quake**: breaks up to 6 tiles of the other side's land<br>**Boulder**: hits, and clears a random column | Bronze |
| 9 | Emberforge | Forge Titan (**boss**) | Lightning | Fire | **Meltdown**: sets the other side burning for 3 turns | Fire |
| 10 | Void Gate | Void Eye | Bronze | Lightning | **Siphon**: hits for 1.5 times attack, through a ward, and heals as much<br>**Doom**: a heavy hit that lands two turns later | Heal<br>Power |
| 11 | Void Gate | Echo Shade | Fire | Bronze | **Shadowstep**: takes up to 4 tiles of the other side's land<br>**Veil**: the next hit on it misses | Lightning |
| 12 | Void Gate | Rift Knight (**boss**) | Lightning | Fire | **Knight's Charge**: a second swap this turn | Ward |

The eight ordinary monsters know two skills each and bring one of them to a fight.

A skill takes 6 runes to fill and starts empty every fight. A monster's also gains 2 on each of its turns, and it uses a full skill at the start of its next turn. Clear runes of that colour to take charge off it. You carry two skills and can trade one for a newly won one in camp. Beating a monster that brings the same skill again makes it fill one rune faster, down to 3.

After rift 12 you have closed the Void Gate, and your hero wears gold. Then the realms repeat, tougher, for as long as you can go. Monsters grow a little less, as a percentage, each rift. A boss adds 15% health and 10% attack for that fight only, and opens with a 30% ward and +50% power. When it first drops to half health it turns: its skill fills at once.

Their play sharpens too. **Scout** (Rift 1) only looks at damage and healing. **Tactician** (Rift 2) weighs everything, including land. **Mastermind** (every boss, and Rift 4 on) also considers your best reply.

## Camp and saves

Clearing a rift awards 100 XP, rising 40% per rift. Spend it on **+10 attack**, **+70 max HP** or **+3 seconds** of turn time. Each starts at 45 XP and rises 30% per rank. You start every rift at full health.

**Fight an old rift again.** In camp or after a loss, take on any rift you have beaten in this run for half its XP. It pays nothing else, and losing costs nothing. Afterwards you are back where you were.

Once rift 6 is beaten, every win also offers three **perks**; pick one for free. Taking the same perk again makes it stronger. A loss offers a perk too, once per monster, and the rematch keeps it.

| Perk | Each rank |
| --- | --- |
| Long Embers | Burns last 1 turn longer |
| Cruel Runes | Chill and stun 10% likelier, trip 5% (5 ranks) |
| Thin Crust | Erupt with 1 less land (2 ranks) |
| Blast Core | Runes cleared by special blocks work 50% better |
| Home Ground | +6% more per rune matched on your land |
| Wellspring | Heal 3% of max HP each turn (5 ranks) |
| First Guard | Start fights with a ward: 30%, 50%, 70% |

Four more are earned for good: see [Path rewards](#path-rewards).

Wins also pay **coins**: 30, or 60 from a boss. Once rift 5 is beaten you can spend them in camp or after a loss. The bag holds 3 items, and later runs start with one potion.

| Item | Cost | Effect |
| --- | --- | --- |
| Healing Potion | 25 | Restores 40% of max HP |
| Fire Flask | 30 | Hits for 4 times your attack, straight through a ward |
| Shuffle Scroll | 15 | Deals a fresh board; land stays |
| Aegis Charm | 80 | Nothing can hurt you for 2 monster turns. Once a fight |

Your power, skills and items sit beside the `ERUPT` button. On a phone the items share one bag button. The first tap says what one does, the second uses it. You can use your power, one skill and one item a turn. A retry gives back the items used in the lost fight.

The run saves after every round. **Retry Rift** restarts a lost fight with your training intact. Runs saved on the earlier 9 × 9 board carry on with everything but the land, on a fresh 7 × 7 board.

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
│   ├── tutorial.js            # The practice fight's three fixed boards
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
node tests/simpler.test.cjs 1/4   # one of four parts, to run them side by side
node tests/simulate.cjs   # balance: careful, casual and random play
```

In simulation without retries and with everything unlocked, careful play clears about 18 rifts per run, a casual player about 14 and random play about 10. A casual player on any path wins at least 80% of the fights they reach up to rift 11. A typical win takes 5 turns with everything unlocked and at most 10 for a new player, and no fight took more than 20.

## Credits & licenses

- Game design, code, pixel art, sound synthesis, and layout: built for this project.
- **Press Start 2P** — Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), SIL Open Font License 1.1 (`assets/fonts/PressStart2P-OFL.txt`).
- **Pixelify Sans** — Copyright 2021 The Pixelify Sans Project Authors, SIL Open Font License 1.1 (`assets/fonts/PixelifySans-OFL.txt`).
- No external JavaScript libraries, images, audio files, trackers, or network requests at runtime.
