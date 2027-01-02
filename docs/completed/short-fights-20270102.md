# Short fights

From: player feedback after docs/completed/hero-paths-20270102.md

**Motivation:** Fights drag. Land and eruptions deal most of the damage, but a new player only got them after rift 6, and needed about 46 turns to win the first fight.
**Goal:** No fight drags on, whatever is unlocked and however someone plays.
**Usability:** Nothing new to manage. Land is simply there, and a long fight ends itself.

Status: done 2027-01-02.
**Outcome:** a new player's first win takes about 9 turns instead of 46, and no simulated fight takes more than 18. 163 tests pass.

## Sections
1. [x] Land and eruptions from the first fight, with a one-time tip for each. Perks and attack effects move back to rifts 6 and 7.
2. [x] Fury: after turn 7, both sides hit harder every turn. The turn bar says so.
3. [x] Quicker animations.

## Acceptance criteria
- [x] Land and eruptions work in a brand new player's first fight. Nobody loses an unlock.
- [x] Simulated new player, rifts 1 to 8: a typical win takes at most 10 turns in every rift, and no fight, won or lost, takes more than 20.
- [x] The same limit of 20 holds for someone who never erupts, who plays at random, and with everything unlocked.
- [x] New players still win at least 90% of fights at rifts 1 to 3, and the earlier balance tests still pass.
- [x] By hand: the tips appear once, and the fury notice is clear on a 390px phone.

## Decision: keep fury
Fury brings back the rule cut as Rift Surge in docs/completed/simpler-and-fairer-20270102.md, and contradicts the test "damage does not rise with the turn number". Approved by the Human on 2027-01-02, and the test now says so.

| Longest simulated fight, 60 runs, turns | Without fury | With fury |
|---|---|---|
| New player | 40 | 16 |
| New player who never erupts | 39 | 18 |
| New player who swaps at random | 33 | 18 |
| Everything unlocked | 14 | 11 |

## Deviations
- Monsters only erupt once the player can see their plan, from rift 4. Otherwise a new player who never erupts lost a third of the first fights.
