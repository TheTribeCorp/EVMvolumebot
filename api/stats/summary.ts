import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, transactionsTable, tokensTable, walletsTable, botConfigTable } from "@workspace/db";
import { eq, sql, gte } from "drizzle-orm";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [allStats] = await db
    .select({
      total: sql<string>`coalesce(sum(cast(${transactionsTable.volumeUsd} as numeric)), 0)::text`,
      count: sql<number>`count(*)::int`,
      confirmed: sql<number>`count(*) filter (where ${transactionsTable.status} = 'confirmed')::int`,
      failed: sql<number>`count(*) filter (where ${transactionsTable.status} = 'failed')::int`,
    })
    .from(transactionsTable);

  const [dayStats] = await db
    .select({
      volume: sql<string>`coalesce(sum(cast(${transactionsTable.volumeUsd} as numeric)), 0)::text`,
      count: sql<number>`count(*)::int`,
    })
    .from(transactionsTable)
    .where(gte(transactionsTable.createdAt, oneDayAgo));

  const [activeTokensRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tokensTable)
    .where(eq(tokensTable.active, true));

  const [activeWalletsRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(walletsTable)
    .where(eq(walletsTable.active, true));

  const [config] = await db.select().from(botConfigTable).limit(1);

  res.json({
    totalVolumeUsd: allStats?.total ?? "0",
    totalTrades: allStats?.count ?? 0,
    successfulTrades: allStats?.confirmed ?? 0,
    failedTrades: allStats?.failed ?? 0,
    activeTokens: activeTokensRow?.count ?? 0,
    activeWallets: activeWalletsRow?.count ?? 0,
    volume24hUsd: dayStats?.volume ?? "0",
    trades24h: dayStats?.count ?? 0,
    estimatedMarketCapUsd: config?.marketCapTarget ?? null,
  });
}
