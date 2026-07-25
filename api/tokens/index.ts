import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, tokensTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function formatToken(t: typeof tokensTable.$inferSelect) {
  return { ...t, createdAt: t.createdAt.toISOString() };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === "GET") {
    const tokens = await db
      .select()
      .from(tokensTable)
      .orderBy(tokensTable.createdAt);
    res.json(tokens.map(formatToken));
    return;
  }

  if (req.method === "POST") {
    const { address, symbol, name, decimals = 18 } = req.body;

    if (!address || !symbol || !name) {
      res.status(400).json({ error: "address, symbol, and name are required" });
      return;
    }

    const [existing] = await db
      .select()
      .from(tokensTable)
      .where(eq(tokensTable.address, address.toLowerCase()));

    if (existing) {
      res.status(409).json({ error: "Token already exists" });
      return;
    }

    const [token] = await db
      .insert(tokensTable)
      .values({
        address: address.toLowerCase(),
        symbol,
        name,
        decimals: Number(decimals),
      })
      .returning();

    res.status(201).json(formatToken(token));
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
}
