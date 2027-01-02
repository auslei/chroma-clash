# Elements and territory

**Motivation:** the first release plays like a typical match-3: luck decides too much, and there is little to build towards.
**Goal:** choices matter more than luck (a careful simulated player clears at least 3× as many rifts as a random one), and each run grows through perks and items.
**Usability:** same controls and screen layout, in the browser, on desktop and on a 390px-wide phone without scrolling.

Status: done 2027-01-02.
**Outcome:** shipped in steps and since refined by later plans. Step 8 moved to docs/backlog/harder-fights-20270102.md, step 9 to docs/completed/reasons-to-return-20270102.md.

## Decisions
- **9×9 board**, a real Go size. Simulated against 13×13 and 19×19: bigger boards had more lucky chains (16% → 24% → 36% of turns), fewer land captures (23% → 14% → 5%) and runes too small to tap on a phone.
- **Seven runes.** Attacks: fire (burns), water (soaks), lightning (double damage to a soaked target), bronze (smashes shields). Support: ward, power (multiplies the next attack), heal.
- **Elemental Burst.** One of each attack rune in a 2×2 that includes a swapped rune. Huge damage.
- **Chains work at half strength** and never spend stored power.
- **Territory.** Matched tiles become yours. Attacks are stronger on your own land. Up to 8 connected tiles fully enclosed by your land and the board edge are captured, and each deals damage. The size limit stops one capture from deciding a fight. Land resets every fight.
- **Locked land** (added after playtest 1). Tiles you newly take, by match, chain or capture, cannot be moved or matched by your opponent on their next turn. Only new land is guarded: guarding all land would freeze the board.
- **Turn timer** (added after playtest 1). 20 seconds (5 at first), longer with training. It pauses while a menu is open and can be switched off, because a fixed time limit shuts some players out. Near the end it points out one possible move, not the best one.
- **Passing** (added after playtest 1). Out of time or out of moves passes the turn. Two passes in a row: each duelist takes a random attack and the board refreshes.
- **The monster announces its next colour** and sticks to it if it still can. Each monster has a weakness and a resistance.
- **Diagonals and squares.** Three in a diagonal or a 2×2 of one colour match, but only through a rune you just swapped. Falling runes still need a straight line. Simulated over 36 runs: counting them always doubled lucky chains (18% → 36% of turns) and cut fights from 6.5 to 4.1 turns. Swap-only kept chains at 23% and gave the widest gap between careful and random play.
- **Special runes.** A swap that matches 4 leaves a row rune; 5 or more leaves a bomb. Matching one sets it off. Either duelist can use it, but it is locked to the opponent for one turn. Chains set them off and never make them.
- **Eruption.** With 10 or more tiles, spend the turn to blow up your land for damage that grows with every tile. You keep what you took on your last turn. Power is not spent; wards block it. The monster can do it too, and announces it first.
- **Attack effects.** Each attack rune can leave its own effect. The chance depends on match size, so skill drives it: 15% for 3, 35% for 4, always for 5 or more. Trip has half those odds. Chains never cause effects, and nobody can be stunned or tripped two turns in a row.
  - Fire burns for 3 turns. Ice (the blue rune, `water` in the code) chills: the player gets half the time, and a monster notices only a few moves. Lightning stuns: no attack runes for a turn. Bronze trips: the turn is lost.
- **Swept runes work** (playtest 4). Every rune that a row rune or bomb clears does its own job at double strength: attacks hit (straight through wards), heal heals, ward and power are gained. Half of that in a chain. They never burn, chill, stun or trip. Both duelists follow it; monsters were softened to match.
- **Tile cards** (playtest 4). Resting the mouse on a rune shows what it does, beside the board so that it hides nothing, and outlines what a special rune would clear.
- **Foothold** (added after playtest 3). A swap's match needs at least one tile outside the opponent's land. Both duelists follow it. Chains are exempt, because nobody chooses them. Simulated: it barely changes how far runs get.
- **Perks.** Seven of them. Each win offers three different ones, free, on top of camp training. Repeats get stronger. Losing offers a perk too, once per monster, and it is kept for the retry.
- **Low health** is 30% or less. Music and screen both change.
- **Tutorial** is a scripted practice fight that uses the real rules, has no clock and cannot be lost.
- Saves from before this change end, because the board is a different shape. The best-rift record is kept.

## Rejected
- 13×13 and 19×19 boards: see above.
- Locking matched colours: shipped first, then removed after playtest 2. New runes of that colour dropped in already locked, which looked like a bug.

## Sections
First half (ends with a playtest):
1. [x] Rules engine: board, runes, locks, burst, territory, chains, turn flow.
2. [x] Monster brain: intent, weaknesses, three skill tiers; balance by simulation.
3. [x] Screen: rune art, land tint, lock marks, intent, field guide, README.

