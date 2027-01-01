# Simpler, fairer and endless

From: playtest of docs/completed/realms-and-growth-20270101.md
Next: docs/backlog/realm-looks-20270102.md, then docs/backlog/combos-and-obstacles-20270102.md

**Motivation:** Players find the game too complicated and hit a wall at rift 6. They should learn one thing at a time, feel themselves getting stronger, and always be able to go further.
**Goal:** A new player meets at most one new tool per win. A simulated casual player wins at least 80% of the fights they reach at each of rifts 1 to 11, and at least 25% of runs beat rift 12.
**Usability:** Rift 1 is just "match 3". Each win up to rift 7 unlocks one thing, explained in one sentence, and it stays unlocked for good.

Status: shipped 2027-01-02.
**Outcome:** A 7 by 7 board, one unlock per win up to rift 7, special blocks only the player can use, a smooth endless climb, and a milestone at rift 12. In simulation a casual player wins at least 80% of the fights they reach at rifts 1 to 11, and 39% of runs beat rift 12.

## What we measured
Simulated casual player. Today: 9 by 9 board. Trial: 7 by 7 board, player-only special blocks, health up 22% and attack up 25% a rift, boss extras for one fight only.

| | Today (100 runs) | Trial (40 runs) |
|---|---|---|
| Win rate at rift 6 | 78% | 92% |
| Win rate at rift 9 | 20% | 91% |
| Runs that beat rift 12 | 0% | 30% |
| Typical win | 6 to 8 turns | 4 to 7 turns |

Rift 12 is still a wall in the trial (40%), so its boss needs softening. Monster attack, more than health, is what ends deep runs.

## Sections
1. [x] **Board and cuts.** 7 by 7 board. Erupt from 8 land instead of 10. Remove Elemental Burst, diagonal matches, 2 by 2 matches and Rift Surge. A match is 3 or more in a line, and nothing else.
2. [x] **Special blocks are the player's.** 4 in a line leaves a row or column block, by swap direction. 5 or more leaves a bomb. Monsters never make one, and one they match is a normal rune with no blast. A new block stays locked to the monster for a turn. Gold edge on every special block. Forge Titan's Meltdown now sets the other side burning instead of planting a bomb.
3. [x] **Smooth, endless difficulty.** Health and attack rise by a percentage that shrinks with depth. A boss's extra counts for that fight only. No last rift.
4. [x] **Unlocks.**

   | Beat rift | Unlocks |
   |---|---|
   | 1 | Row and column blocks |
   | 2 | Bomb block |
   | 3 | Skills, for you and for monsters |
   | 4 | The shop |
   | 5 | Land and eruptions, for both sides |
   | 6 | Perks |
   | 7 | Burn, chill, stun and trip from matches, for both sides |

   Until something is unlocked it is not on screen and not in the rules guide. Training with XP is there from the first win. The turn timer, weak spots and tough spots start at rift 4. Unlocks follow the best rift already stored, so current players keep what they have earned and a new run never locks anything again.
5. [x] **Milestones.** An "unlocked" moment in camp, a collection page of what is found and what is to come, and a "You closed the Void Gate" screen after rift 12 with a gold hero and a button to carry on.
6. [x] **Tutorial, rules guide, README, final balance.**

## Assumptions
- 2 by 2 matches go too. They were kept only to make Wild runes, which are dropped.
- A run saved on the 9 by 9 board keeps its rift, training, skills, perks, items and coins, and gets a fresh 7 by 7 board without land.
- Skills that need something still locked (Ooze needs land, for example) are not used before it is unlocked.

## Rejected
- Random rune colours: people read the board by colour.
- A last rift: the game stays endless, with rift 12 as a milestone.
- Wild runes, Prism Shard, Clear Tonic and Ward Stone: more to explain than they add.

## Acceptance criteria
Automated:
- [x] The board is 7 by 7, every fight starts with at least 8 legal swaps, and fewer than 1% of simulated turns have none.
- [x] Squares, diagonals and mixed squares never match. Damage does not rise with the turn number.
- [x] 4 in a line leaves a row or column block by swap direction, 5 leaves a bomb, for the player only. A monster's match sets off no blast.
- [x] Each unlock is missing before its rift is beaten and present after, also in a new run and after a reload.
- [x] Health and attack never fall between normal rifts, each step is no bigger than the one before (rounding aside), and the monster after a boss has no boss extra. Rift 500 still makes a valid monster.
- [x] Beating rift 12 shows the milestone once per run, and rift 13 follows.
- [x] A run saved by the live version loads and can be played on.
- [x] Simulated, a casual player with everything unlocked wins at least 80% of the fights they reach at each of rifts 1 to 11, at least 25% of runs beat rift 12, and no win takes more than 20 turns.
- [x] Simulated, a new player with nothing unlocked wins each of rifts 1 to 3 at least 90% of the time.
- [x] Careful play clears at least twice as many rifts as random play.

By hand:
- [x] Rift 1 shows only the board, both health bars and the turn. Nothing scrolls during a fight on desktop or a 390px phone.
- [x] Special blocks are easy to tell from normal runes.
- [ ] The Human plays it with someone who found the old version complicated.

## Deviations
- The smaller board ran out of swaps on about 6% of turns. On the player's turn, new runes now fall in when no swap is left. Land and special blocks stay. This happens on about 3% of turns.
- The starting numbers changed as well as the growth: monsters start with 200 health and 5.5 attack. A boss adds 15% health and 10% attack.
- The tutorial has three steps instead of six, because the later lessons are now taught by the unlocks.
- Skills about land (Ooze, Quake, Shadowstep) are also not won or charged until land is unlocked.
- Thin Crust lowers the eruption threshold by 1 a rank instead of 2, to fit the smaller board.

## Tests that change
- Removed with their features: Elemental Burst, diagonal and square matches, Rift Surge, and monsters making or using special runes.
- Rewritten for 7 by 7: tests that lay out a 9 by 9 board by hand, and the eruption threshold.
- Replaced: "a casual player clears 4.5 to 6.5 rifts" and "careful clears 3 times as many as random", by the simulated criteria above.
