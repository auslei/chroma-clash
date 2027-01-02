# Reasons to come back

From: a review of an article on game loops, and docs/completed/elements-and-territory-20270102.md step 9 (loss screen)

**Motivation:** progress is hard to see, a second full run earns nothing new, and most runes look the same when they break or hit.
**Goal:** the next goal is always on screen between fights, each hero path gives a lasting reward, and every rune can be told apart by its movement alone.
**Usability:** no new buttons or rules to learn. Turns take no longer than today. Fits a 390px phone.

Status: approved by the Human on 2027-01-02. In progress.

## Decisions
- **Journey map** (chosen by the Human over a tower and a trophy shelf). A winding path of 12 stops through the four realms, on the title, camp and loss screens. It replaces the row of dots in camp.
  - Bosses and unlocks are drawn on their stops. After a win the hero walks to the next stop. After rift 12 the map starts a new lap and shows its number.
  - On a phone the current realm is large and the other three are small.
- **Next goal:** one line under the map. It names the nearest thing to earn: an unlock, then a realm's boss, then a path reward.
- **Loss screen:** shows how much health the monster had left.
- **Path rewards.** Beating rift 12 adds one new perk to the perk choices of every later run. It is set by the path you hold when you win. One per run, four in all.

| Path | New perk | What it does |
|---|---|---|
| Flame | Scorched Earth | Your eruptions also burn the monster |
| Frost | Deep Frost | Lightning no longer uses up the frost on the monster |
| Storm | Live Wire | Each chain adds 2 charge to your path's power |
| Steel | Iron Border | You can capture areas of up to 12 tiles, not 8 |

- These perks have one rank. They add options, not bigger numbers.
- The collection lists the four rewards. Runs already past rift 12 get the reward for their current path.
- **Board motion: now and then** (chosen by the Human over always and never). One or two runes at a time make a short move. It stops while a turn plays out, while a menu is open and when a hint shows.

| Rune | While waiting | When matched | When it lands |
|---|---|---|---|
| Fire | Flickers | Burns up into ash | Fireball, then flames lick the target |
| Ice | Glints | Cracks and shatters | Shards, then frost spreads over the target |
| Lightning | Crackles | Arcs from tile to tile | Bolt, then sparks jump around the target |
| Bronze | Rocks | Is struck and breaks into chunks | Hammer, then a shockwave and dust |
| Ward | Gleams | Plates fly off | Plates lock together in front of its owner |
| Power | Pulses | Spirals inward | Orbs circle its owner |
| Heal | Beats | Melts into motes | Motes rise over its owner |

- The four attacks keep the flights they have. Hits, and all three support runes, are new.
- Bigger matches get a bigger version. Monsters use the same animations.
- Players who ask their device for less motion get no idle motion and the short effects of today.
- Rejected: daily goals and streaks, another currency, drawn sprite sheets (all art is code, and the game needs no downloads).

## Sections
1. [x] Engine: path rewards, the four perks, the next goal, saves, balance by simulation.
2. [x] Screen: journey map, goal line, loss screen, collection.
3. [x] Runes on the board: idle moves and seven ways to break.
4. [x] Attacks and support: seven ways to land.
5. [x] README and screenshots.

## Acceptance criteria
- [ ] Beating rift 12 earns the reward of the path held, once, and it stays after a new run and a reload.
- [ ] Each new perk does what its card says, for the player only, and is never offered before it is earned.
- [ ] The next goal is right at every point: new player, each unlock, each boss, after rift 12, and with everything earned.
- [ ] The loss screen shows the health the monster had left.
- [ ] Saved runs carry on. Runs already past rift 12 get their reward.
- [ ] Simulated: the existing balance tests pass with all four new perks in play, and no fight passes 20 turns.
- [ ] Each of the seven runes has its own idle move, way to break and way to land.
- [ ] A played turn takes no longer than today, within 0.1 seconds.
- [ ] By hand: the map reads clearly at desktop size and 390px, runes can be told apart while they move, and the board stays smooth.
