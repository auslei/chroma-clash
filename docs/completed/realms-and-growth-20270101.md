# Realms and growth

Builds on: `docs/completed/elements-and-territory-20270102.md`

**Motivation:** fights feel repetitive. There are four monsters on a loop, every attack is the same beam in a different colour, and normal fights share one tune and one backdrop.
**Goal:** a run passes through four realms with 12 different monsters, and no two realms share a backdrop or a fight tune. The hero and the attacks visibly grow.
**Usability:** same controls, board and runes. Nothing new to learn before the first fight. Works on desktop and on a 390px-wide phone without scrolling.

Status: shipped 2027-01-01. Four realms, 12 monsters, new attack shapes and hero looks. Playtest: monster health feels too high at rift 6, which the next plan covers.

## Decisions
- **Realms of three rifts:** two monsters, then a boss. Today a boss comes every fourth rift; a shorter cycle brings a new look sooner. After rift 12 the realms repeat with tougher monsters.
- **Whole scene changes** (chosen by the Human): backdrop shapes, drifting particles, panel and board-frame colours. Runes keep their look, so the board stays readable.
- **Hero and attacks evolve** (chosen by the Human), plus a small realm map in camp. Growth lasts for the run.
- **Each monster has one skill of its own**, and beating it wins that skill, as now. The same rules apply to both duelists.
- **Bosses turn at half health:** once per fight, the boss's skill fills at once and the scene and music intensify.
- **Music:** one tune per realm. A boss plays a faster, heavier version of its realm's tune; the Rift Knight keeps today's boss tune.

## Monsters

| Rift | Realm | Monster | Skill | Filled by |
|---|---|---|---|---|
| 1 | Gloomwood | Gloom Slime | Ooze: claims 6 random tiles | Heal |
| 2 | Gloomwood | Hexcap | Drain: steals ward and power | Power |
| 3 | Gloomwood | **Thornlord** (new boss) | Bramble: locks 6 random tiles to the other side for a turn | Bronze |
| 4 | Frostdeep | Frost Wisp (new) | Cold Snap: chills the other side | Ice |
| 5 | Frostdeep | Crystal Crab (new) | Harden: gains a 40% ward | Ward |
| 6 | Frostdeep | **Rime Wyrm** (new boss) | Blizzard: turns 6 random runes into ice and frosts the other side | Ice |
| 7 | Emberforge | Cinder Bat | Ignite: turns 4 random runes into fire | Fire |
| 8 | Emberforge | Slag Golem (new) | Quake: removes 6 tiles of the other side's land | Bronze |
| 9 | Emberforge | **Forge Titan** (new boss) | Meltdown: plants a bomb rune the other side cannot use for a turn | Fire |
| 10 | Void Gate | Void Eye (new) | Siphon: hits for 1.5 times attack and heals as much | Heal |
| 11 | Void Gate | Echo Shade (new) | Shadowstep: takes 4 tiles of the other side's land | Lightning |
| 12 | Void Gate | **Rift Knight** (boss) | Knight's Charge: a second swap | Ward |

## Assumptions
- Boss boosts are retuned, because bosses come more often.
- A saved run continues. A fight in progress keeps its old monster; the next rift uses the new order. Skills already won are kept.
- No sound or image files: music stays synthesised and art stays drawn in code.

## Sections
1. **Rules** (`engine.js`): realms, 12 monsters, 8 new skills, boss turn, save handling, balance.
2. **Monster and hero art** (`sprites.js`): 8 new monsters with hurt versions; 4 hero looks, one more per realm boss beaten.
3. **Attack animations** (`game.js`, `styles.css`): fireball, ice shards, lightning bolt and hammer slam, in three sizes that grow with attack training. Monsters get a body move of their own: lunge, swoop, cast or slam.
4. **Realm scenes** (`index.html`, `styles.css`, `game.js`): four backdrops with particles, an arrival banner, the camp map.
5. **Music** (`audio.js`): four realm tunes and the boss versions.
6. **Docs:** README tables, field guide text, screenshots.

Section 1 goes first. Sections 2 and 5 do not depend on each other. Sections 3 and 4 share files, so they run one after the other.

## Acceptance criteria
Automated:
- [x] Rifts 1 to 12 give 12 different monsters in the order above, with bosses at 3, 6, 9 and 12. Rift 13 starts again at Gloomwood with a tougher Gloom Slime.
- [x] Each of the 8 new skills does what the table says, for the player and for the monster.
- [x] Beating a monster wins its skill.
- [x] A boss fills its skill once when it first drops to half health, never twice in a fight. Other monsters never do.
- [x] A run saved by today's version loads and can be played on, with its skills, perks, items and coins.
- [x] Every monster has normal and hurt art, and every realm has its own fight tune.
- [x] Simulated without retries, a casual player clears 4.5 to 6.5 rifts on average (5.4 today), and careful play clears at least 3 times as many as random play.

Checked by hand in the browser:
- [x] The four realms are easy to tell apart on desktop and on a 390px phone, text stays readable, and nothing scrolls.
- [x] The four attack types look different from each other, and bigger after training.
- [x] The hero looks different after each realm boss, and camp shows the realm map.
- [x] With reduced motion on, particles and large movements stay off.
- [ ] The Human likes the sound of the music.

## Rejected
- Redrawing the runes per realm: players would relearn seven runes on a 20-second clock.
- Changing only the backdrop: barely visible on a phone.
- Unlocks that last between runs: a larger build that needs its own balancing. Possible next step.

## Deviations
- **Monster skills charge by themselves, 2 a turn.** Simulated, a monster used its skill in about one fight in four, and Hexcap never did, which is a large part of why fights felt alike. Now most fights show it about once. The player still gets a turn to drain a full one.
- **Boss boosts** went from 35% health and 25% attack to 25% and 18%, because there is a boss every third rift.
- **Old tests changed with the monster order:** the loot test names the new skills, the boss test looks at rift 3, and the test that every monster uses its skill plays casual fights at each rift, because no run reliably reaches rift 12.
- Monsters had an attack movement in the stylesheet that was never switched on. It is now, with three more.
- **Saves from the first release** keep the monster they were fighting, with its old numbers. The new order starts at the next rift.
- **Ignite and Blizzard** no longer recolour a rune if that would take the player's last move.
