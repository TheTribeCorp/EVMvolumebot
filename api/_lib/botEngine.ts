/**
 * Serverless-compatible bot engine.
 *
 * State is persisted in the database (botConfigTable) instead of memory.
 * The Vercel Cron job calls /api/bot/tick every minute; each invocation
 * runs one buy+sell cycle if running=true.
 */

import { ethers } from "ethers";
import { db } from "@workspace/db";
import {
  botConfigTable,
  tokensTable,
  walletsTable,
  transactionsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  LADY_CHAIN,
  CONTRACTS,
  HODL_TOKEN,
  V2_ROUTER_ABI,
  ERC20_ABI,
  getRouterAddress,
  checkHodlGate,
} from "./chain.js";

// ── Status helpers ────────────────────────────────────────────────────────────

export async function getBotStatus() {
  const [config] = await db.select().from(botConfigTable).limit(1);
  if (!config) {
    return {
      running: false,
      startedAt: null,
      activeSessions: 0,
      totalTradesThisSession: 0,
      errorMessage: null,
      hodlUngatedWallets: [],
    };
  }
  return {
    running: config.running,
    startedAt: config.startedAt ? config.startedAt.toISOString() : null,
    activeSessions: 0,
    totalTradesThisSession: config.totalTradesThisSession,
    errorMessage: config.lastErrorMessage,
    hodlUngatedWallets: [],
  };
}

// ── Start bot ────────────────────────────────────────────────────────────────

export async function startBot(): Promise<ReturnType<typeof getBotStatus>> {
  let [config] = await db.select().from(botConfigTable).limit(1);
  if (!config) {
    [config] = await db.insert(botConfigTable).values({}).returning();
  }

  if (config.running) {
    return getBotStatus();
  }

  // Validate tokens
  const tokens = await db
    .select()
    .from(tokensTable)
    .where(eq(tokensTable.active, true));
  if (tokens.length === 0) {
    await db
      .update(botConfigTable)
      .set({ lastErrorMessage: "No active tokens configured." })
      .where(eq(botConfigTable.id, config.id));
    throw new Error("No active tokens configured.");
  }

  // Validate wallets
  const wallets = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.active, true));
  if (wallets.length === 0) {
    await db
      .update(botConfigTable)
      .set({ lastErrorMessage: "No active wallets configured." })
      .where(eq(botConfigTable.id, config.id));
    throw new Error("No active wallets configured.");
  }

  // HODL gate: at least one wallet must hold ≥ 1 HODL
  const provider = new ethers.JsonRpcProvider(LADY_CHAIN.rpcUrl);
  const gateResults = await Promise.all(
    wallets.map((w) =>
      checkHodlGate(w.address, provider).then((r) => ({
        ...r,
        address: w.address,
      })),
    ),
  );
  const gatedWallets = gateResults.filter((r) => r.hodlGated);

  if (gatedWallets.length === 0) {
    const msg =
      `No wallets hold the required HODL token (≥ 1 HODL). ` +
      `Purchase at least 1 HODL (CA: ${HODL_TOKEN}) for each wallet before running volume.`;
    await db
      .update(botConfigTable)
      .set({ lastErrorMessage: msg })
      .where(eq(botConfigTable.id, config.id));
    throw new Error(msg);
  }

  await db
    .update(botConfigTable)
    .set({
      running: true,
      startedAt: new Date(),
      totalTradesThisSession: 0,
      lastErrorMessage: null,
      updatedAt: new Date(),
    })
    .where(eq(botConfigTable.id, config.id));

  return getBotStatus();
}

// ── Stop bot ─────────────────────────────────────────────────────────────────

export async function stopBot(): Promise<ReturnType<typeof getBotStatus>> {
  const [config] = await db.select().from(botConfigTable).limit(1);
  if (!config || !config.running) {
    return getBotStatus();
  }

  await db
    .update(botConfigTable)
    .set({ running: false, updatedAt: new Date() })
    .where(eq(botConfigTable.id, config.id));

  return getBotStatus();
}

