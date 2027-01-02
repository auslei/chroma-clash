# Sixteen realm looks

From: a backlog item, now folded in here

**Motivation:** three fights in a row share one background, so a realm looks the same from start to finish.
**Goal:** every rift looks different from the one before it, on a phone as well as on a desktop.
**Usability:** nothing to learn or set. The rules of the game do not change.

Status: waiting for approval. Its turn now that docs/completed/reasons-to-return-20270102.md has shipped.

## The looks
| Realm | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Gloomwood | Dawn: gold light, drifting pollen | Misty: pale grey-green, slow fog | Moonlit: deep blue-green, fireflies | Autumn: rust and amber, falling leaves |
| Frostdeep | Clear Night: navy, a few slow flakes | Blizzard: white-blue, fast sideways snow | Aurora: green and violet sky, glitter | Frozen Dusk: rose and lilac, soft snow |
| Emberforge | Furnace: red-orange, rising embers | Ashfall: charcoal, grey ash falling | Molten: bright yellow-orange, sparks | Smoulder: dark crimson, drifting smoke |
| Void Gate | Rift: magenta, drifting shards | Starless: near black and teal, rare motes | Eclipse: violet with a gold rim, dust falling inward | Static: cold cyan, flickering squares |

## Decisions
- **Panels and the board frame change colour too.** On a phone they cover nearly all of the scenery, so a new background alone would hardly show.
- **Each look keeps its realm's shapes** (firs, icicles, chimneys, shards). Only colours, light and weather change, so a realm is still recognisable.
- **The look comes from the run's own seed**, which is already saved. No change to saves: a reload, a retry or a replay of a rift shows the same look.
- **Three of a realm's four looks appear per visit**, in random order. Later laps shuffle again.
- Rune, land and health bar colours never change.
- Players who ask their device for less motion get the colours without the weather, as today.
- Rejected: new artwork per look, and music per look.

## Sections
1. [ ] Engine: which look a rift has.
2. [ ] Screen: 16 palettes and their weather. README and its screenshots.

## Acceptance criteria
- [ ] There are 16 looks, 4 per realm, each with its own colours and weather.
- [ ] Within a visit to a realm, no look appears twice. Across many runs, all four appear.
- [ ] The same run and rift always give the same look, also after a reload, a retry or a replay. Older saves load and get looks.
- [ ] No look changes a rune, land or health bar colour.
- [ ] Panel text has a contrast of at least 4.5 to 1 in every look.
- [ ] By hand: all 16 looks checked at desktop size and at 390px. Neighbouring looks are easy to tell apart on a phone, and all runes stay readable.
