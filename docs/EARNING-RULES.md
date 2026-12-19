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

## What the code does (from 20/12/2026, PR for earning rules)

- Switch-over: `EARNING_RULES_FROM = "2026-12-20"` in `src/phone/phoneLife.ts`. Days before it keep their old payouts, so no saved balance changes.
- Noon sky check-in: +3 every day (`NOON_CHECK_IN`), receipt "Noon sky check-in". It replaces the old 2 to 4 daily earn and keeps the `|wallet|earn` id, so the Celestial Transit Charm still adds +1.
- Chart-goal steps: each milestone step pays 5, 6, 7, then 8 for the step that finishes the goal (`goalStepShards`). This replaces the old flat 10-shard milestone bonus.
- Mini-games: still no payout (no mini-game exists yet).
- Selling to Pearl: unchanged (`src/islands/bazaar.ts`).
- Tests: `tests/earning-rules.test.ts`.
