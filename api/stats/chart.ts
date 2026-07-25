import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, transactionsTable } from "@workspace/db";
import { eq, sql, and, gte } from "drizzle-orm";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const hours = Math.min(parseInt(String(req.query.hours ?? "24")), 168);
  const tokenId = req.query.tokenId
    ? parseInt(String(req.query.tokenId))
    : undefined;

  const since = new Date(Date.now() - hours * 60 * 60 * 1000);

  const whereClause =
    tokenId && !isNaN(tokenId)
      ? and(
          gte(transactionsTable.createdAt, since),
          eq(transactionsTable.tokenId, tokenId),
        )
      : gte(transactionsTable.createdAt, since);

  const rows = await db
    .select({
      bucket: sql<string>`date_trunc('hour', ${transactionsTable.createdAt})::text`,
      volumeUsd: sql<string>`coalesce(sum(cast(${transactionsTable.volumeUsd} as numeric)), 0)::text`,
      tradeCount: sql<number>`count(*)::int`,
    })
    .from(transactionsTable)
    .where(whereClause)
    .groupBy(sql`date_trunc('hour', ${transactionsTable.createdAt})`)
    .orderBy(sql`date_trunc('hour', ${transactionsTable.createdAt})`);

  res.json(
    rows.map((r) => ({
      timestamp: r.bucket,
      volumeUsd: r.volumeUsd,
      tradeCount: r.tradeCount,
    })),
  );
}
