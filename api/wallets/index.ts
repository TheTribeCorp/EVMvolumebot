import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ethers } from "ethers";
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
    // never expose privateKey
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === "GET") {
    const wallets = await db
      .select()
      .from(walletsTable)
      .orderBy(walletsTable.createdAt);
    res.json(wallets.map(formatWallet));
    return;
  }

  if (req.method === "POST") {
    const { privateKey, label } = req.body;

    if (!privateKey) {
      res.status(400).json({ error: "privateKey is required" });
      return;
    }

    let walletAddress: string;
    try {
      const wallet = new ethers.Wallet(privateKey);
      walletAddress = wallet.address;
    } catch {
      res.status(400).json({ error: "Invalid private key" });
      return;
    }

    const [existing] = await db
      .select()
      .from(walletsTable)
      .where(eq(walletsTable.address, walletAddress));

    if (existing) {
      res.status(409).json({ error: "Wallet already exists" });
      return;
    }

    const [wallet] = await db
      .insert(walletsTable)
      .values({ address: walletAddress, privateKey, label })
      .returning();

    res.status(201).json(formatWallet(wallet));
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
}
