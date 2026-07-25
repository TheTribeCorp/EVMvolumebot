import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ethers } from "ethers";
import { db, walletsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { LADY_CHAIN, checkHodlGate } from "../../_lib/chain.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const id = parseInt(String(req.query.id));
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [wallet] = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.id, id));

  if (!wallet) {
    res.status(404).json({ error: "Wallet not found" });
    return;
  }

  try {
    const provider = new ethers.JsonRpcProvider(LADY_CHAIN.rpcUrl);
    const [nativeBalance, hodlResult] = await Promise.all([
      provider.getBalance(wallet.address),
      checkHodlGate(wallet.address, provider),
    ]);

    res.json({
      address: wallet.address,
      ladyBalance: ethers.formatEther(nativeBalance),
      nativeBalance: ethers.formatEther(nativeBalance),
      hodlBalance: hodlResult.hodlBalance,
      hodlGated: hodlResult.hodlGated,
    });
  } catch {
    res.json({
      address: wallet.address,
      ladyBalance: "0",
      nativeBalance: "0",
      hodlBalance: "0",
      hodlGated: false,
    });
  }
}
