import { Router } from "express";
import { db } from "@workspace/db";
import { botConfigTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getBotState, startBot, stopBot } from "../lib/botEngine.js";

const router = Router();

// GET /bot/status
router.get("/bot/status", async (req, res) => {
  res.json(getBotState());
});

// POST /bot/start
router.post("/bot/start", async (req, res) => {
  try {
    await startBot();
  } catch (err: any) {
    // Return status even on error — it includes the error message
  }
  res.json(getBotState());
});

// POST /bot/stop
router.post("/bot/stop", async (req, res) => {
  await stopBot();
  res.json(getBotState());
});

// GET /bot/config
router.get("/bot/config", async (req, res) => {
  let [config] = await db.select().from(botConfigTable).limit(1);

  // Auto-create default config if none exists
  if (!config) {
    [config] = await db.insert(botConfigTable).values({}).returning();
  }

  res.json({
    ...config,
    updatedAt: config.updatedAt.toISOString(),
  });
});

// PUT /bot/config
router.put("/bot/config", async (req, res) => {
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
    const [created] = await db.insert(botConfigTable).values({}).returning();
    existing = created;
  }

  const [updated] = await db
    .update(botConfigTable)
    .set({
      ...(ladyBudgetPerCycle !== undefined && { ladyBudgetPerCycle }),
      ...(minTradeAmount !== undefined && { minTradeAmount }),
      ...(maxTradeAmount !== undefined && { maxTradeAmount }),
      ...(tradeIntervalSeconds !== undefined && { tradeIntervalSeconds }),
      ...(slippageTolerance !== undefined && { slippageTolerance }),
      ...(marketCapTarget !== undefined && { marketCapTarget }),
      ...(volumeTarget !== undefined && { volumeTarget }),
      ...(routerVersion !== undefined && { routerVersion }),
      updatedAt: new Date(),
    })
    .where(eq(botConfigTable.id, existing.id))
    .returning();

  res.json({
    ...updated,
    updatedAt: updated.updatedAt.toISOString(),
  });
});

export default router;
