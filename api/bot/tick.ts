/**
 * Vercel Cron handler — fires every minute (configured in vercel.json).
 * Runs one buy+sell cycle when the bot is enabled in the database.
 *
 * Vercel Pro plan required for cron jobs and the 60-second function timeout
 * needed for blockchain transactions.
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { runSingleCycle } from "../_lib/botEngine.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Vercel Cron sends a GET with an Authorization header bearing the
  // CRON_SECRET. Reject any other callers.
  const authHeader = req.headers.authorization;
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const executed = await runSingleCycle();
    res.json({ executed });
  } catch (err: any) {
    console.error("[bot/tick] cycle error:", err);
    // Return 200 so Vercel Cron doesn't exponentially retry
    res.json({ executed: false, error: err.message });
  }
}
