import type { VercelRequest, VercelResponse } from "@vercel/node";
import { startBot } from "../_lib/botEngine.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const status = await startBot();
    res.json(status);
  } catch (err: any) {
    const status = await import("../_lib/botEngine.js").then((m) =>
      m.getBotStatus(),
    );
    res.status(400).json({ error: err.message ?? "Failed to start bot", ...status });
  }
}
