import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, walletsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function formatWallet(w: typeof walletsTable.$inferSelect) {
  return {
    id: w.id,
    address: w.address,
    label: w.label,
    active: w.active,
    totalTradesExecuted: w.totalTradesExecuted,
    createdAt: w.createdAt.toISOString(),
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const id = parseInt(String(req.query.id));
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  if (req.method === "PATCH") {
    const { active, label } = req.body;

    const [updated] = await db
      .update(walletsTable)
      .set({
        ...(active !== undefined && { active: Boolean(active) }),
        ...(label !== undefined && { label }),
      })
      .where(eq(walletsTable.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Wallet not found" });
      return;
    }

    res.json(formatWallet(updated));
    return;
  }

  if (req.method === "DELETE") {
    await db.delete(walletsTable).where(eq(walletsTable.id, id));
    res.json({ success: true });
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
}
