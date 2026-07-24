import { Router } from "express";
import { db } from "@workspace/db";
import { transactionsTable, tokensTable, walletsTable, botConfigTable } from "@workspace/db";
import { eq, sql, and, gte } from "drizzle-orm";

const router = Router();

// GET /stats/summary
router.get("/stats/summary", async (req, res) => {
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
});

// GET /stats/chart
router.get("/stats/chart", async (req, res) => {
  const hours = Math.min(parseInt(String(req.query.hours ?? "24")), 168);
  const tokenId = req.query.tokenId
    ? parseInt(String(req.query.tokenId))
    : undefined;

  const since = new Date(Date.now() - hours * 60 * 60 * 1000);

  // Group by hour
  let baseQuery;
  if (tokenId && !isNaN(tokenId)) {
    baseQuery = db
      .select({
        bucket: sql<string>`date_trunc('hour', ${transactionsTable.createdAt})::text`,
        volumeUsd: sql<string>`coalesce(sum(cast(${transactionsTable.volumeUsd} as numeric)), 0)::text`,
        tradeCount: sql<number>`count(*)::int`,
      })
      .from(transactionsTable)
      .where(
        and(
          gte(transactionsTable.createdAt, since),
          eq(transactionsTable.tokenId, tokenId),
        ),
      )
      .groupBy(sql`date_trunc('hour', ${transactionsTable.createdAt})`)
      .orderBy(sql`date_trunc('hour', ${transactionsTable.createdAt})`);
  } else {
    baseQuery = db
      .select({
        bucket: sql<string>`date_trunc('hour', ${transactionsTable.createdAt})::text`,
        volumeUsd: sql<string>`coalesce(sum(cast(${transactionsTable.volumeUsd} as numeric)), 0)::text`,
        tradeCount: sql<number>`count(*)::int`,
      })
      .from(transactionsTable)
      .where(gte(transactionsTable.createdAt, since))
      .groupBy(sql`date_trunc('hour', ${transactionsTable.createdAt})`)
      .orderBy(sql`date_trunc('hour', ${transactionsTable.createdAt})`);
  }

  const rows = await baseQuery;

  res.json(
    rows.map((r) => ({
      timestamp: r.bucket,
      volumeUsd: r.volumeUsd,
      tradeCount: r.tradeCount,
    })),
  );
});

export default router;
