import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getBotStatus } from "../_lib/botEngine.js";

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  try {
    const status = await getBotStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message ?? "Internal server error" });
  }
}
