# Hero paths, new monster skills, Aegis and replays

From: player requests after docs/completed/simpler-and-fairer-20270102.md
Before: docs/backlog/realm-looks-20270102.md and docs/backlog/combos-and-obstacles-20270102.md

**Motivation:** Players should build a hero of their own, feel it grow as bosses get tougher, and have a way forward when they are stuck.
**Goal:** Four hero paths that each play differently and win about equally often, with the same gentle climb as today. A stuck player can always get stronger.
**Usability:** One path at a time and one new button. Each boss beaten offers one choice between two cards.

Status: done 2027-01-02. Path screen: branching tree, one path at a time with tabs.
**Outcome:** four hero paths with a visible tree, eight more monster skills, the Aegis Charm and half-XP replays. 156 tests pass.

## What we borrow from action RPG skill trees
- You specialise. Nobody gets everything.
- One skill stays with you and changes shape through a few either-or choices.
- Changing your mind is cheap.

We leave out long trees, point spending and dozens of passives: too much for this game. Names, art and text are our own.

## Sections
1. [x] **Hero paths.** Pick one of four in camp. Its power has its own button and charges on its own colour (8 runes). Using it does not cost the turn.

   | Path | Power | Boss 1 choice | Boss 2 choice | Boss 3 choice: final form |
   |---|---|---|---|---|
   | Flame | **Fire Wall**: for 3 turns the monster burns each time it attacks | Burns longer, or hotter | Burns away wards, or heals you a little per burn | Wall on both sides: halves hits too, or ends in a big blast |
   | Frost | **Cone of Cold**: hits, chills, and turns a cone of runes to ice | Wider cone, or harder hit | Drains skill charge, or raises a ward | Freezes: the monster misses a turn, or frosted targets take triple |
   | Storm | **Chain Lightning**: hits once, then again for each lightning rune on the board, up to 5 | More jumps, or stronger first hit | One more swap, or stuns | Jumps clear their runes, or repeats next turn at half strength |
   | Steel | **Deadly Strike**: one huge hit, doubled on a monster below 30% health | Triggers below 45%, or harder hit | Ignores wards, or trips | A kill keeps the charge for the next fight, or never below triple when powered up |

   Every boss after that raises the power by one level. Damage also follows your attack. Changing path in camp is free and keeps the number of choices earned.
   **The path is always visible.** A path screen shows all four paths with every choice, including those still ahead: what is taken, what is next and which boss opens it, and what was passed over. It opens from camp, from the title screen's collection, and during a fight by tapping the hero. Opening it pauses the turn timer.
2. [x] **New monster skills.** Each of the 8 ordinary monsters gets a second skill, and each fight draws one of its two. Bosses keep theirs. You can win and carry the new ones, still two at a time.

   | Monster | New skill |
   |---|---|
   | Gloom Slime | **Regrow**: heals 12% of max health |
   | Hexcap | **Hex**: the other side's next attack is halved |
   | Frost Wisp | **Ice Shackles**: locks a whole row to the other side for a turn |
   | Crystal Crab | **Spikes**: returns half of the next hit |
   | Cinder Bat | **Screech**: halves the other side's skill charge |
   | Slag Golem | **Boulder**: hits and clears a random column |
   | Void Eye | **Doom**: a heavy hit that lands two turns later, shown as a countdown |
   | Echo Shade | **Veil**: the next hit on it misses |
3. [x] **Aegis Charm.** A shop item, 80 coins. No damage of any kind reaches you for 2 monster turns. Once a fight.
4. [x] **Replays.** From camp or after a loss, fight any rift already beaten in this run. Half XP, and no coins, perks, skills, choices or unlocks. Losing one costs nothing. Afterwards you are back where you were.
5. [x] **Sights and sounds.** Every power, final form, new monster skill and the Aegis gets its own animation and sound. Powers look bigger at levels 2 and 3. Reduced motion and mute are respected.
6. [x] **Unlock order.** Hero path after rift 3; monster skills, shop, land, perks and effects each move one rift later (4 to 8). Anyone who already unlocked something keeps it.
7. [x] **Collection, rules guide, README, final balance.**

## Assumptions
- Path, choices and levels belong to a run, like training. A new run starts by choosing again.
- A saved run past rift 3 picks a path in its next camp, with one choice for each boss already beaten.
- On a phone the items fold into one bag button, so the row holds: erupt, power, two skills, bag.
- Monsters get no hero paths.

## Rejected
- Replacing the two skills won from monsters: the Human wants to keep them.
- Full XP for replays: repeating easy fights would become the best way to play.
- Invincibility as a rechargeable skill: it could be chained to never lose.

## Acceptance criteria
Automated:
- [x] Only one path is active. Each power does what its card says, as do all 24 choices. Charge, level and choices survive a reload.
- [x] The path screen shows every choice of every path, each marked taken, next, ahead or passed over, and matches the run after a reload.
- [x] Each boss up to the third offers one choice, and each later boss adds a level.
- [x] Each of the 8 new skills works for both sides and is seen in simulated fights. A Doom countdown ends with the fight.
- [x] With the Aegis, hits, burns, eruptions, captures and skills do no damage for exactly 2 monster turns. A second one in the same fight is refused.
- [x] A replay pays half XP and nothing else, and returns to the same camp or lost fight with everything else unchanged, also after a reload.
- [x] Nobody loses an unlock they had. Live saves load and can be played on.
- [x] Simulated, for each path: a casual player wins at least 80% of fights at rifts 1 to 11, 30% to 60% of runs beat rift 12, and the best path clears at most 20% more rifts than the weakest.
- [x] Simulated, a player who loses and then replays 3 times wins the rematch more often than one who does not. No win takes more than 20 turns.

By hand:
- [ ] Each power is easy to tell apart by sight (checked) and sound (still to be heard).
- [x] The path screen is readable on a 390px phone, and a new player can tell what comes next.
- [x] Nothing scrolls in a fight on desktop or a 390px phone.
- [x] Rift 1 still shows only the board, both health bars and the turn.

## Tests that change
- The unlock order test, for the new rifts.
- Tests that count 12 skills or expect a monster's only skill.

## Deviations
- Powers also gain 1 charge each turn. On matched runes alone they went off about once in 20 fights. Now it is about three in four.
- Chain Lightning with Quicken waits while the turn already has a second swap, as Knight's Charge does.
- Raising a new Fire Wall sets off the Backdraft of the one still standing.
- Two acceptance tests disagreed with this plan (Shatter deals triple, not double; Conduit clears the runes it jumps to) and were corrected to match it.
- The eruption comparison uses 120 simulated runs instead of fewer, because the gap is small.
- Simulated games now run over several threads. Same seeds, same results, less waiting.

## Measured
Casual player, 60 runs for each path, no retries.

| Path | Beat rift 12 | Mean rifts (stopped at 20) |
|---|---|---|
| Flame | 57% | 12.9 |
| Frost | 48% | 12.5 |
| Storm | 53% | 12.4 |
| Steel | 38% | 11.9 |

Replaying 3 times before a rematch raises its odds from 53% to 56%.

## Not checked
- Sounds were checked to exist and differ, but not listened to.
