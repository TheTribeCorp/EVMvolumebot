import { Router } from "express";
import { db } from "@workspace/db";
import { transactionsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

const router = Router();

function formatTx(t: typeof transactionsTable.$inferSelect) {
  return {
    ...t,
    createdAt: t.createdAt.toISOString(),
  };
}

// GET /transactions
router.get("/transactions", async (req, res) => {
  const limit = Math.min(parseInt(String(req.query.limit ?? "50")), 200);
  const tokenId = req.query.tokenId
    ? parseInt(String(req.query.tokenId))
    : undefined;

  let query = db
    .select()
    .from(transactionsTable)
    .orderBy(desc(transactionsTable.createdAt))
    .limit(limit);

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

  const txs = await query;
  res.json(txs.map(formatTx));
});

export default router;
