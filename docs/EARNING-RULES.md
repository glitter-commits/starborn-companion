# Star-shard earning rules

Source: Island Shop & Economy Bible v2, section 3 (Two-Tier Economy) and the sell table. Spec only: this file does not change any payout. Update it when the code changes.

## Intended rules (Bible v2)

| Source | Payout | Notes |
| --- | --- | --- |
| Finish a Starling's 4-step chart goal | +5 to +8 | One payout per finished goal step. |
| Daily noon sky check-in | +3 | Once per day, at local noon in the companion's zone. |
| Mini-games | +2 to +4 | Per game. |
| Sell washed-up oddities to Pearl | +2 to +5 | Already live in `src/islands/bazaar.ts` (sales). |
| Celestial Transit Charm | +1 per daily goal reward | Already live (`src/islands/bazaarStore.ts`). |

Tier 2 (Zodiac Island Tokens) is not earned by daily play. Tokens come from The Mint (16 star-shards each) or from rare real-sky transit events (full moons, eclipses).

## What the code does today (checked 19/12/2026)

- Daily wallet earn: `src/phone/phoneLife.ts` pays 2 to 4 shards per day (`wallet|earn`). The Bible has no daily earn of this size. It also has no noon check-in payout.
- Calm milestone: when calm progress crosses a whole number, `phoneLife.ts` pays 10 shards (`wallet|bonus`). This is not the chart-goal step payout (+5 to +8) in the Bible.
- Goal progress: `src/goals.ts` tracks the 4-step goal (`goalView`, `finishedGoalCount`). No shards are paid per finished step.
- Mini-games: no shard payout found.
- Noon check-in: no payout found. `src/reading.ts` computes the noon sky, but nothing pays for it.

## Gaps to decide (Ruby)

1. Pay +5 to +8 per finished chart-goal step? Which number, and does the existing 10-shard calm bonus stay?
2. Replace the daily 2 to 4 shard earn with a noon check-in worth +3, or keep both?
3. Pay mini-games +2 to +4? No mini-game payout exists yet.

Proposed next PR, once Ruby picks: pay goal steps and noon check-ins, with tests for the receipts (`tests/phone-life*` style) and a HANDOVER note.
