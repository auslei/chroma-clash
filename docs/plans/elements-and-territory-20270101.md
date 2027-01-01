# Elements and territory

**Motivation:** the first release plays like a typical match-3: luck decides too much, and there is little to build towards.
**Goal:** choices matter more than luck (a careful simulated player clears at least 3× as many rifts as a random one), and each run grows through perks and items.
**Usability:** same controls and screen layout, in the browser, on desktop and on a 390px-wide phone without scrolling.

Status: approved 2027-01-01. Building the first half, then pausing for a playtest.

## Decisions
- **9×9 board**, a real Go size. Simulated against 13×13 and 19×19: bigger boards had more lucky chains (16% → 24% → 36% of turns), fewer land captures (23% → 14% → 5%) and runes too small to tap on a phone.
- **Seven runes.** Attacks: fire (burns), water (soaks), lightning (double damage to a soaked target), bronze (smashes shields). Support: ward, power (multiplies the next attack), heal.
- **Colour lock.** The colours matched by your swap are locked for your next turn. This locks the colour, not the tiles. Chains neither lock nor respect locks.
- **Elemental Burst.** One of each attack rune in a 2×2 that includes a swapped rune. Huge damage, then all four attack colours lock.
- **Chains work at half strength** and never spend stored power.
- **Territory.** Matched tiles become yours. Attacks are stronger on your own land. Up to 8 connected tiles fully enclosed by your land and the board edge are captured, and each deals damage. The size limit stops one capture from deciding a fight. Land resets every fight.
- **Guarded land** (added after playtest 1). Tiles you newly take, by match or capture, cannot be moved or matched by your opponent on their next turn. Only new land is guarded: guarding all land would freeze the board. Chains ignore guards.
- **Turn timer** (added after playtest 1). 5 seconds, longer with training. It pauses while a menu is open and can be switched off, because a fixed time limit shuts some players out. Near the end it points out one possible move, not the best one.
- **Passing** (added after playtest 1). Out of time or out of moves passes the turn. Two passes in a row: each duelist takes a random attack and the board refreshes.
- **The monster announces its next colour** and sticks to it if it still can. Each monster has a weakness and a resistance.
- Saves from before this change end, because the board is a different shape. The best-rift record is kept.

## Rejected
- 13×13 and 19×19 boards: see above.
- Locking tiles instead of colours: does not force planning in the same way.

## Sections
First half (ends with a playtest):
1. [x] Rules engine: board, runes, locks, burst, territory, chains, turn flow.
2. [x] Monster brain: intent, weaknesses, three skill tiers; balance by simulation.
3. [x] Screen: rune art, land tint, lock marks, intent, field guide, README.

Second half (adjusted after the playtest):
4. [ ] Perks: pick 1 of 3 on level-up; repeats get stronger. Replaces flat upgrades.
5. [ ] Items: weapon, armour, charm. Bosses always drop one.
6. [ ] Paths: normal fight, or a harder one with better loot.
7. [ ] Loss screen: health the monster had left, instant retry.

## Acceptance criteria, first half
- [x] The board is 9×9 with seven runes, and every fresh board has a legal swap.
- [x] Each attack rune has its own effect: burn, soak, double on soaked, shield smash.
- [x] A matched colour cannot be matched on that duelist's next turn, then is free again.
- [x] The four-colour square deals far more than a 3-match and locks all four attack colours.
- [x] Chains deal half damage and leave stored power alone.
- [x] Matched tiles become land, land strengthens attacks, and enclosed areas are captured for damage.
- [x] All of the above works for the player and the monster.
- [x] The monster's announced colour is the one it plays whenever that is still possible.
- [x] A careful simulated player clears at least 3× as many rifts as a random one.
- [x] Checked by hand: fits 390×844 without scrolling; land, locks and intent are readable.
- [x] Newly taken land is off limits to the opponent for exactly one turn.
- [x] A turn lasts 5 seconds, training adds more, and running out passes the turn.
- [x] Two passes in a row hit both duelists and refresh the board. One pass does not.

## Deviations
- **Longer fights.** At the old health values fights lasted about 3 turns, too short for land to matter. Player health went from 100 to 200 and the first monster from 100 to 240, with 30% growth per rift. Fights now last about 7 to 9 turns.
- **Smaller training steps** (+10 attack, +70 health) to match.
- **Old engine tests replaced.** Tests for rules that no longer exist were removed with those rules. Matching, falling runes, AI, retry and save checks were kept or rewritten.

## Playtest 1 (2027-01-01)
- Bursts feel fine as they are.
- Land needed a clearer advantage: guarded land.
- Wanted time pressure and a rule for stuck turns: the timer and passing.
