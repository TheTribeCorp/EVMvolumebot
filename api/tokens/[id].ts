import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, tokensTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function formatToken(t: typeof tokensTable.$inferSelect) {
  return { ...t, createdAt: t.createdAt.toISOString() };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const id = parseInt(String(req.query.id));
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  if (req.method === "PATCH") {
    const { active, symbol, name } = req.body;

    const [updated] = await db
      .update(tokensTable)
      .set({
        ...(active !== undefined && { active: Boolean(active) }),
        ...(symbol !== undefined && { symbol }),
        ...(name !== undefined && { name }),
      })
      .where(eq(tokensTable.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Token not found" });
      return;
    }

    res.json(formatToken(updated));
    return;
  }

  if (req.method === "DELETE") {
    await db.delete(tokensTable).where(eq(tokensTable.id, id));
    res.json({ success: true });
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
}