Second half, step 1 (ends with a playtest):
4. [x] Eruption, diagonal and square matches, special runes; monsters use all three; balance by simulation.

Second half, step 1b (approved 2027-01-01):
4b. [x] Attack effects, 20-second turns, new music, low-health look, playable tutorial.

Second half, step 2 (adjusted after the playtest):
5. [x] Perks, the foothold rule and gentler monsters (approved 2027-01-01). Pick 1 of 3 after every win; repeats get stronger. XP still buys attack, health and time.
5b. [x] Swept runes do their jobs, and tile cards (approved 2027-01-01).
6. [x] Items: replaced by a shop with potions, flasks and scrolls (step 6 below).
7. [x] Charged skills: won from monsters (step 6 below).
8. [ ] Paths: normal fight, or a harder one with better loot.
9. [ ] Loss screen: health the monster had left, instant retry.

## Acceptance criteria, first half
- [x] The board is 9×9 with seven runes, and every fresh board has a legal swap.
- [x] Each attack rune has its own effect: burn, soak, double on soaked, shield smash.
- [x] The four-colour square deals far more than a 3-match.
- [x] Chains deal half damage and leave stored power alone.
- [x] Matched tiles become land, land strengthens attacks, and enclosed areas are captured for damage.
- [x] All of the above works for the player and the monster.
- [x] The monster's announced colour is the one it plays whenever that is still possible.
- [x] A careful simulated player clears at least 3× as many rifts as a random one.
- [x] Checked by hand: fits 390×844 without scrolling; land, locked tiles and intent are readable.
- [x] Newly taken land, chains included, is off limits to the opponent for exactly one turn.
- [x] A turn lasts 20 seconds, training adds more, and running out passes the turn.
- [x] Two passes in a row hit both duelists and refresh the board. One pass does not.

## Acceptance criteria, second half step 1
- [x] A swap that completes a diagonal of 3 or a one-colour 2×2 matches. The same shapes made by falling runes, or already lying on the board, do not.
- [x] Matching 4 with a swap leaves a row rune, 5 or more a bomb; matching one clears its area, claims that land and deals extra damage.
- [x] A special rune survives falling and swapping, and is locked to the opponent for one turn.
- [x] Eruption needs 10 tiles, hits harder with more, uses the turn, and keeps only last turn's land.
- [x] The monster uses all of these and announces an eruption. Cutting its land below 10 stops it.
- [x] Runs saved on the live version carry on.
- [x] Simulated: careful play still clears at least 3× as many rifts as random play, and a player who erupts does better than one who never does.
- [x] Checked by hand: the button and special runes are readable, and a phone still fits without scrolling.

## Acceptance criteria, second half step 1b
- [x] Each attack rune has its own effect, with odds that rise with match size. Chains never cause one.
- [x] Burn hurts for 3 turns. Chill halves the player's time and weakens the monster's play. Stun blocks attack runes for one turn. Trip loses one turn. All end on time.
- [x] No duelist is stunned or tripped two turns in a row.
- [x] Bosses have their own music. Music and screen change at 30% health or less, and change back after healing.
- [x] The tutorial teaches six steps, cannot be lost, can be skipped and replayed, and never touches a saved run.
- [x] Saved runs carry on, and careful play still clears at least 3× as many rifts as random play.

## Acceptance criteria, second half step 2: perks
- [x] A swap whose match lies wholly on the opponent's land is refused, with a clear message. One tile outside is enough. The same holds for the monster.
- [x] Every win offers three different perks. The pick is shown on screen, saved, and stronger when repeated.
- [x] Each perk does what its card says, for the player only.
- [x] A loss offers a perk once per monster, and the retry keeps it.
- [x] Saved runs carry on, and meet the gentler monsters.
- [x] Careful play still clears at least 3× as many rifts as random play.
- [x] Checked by hand: the camp, loss and fight screens are readable on a phone.

## Acceptance criteria, second half step 2: swept runes and tile cards
- [x] Each rune cleared by a special rune does its own job at double strength, half of that in a chain, and never leaves an attack effect.
- [x] The screen shows what was gained: damage, healing, ward and power.
- [x] Casual and careful simulated players get about as far as before (2.8 and 6.5 rifts).
- [x] Saved runs carry on, and meet monsters on the new numbers.
- [x] Resting the mouse on a rune shows its effects, its special power and whose land it is on, without covering the board.

## Step 6: skills, shop and rift surge
From: docs/research/similar-games-20270101.md. Approved 2027-01-01.

- **Motivation:** monsters take too long to beat, and a bad fight offers no way back.
- **Goal:** short fights with more to decide. In simulated runs no fight passes about 12 turns, and careful play still clears at least 3x as many rifts as random play.
- **Usability:** a skill or item is one button beside ERUPT. The first tap says what it does, the second uses it. Neither costs the turn.

