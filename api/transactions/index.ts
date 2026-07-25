import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, transactionsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

function formatTx(t: typeof transactionsTable.$inferSelect) {
  return { ...t, createdAt: t.createdAt.toISOString() };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const limit = Math.min(parseInt(String(req.query.limit ?? "50")), 200);
  const tokenId = req.query.tokenId
    ? parseInt(String(req.query.tokenId))
    : undefined;

  if (tokenId && !isNaN(tokenId)) {
    const txs = await db
      .select()
      .from(transactionsTable)
      .where(eq(transactionsTable.tokenId, tokenId))
      .orderBy(desc(transactionsTable.createdAt))
      .limit(limit);
    res.json(txs.map(formatTx));
    return;
  }

  const txs = await db
    .select()
    .from(transactionsTable)
    .orderBy(desc(transactionsTable.createdAt))
    .limit(limit);
  res.json(txs.map(formatTx));
}
