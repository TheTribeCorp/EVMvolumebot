import { Router } from "express";
import { ethers } from "ethers";
import { db } from "@workspace/db";
import { walletsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { LADY_CHAIN, CONTRACTS, HODL_TOKEN, ERC20_ABI, checkHodlGate } from "../lib/chain.js";

const router = Router();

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

// GET /wallets
router.get("/wallets", async (req, res) => {
  const wallets = await db
    .select()
    .from(walletsTable)
    .orderBy(walletsTable.createdAt);
  res.json(wallets.map(formatWallet));
});

// POST /wallets
router.post("/wallets", async (req, res) => {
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
    .values({
      address: walletAddress,
      privateKey,
      label: label ?? null,
    })
    .returning();

  res.status(201).json(formatWallet(wallet));
});

// DELETE /wallets/:id
router.delete("/wallets/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  await db.delete(walletsTable).where(eq(walletsTable.id, id));
  res.json({ success: true });
});

// GET /wallets/:id/balance
router.get("/wallets/:id/balance", async (req, res) => {
  const id = parseInt(req.params.id);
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
  } catch (err: any) {
    req.log.error({ err }, "Failed to fetch balance");
    res.json({
      address: wallet.address,
      ladyBalance: "0",
      nativeBalance: "0",
      hodlBalance: "0",
      hodlGated: false,
    });
  }
});

export default router;