// ── Single trade cycle ────────────────────────────────────────────────────────

/**
 * Runs one buy+sell cycle. Called by the Vercel Cron tick handler.
 * Returns true if a cycle was executed, false if skipped.
 */
export async function runSingleCycle(): Promise<boolean> {
  const [config] = await db.select().from(botConfigTable).limit(1);
  if (!config || !config.running) return false;

  const tokens = await db
    .select()
    .from(tokensTable)
    .where(eq(tokensTable.active, true));

  const wallets = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.active, true));

  if (tokens.length === 0 || wallets.length === 0) return false;

  const provider = new ethers.JsonRpcProvider(LADY_CHAIN.rpcUrl);
  const routerAddress = getRouterAddress(config.routerVersion);

  // HODL gate check
  const hodlChecks = await Promise.all(
    wallets.map((w) =>
      checkHodlGate(w.address, provider).then((r) => ({
        ...r,
        wallet: w,
      })),
    ),
  );
  const eligibleWallets = hodlChecks
    .filter((r) => r.hodlGated)
    .map((r) => r.wallet);

  if (eligibleWallets.length === 0) return false;

  // Pick random token and wallet
  const token = tokens[Math.floor(Math.random() * tokens.length)];
  const walletRow =
    eligibleWallets[Math.floor(Math.random() * eligibleWallets.length)];

  const signer = new ethers.Wallet(walletRow.privateKey, provider);
  const router = new ethers.Contract(routerAddress, V2_ROUTER_ABI, signer);
  const tokenContract = new ethers.Contract(token.address, ERC20_ABI, signer);

  // Random trade amount
  const min = parseFloat(config.minTradeAmount);
  const max = parseFloat(config.maxTradeAmount);
  const amount = min + Math.random() * (max - min);
  const amountWei = ethers.parseEther(amount.toFixed(6));

  const deadline = () => Math.floor(Date.now() / 1000) + 300;
  const path = [CONTRACTS.wlady, token.address];
  const reversePath = [token.address, CONTRACTS.wlady];

  let tradesCompleted = 0;

  // ── BUY: LADY → Token ──────────────────────────────────────────────────────
  // Insert pending record first; capture its ID for safe targeted updates.
  const [buyRecord] = await db
    .insert(transactionsTable)
    .values({
      txHash: "pending",
      tokenId: token.id,
      tokenAddress: token.address,
      tokenSymbol: token.symbol,
      walletAddress: walletRow.address,
      type: "buy",
      amountIn: ethers.formatEther(amountWei),
      amountOut: "0",
      volumeUsd: null,
      status: "pending",
      errorMessage: null,
    })
    .returning();

  try {
    const buyTx = await (
      router as any
    ).swapExactETHForTokensSupportingFeeOnTransferTokens(
      0n,
      path,
      signer.address,
      deadline(),
      { value: amountWei },
    );

    const buyReceipt = await buyTx.wait(1);

    if (buyReceipt?.status === 1) {
      const balanceAfter = (await (tokenContract as any).balanceOf(
        signer.address,
      )) as bigint;
      const receivedFormatted = ethers.formatUnits(
        balanceAfter,
        token.decimals,
      );

      await db
        .update(transactionsTable)
        .set({ txHash: buyTx.hash, amountOut: receivedFormatted, status: "confirmed" })
        .where(eq(transactionsTable.id, buyRecord.id));

      tradesCompleted++;

      // ── SELL: Token → LADY ──────────────────────────────────────────────
      const tokenBalance = (await (tokenContract as any).balanceOf(
        signer.address,
      )) as bigint;

      if (tokenBalance > 0n) {
        const allowance = (await (tokenContract as any).allowance(
          signer.address,
          routerAddress,
        )) as bigint;
        if (allowance < tokenBalance) {
          const approveTx = await (tokenContract as any).approve(
            routerAddress,
            ethers.MaxUint256,
          );
          await approveTx.wait();
        }

        const nativeBalanceBefore = await provider.getBalance(signer.address);

        const [sellRecord] = await db
          .insert(transactionsTable)
          .values({
            txHash: "pending",
            tokenId: token.id,
            tokenAddress: token.address,
            tokenSymbol: token.symbol,
            walletAddress: walletRow.address,
            type: "sell",
            amountIn: ethers.formatUnits(tokenBalance, token.decimals),
            amountOut: "0",
            volumeUsd: null,
            status: "pending",
            errorMessage: null,
          })
          .returning();

        try {
          const sellTx = await (
            router as any
          ).swapExactTokensForETHSupportingFeeOnTransferTokens(
            tokenBalance,
            0n,
            reversePath,
            signer.address,
            deadline(),
          );

          const sellReceipt = await sellTx.wait(1);

          if (sellReceipt?.status === 1) {
            const nativeBalanceAfter = await provider.getBalance(
              signer.address,
            );
            const sellOut = ethers.formatEther(
              nativeBalanceAfter > nativeBalanceBefore
                ? nativeBalanceAfter - nativeBalanceBefore
                : 0n,
            );

            await db
              .update(transactionsTable)
              .set({ txHash: sellTx.hash, amountOut: sellOut, status: "confirmed" })
              .where(eq(transactionsTable.id, sellRecord.id));

            tradesCompleted++;

            // Update token stats
            const prevVolume = parseFloat(token.totalVolumeGenerated || "0");
            const cycleVolume = amount + parseFloat(sellOut);
            const tokenBalanceFormatted = ethers.formatUnits(
              tokenBalance,
              token.decimals,
            );
            const impliedPrice =
              parseFloat(sellOut) > 0 && parseFloat(tokenBalanceFormatted) > 0
                ? (
                    parseFloat(sellOut) / parseFloat(tokenBalanceFormatted)
                  ).toFixed(10)
                : token.lastPrice;

            await db
              .update(tokensTable)
              .set({
                totalVolumeGenerated: (prevVolume + cycleVolume).toFixed(6),
                totalTrades: (token.totalTrades || 0) + 2,
                lastPrice: impliedPrice,
              })
              .where(eq(tokensTable.id, token.id));

            await db
              .update(walletsTable)
              .set({
                totalTradesExecuted:
                  (walletRow.totalTradesExecuted || 0) + 2,
              })
              .where(eq(walletsTable.id, walletRow.id));
          } else {
            await db
              .update(transactionsTable)
              .set({ txHash: sellTx.hash, status: "failed" })
              .where(eq(transactionsTable.id, sellRecord.id));
          }
        } catch (sellErr: any) {
          await db
            .update(transactionsTable)
            .set({
              txHash: "error",
              status: "failed",
              errorMessage: (
                sellErr.shortMessage ??
                sellErr.message ??
                "Unknown sell error"
              ).substring(0, 500),
            })
            .where(eq(transactionsTable.id, sellRecord.id));
        }
      }
    } else {
      await db
        .update(transactionsTable)
        .set({ txHash: buyTx.hash, status: "failed" })
        .where(eq(transactionsTable.id, buyRecord.id));
    }
  } catch (buyErr: any) {
    await db
      .update(transactionsTable)
      .set({
        txHash: "error",
        status: "failed",
        errorMessage: (
          buyErr.shortMessage ??
          buyErr.message ??
          "Unknown buy error"
        ).substring(0, 500),
      })
      .where(eq(transactionsTable.id, buyRecord.id));
  }

  // Increment session trade counter
  if (tradesCompleted > 0) {
    await db
      .update(botConfigTable)
      .set({
        totalTradesThisSession:
          config.totalTradesThisSession + tradesCompleted,
      })
      .where(eq(botConfigTable.id, config.id));
  }

  return tradesCompleted > 0;
}
