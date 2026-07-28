---
name: Vercel interval enforcement, HODL gate, and wallet whitelist
description: How trade interval, HODL minimum, and admin whitelist are implemented in the serverless bot engine.
---

## Trade interval enforcement
Vercel Cron minimum is 1 minute (schedule `* * * * *`). To support longer intervals:
- `bot_config.last_trade_at` (timestamp) is written at the START of each cycle to claim the tick.
- `runSingleCycle()` checks `(now - lastTradeAt) / 1000 < tradeIntervalSeconds` and returns false early if not enough time has passed.
- Setting interval to e.g. 300 s means the bot trades every ~5 minutes despite cron firing every minute.

**Why:** Vercel does not support cron schedules finer or coarser than what cron syntax allows; interval logic must live in application code.

**How to apply:** Any change to cycle timing must go through the `lastTradeAt` / `tradeIntervalSeconds` mechanism; do not change the cron schedule in vercel.json.

## HODL gate threshold
`HODL_MIN_AMOUNT = 10` in `api/_lib/chain.ts`.
`checkHodlGate` computes `minBalance = BigInt(10) * BigInt(10) ** BigInt(decimals)`.

## Wallet whitelist
- Table: `whitelisted_wallets` (`id`, `address` unique, `label`, `added_at`).
- Addresses in this table bypass HODL gate in both `startBot()` and `runSingleCycle()`.
- `getWhitelistedAddresses()` in botEngine fetches a `Set<string>` of lowercased addresses.
- `isWalletEligible()` short-circuits to `eligible=true` for whitelisted addresses without hitting the chain.
