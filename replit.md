# LadyChain Volume Bot

A crypto volume bot dashboard for the LadyChain DEX. Manages wallets, tokens, and automated buy/sell cycles on LadyChain's Uniswap V2-compatible DEX.

## Run & Operate

### Local development
- `pnpm --filter @workspace/volume-bot run dev` — run the React dashboard (Vite dev server)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes to the database

### Required environment variables
- `DATABASE_URL` — Neon (or compatible serverless Postgres) connection string

## Vercel Deployment

This project is configured for Vercel. The build outputs the Vite SPA as static files and deploys Express-equivalent logic as Vercel Serverless Functions under `/api`.

### One-time setup steps

1. **Push to GitHub** and connect the repo to Vercel
2. **Provision a Neon database**:
   - Create a project at [neon.tech](https://neon.tech) (or use the Vercel Postgres integration)
   - Copy the connection string (pooled endpoint recommended)
3. **Set environment variables** in Vercel project settings:
   - `DATABASE_URL` — your Neon connection string
   - `CRON_SECRET` — any random secret (protects the `/api/bot/tick` cron endpoint)
4. **Push the schema** to the database before first deploy:
   ```bash
   DATABASE_URL="<your-neon-url>" pnpm --filter @workspace/db run push
   ```
5. **Deploy** — Vercel auto-detects `vercel.json` and builds the project

### How the bot works on Vercel

Because Vercel functions are stateless, the bot engine uses **Vercel Cron Jobs** instead of `setInterval`:

- `/api/bot/tick` fires every minute (configured in `vercel.json`)
- Bot on/off state and trade counters are stored in the `bot_config` database row
- Start/stop toggle the `running` flag; the cron skips cycles when `running = false`
- A **Vercel Pro** plan is required for Cron Jobs and the 60-second function timeout needed for blockchain confirmations

### vercel.json summary
| Setting | Value |
|---|---|
| Build command | `pnpm --filter @workspace/volume-bot run build` |
| Output directory | `artifacts/volume-bot/dist` |
| Cron | `* * * * *` → `/api/bot/tick` |
| Function timeout | 60 seconds |

## Stack

- pnpm workspaces, Node.js, TypeScript 5.9
- Frontend: React 19 + Vite + Tailwind CSS v4 + shadcn/ui
- Database: PostgreSQL (Neon serverless) + Drizzle ORM
- API: Vercel Serverless Functions (Node.js runtime)
- Blockchain: ethers v6, LadyChain (chainId 589), Uniswap V2 router

## Where things live

| Path | Purpose |
|---|---|
| `artifacts/volume-bot/` | React/Vite dashboard |
| `api/` | Vercel serverless API routes |
| `api/_lib/botEngine.ts` | Serverless bot cycle logic |
| `api/_lib/chain.ts` | LadyChain constants & HODL gate |
| `lib/db/` | Drizzle schema + Neon client |
| `lib/api-spec/openapi.yaml` | OpenAPI spec (source of truth) |
| `lib/api-client-react/` | React Query hooks (generated from spec) |

## Architecture decisions

- **Stateless bot engine**: Bot state (running, startedAt, trade count) is stored in `bot_config` DB row instead of memory so serverless functions can read/write it across invocations.
- **Vercel Cron for scheduling**: Replaces `setInterval` — fires `/api/bot/tick` every minute; tick is a no-op when `running = false`.
- **Neon serverless driver**: `@neondatabase/serverless` with `drizzle-orm/neon-http` uses HTTP transport, avoiding TCP connection-pool exhaustion in serverless environments.
- **HODL gate**: Wallets must hold ≥ 1 HODL token (`0xAa3fA02cF04A97343131E875081fd62aBD9B6515`) to execute trades.
- **Fee-on-transfer swaps**: Both buy and sell use the `SupportingFeeOnTransferTokens` router variants to handle tokens with transfer taxes.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Vercel free (Hobby) plan has a 10-second function timeout — blockchain confirmations typically need more. **Vercel Pro is required** for the 60-second timeout set in `vercel.json`.
- `pnpm --filter @workspace/db run push` must be re-run whenever `lib/db/src/schema/bot.ts` changes (added `running`, `startedAt`, `totalTradesThisSession`, `lastErrorMessage` columns to `bot_config`).
- The `CRON_SECRET` env var protects `/api/bot/tick` from public calls. Set it in Vercel project settings.
