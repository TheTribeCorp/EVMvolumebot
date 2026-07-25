import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, botConfigTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function formatConfig(config: typeof botConfigTable.$inferSelect) {
  return {
    id: config.id,
    ladyBudgetPerCycle: config.ladyBudgetPerCycle,
    minTradeAmount: config.minTradeAmount,
    maxTradeAmount: config.maxTradeAmount,
    tradeIntervalSeconds: config.tradeIntervalSeconds,
    slippageTolerance: config.slippageTolerance,
    marketCapTarget: config.marketCapTarget,
    volumeTarget: config.volumeTarget,
    routerVersion: config.routerVersion,
    updatedAt: config.updatedAt.toISOString(),
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === "GET") {
    let [config] = await db.select().from(botConfigTable).limit(1);
    if (!config) {
      [config] = await db.insert(botConfigTable).values({}).returning();
    }
    res.json(formatConfig(config));
    return;
  }

  if (req.method === "PUT") {
    const {
      ladyBudgetPerCycle,
      minTradeAmount,
      maxTradeAmount,
      tradeIntervalSeconds,
      slippageTolerance,
      marketCapTarget,
      volumeTarget,
      routerVersion,
    } = req.body;

    let [existing] = await db.select().from(botConfigTable).limit(1);
    if (!existing) {
      [existing] = await db.insert(botConfigTable).values({}).returning();
    }

    const [updated] = await db
      .update(botConfigTable)
      .set({
        ...(ladyBudgetPerCycle !== undefined && { ladyBudgetPerCycle }),
        ...(minTradeAmount !== undefined && { minTradeAmount }),
        ...(maxTradeAmount !== undefined && { maxTradeAmount }),
        ...(tradeIntervalSeconds !== undefined && {
          tradeIntervalSeconds: Number(tradeIntervalSeconds),
        }),
        ...(slippageTolerance !== undefined && {
          slippageTolerance: Number(slippageTolerance),
        }),
        ...(marketCapTarget !== undefined && { marketCapTarget }),
        ...(volumeTarget !== undefined && { volumeTarget }),
        ...(routerVersion !== undefined && { routerVersion }),
        updatedAt: new Date(),
      })
      .where(eq(botConfigTable.id, existing.id))
      .returning();

    res.json(formatConfig(updated));
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
}
