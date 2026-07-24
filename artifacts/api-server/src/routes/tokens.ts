import { Router } from "express";
import { db } from "@workspace/db";
import { tokensTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

function formatToken(t: typeof tokensTable.$inferSelect) {
  return {
    ...t,
    createdAt: t.createdAt.toISOString(),
  };
}

// GET /tokens
router.get("/tokens", async (req, res) => {
  const tokens = await db
    .select()
    .from(tokensTable)
    .orderBy(tokensTable.createdAt);
  res.json(tokens.map(formatToken));
});

// POST /tokens
router.post("/tokens", async (req, res) => {
  const { address, symbol, name, decimals = 18 } = req.body;

  if (!address || !symbol || !name) {
    res.status(400).json({ error: "address, symbol, and name are required" });
    return;
  }

  // Check duplicate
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
});

// PATCH /tokens/:id
router.patch("/tokens/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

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
});

// DELETE /tokens/:id
router.delete("/tokens/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  await db.delete(tokensTable).where(eq(tokensTable.id, id));
  res.json({ success: true });
});

export default router;