Decisions:
- **Skills.** Slime: Ooze (6 random tiles become land), charged by heal. Bat: Ignite (4 random runes turn to fire), by fire. Hexcap: Drain (steal ward and power), by power. Knight: Knight's Charge (a second swap), by ward.
- Each rune of its colour that the owner clears is one charge; 6 fill it. Charge starts at 0 every fight.
- **Runes you clear of the monster's colour take charge back off it**, even when it is full. Waiting for a colour to run out would be too slow to notice.
- A full monster skill goes off at the start of its next turn, so there is always one turn to answer it.
- You carry two skills. A third can be exchanged for one of them in camp. Beating the same kind again lowers the cost by 1, down to 3.
- **Surge.** From turn 7 both sides hit 25% harder each turn.
- **Coins.** 30 a win, 60 from a boss. Healing potion (40% of max health), fire flask (4x attack, through wards), shuffle scroll (fresh board). Bag of 3, one potion to start.
- One skill and one item a turn. A retry gives back the items used in the lost fight.
- Rejected: an hourglass item (20 seconds is already generous), paying with XP (it would starve training), and weapons, armour and charms (perks do that job).

Sections:
6a. [x] Engine: skills, items, coins, surge, saves, simulator, numbers.
6b. [x] Screen: action row, monster's charge, camp and loss shop, surge warning, rules, README.

## Acceptance criteria, step 6
- [x] Each skill does what it says, for both sides, only when full, and once a turn.
- [x] Clearing a monster's colour lowers its charge. Every kind of monster uses its skill in simulated fights.
- [x] A win gives coins and the monster's skill. A third skill can be exchanged; a repeat win charges faster.
- [x] Each item does what it says, is used up, and costs no turn. The bag holds 3. Buying works after a win and after a loss.
- [x] From turn 7 both sides hit 25% harder each turn. No simulated win takes more than about 12 turns.
- [x] Runs saved earlier carry on. Coins, bag, skills and charge are saved.
- [x] Careful play still clears at least 3x as many rifts as random play.
- [x] Checked by hand: fight, camp and loss screens are readable and fit on a phone.

## Deviations
- **Longer fights.** At the old health values fights lasted about 3 turns, too short for land to matter. Player health went from 100 to 200 and the first monster from 100 to 240, with 30% growth per rift. Fights now last about 7 to 9 turns.
- **Smaller training steps** (+10 attack, +70 health) to match.
- **Old engine tests replaced.** Tests for rules that no longer exist were removed with those rules. Matching, falling runes, AI, retry and save checks were kept or rewritten.

- **Eruption and monster numbers.** A blast starts at 7× attack and stops growing at 25 tiles, so no single hit ends a healthy fight. The first monster has 340 health and 4 attack (was 240 and 9), and growth is 40% per rift (was 30%). Measured over 400 casual runs: never erupting clears 0.7 rifts, erupting at 10 land 2.0, at 15 land 2.2.
- **A casual simulated player** was added. It stands in for a real person: it notices four swaps, and misses one turn in ten. It wins the first fight about 80% of the time.

## Playtest 1 (2027-01-01)
- Bursts feel fine as they are.
- Land needed a clearer advantage: guarded land.
- Wanted time pressure and a rule for stuck turns: the timer and passing.

## Playtest 2 (2027-01-01)
- Locks belong to land, not colour: everything taken in a turn locks, chains included, and nothing else does.
- Step 1b: a monster with no legal swap now passes instead of erupting unannounced. The sound of the new music still needs a listener's judgement.
- A locked rune now sits out of a match. Before, one locked rune touching a match (often by a diagonal) refused the whole swap, even when the free runes matched by themselves. The chain-lock acceptance test was updated to this rule.

## Playtest 3 (2027-01-01)
- Matching purely inside enemy land felt wrong: the foothold rule.
- Training felt as if it had gone. Flat training steps fell behind 40% monster growth, and a lost fight gave nothing. Hence 30% growth again, perks, and a perk after a loss.

## Playtest 4 (2027-01-01)
- Clearing a row felt like it did nothing: 17 damage on average, and the heals, wards and power in the row were wasted. Hence swept runes. The tests of the old flat damage per tile were replaced with tests of this rule. The first monster went from 340 health and 4 attack to 300 and 3, because monsters use swept runes too. Simulated: casual 3.1 rifts, careful 6.7.

## Playtest 5 (2027-01-01)
- Monsters still felt too hard because of their long health bars. First monster: 300 to 220 health.
- Simulated with skills, potions and surge: casual clears 5.4 rifts (was 3.1) and wins the first fight every time; careful 8.1 (was 6.7); random 2.3. A typical casual win takes 6 turns and the longest 12. Random play can take 14.
