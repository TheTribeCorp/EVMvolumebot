import type { VercelRequest, VercelResponse } from "@vercel/node";
import { stopBot } from "../_lib/botEngine.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const status = await stopBot();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message ?? "Internal server error" });
  }
}
