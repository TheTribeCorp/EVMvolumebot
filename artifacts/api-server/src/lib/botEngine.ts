import { ethers } from "ethers";
import { db } from "@workspace/db";
import {
  botConfigTable,
  tokensTable,
  walletsTable,
  transactionsTable,
} from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { logger } from "./logger.js";
import { LADY_CHAIN, CONTRACTS, V2_ROUTER_ABI, ERC20_ABI, getRouterAddress } from "./chain.js";

interface BotState {
  running: boolean;
  startedAt: Date | null;
  activeSessions: number;
  totalTradesThisSession: number;
  errorMessage: string | null;
  intervalHandle: ReturnType<typeof setInterval> | null;
}

const state: BotState = {
  running: false,
  startedAt: null,
  activeSessions: 0,
  totalTradesThisSession: 0,
  errorMessage: null,
  intervalHandle: null,
};

export function getBotState() {
  return {
    running: state.running,
    startedAt: state.startedAt ? state.startedAt.toISOString() : null,
    activeSessions: state.activeSessions,
    totalTradesThisSession: state.totalTradesThisSession,
    errorMessage: state.errorMessage,
  };
}

export async function startBot(): Promise<void> {
  if (state.running) return;

  const [config] = await db.select().from(botConfigTable).limit(1);
  if (!config) {
    state.errorMessage = "No bot config found. Please configure the bot first.";
    throw new Error(state.errorMessage);
  }

  const tokens = await db
    .select()
    .from(tokensTable)
    .where(eq(tokensTable.active, true));

  if (tokens.length === 0) {
    state.errorMessage = "No active tokens configured.";
    throw new Error(state.errorMessage);
  }

  const wallets = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.active, true));

  if (wallets.length === 0) {
    state.errorMessage = "No active wallets configured.";
    throw new Error(state.errorMessage);
  }

  state.running = true;
  state.startedAt = new Date();
  state.totalTradesThisSession = 0;
  state.errorMessage = null;

  logger.info({ tokens: tokens.length, wallets: wallets.length }, "Bot started");

  // Run immediately, then on interval
  runCycle().catch((err) => {
    logger.error({ err }, "Bot cycle error");
  });

  state.intervalHandle = setInterval(() => {
    runCycle().catch((err) => {
      logger.error({ err }, "Bot cycle error");
    });
  }, config.tradeIntervalSeconds * 1000);
}

export async function stopBot(): Promise<void> {
  if (!state.running) return;

  if (state.intervalHandle) {
    clearInterval(state.intervalHandle);
    state.intervalHandle = null;
  }

  state.running = false;
  logger.info({ trades: state.totalTradesThisSession }, "Bot stopped");
}

async function runCycle(): Promise<void> {
  if (!state.running) return;

  const [config] = await db.select().from(botConfigTable).limit(1);
  if (!config) return;

  const tokens = await db
    .select()
    .from(tokensTable)
    .where(eq(tokensTable.active, true));

  const wallets = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.active, true));

  if (tokens.length === 0 || wallets.length === 0) return;

  const provider = new ethers.JsonRpcProvider(LADY_CHAIN.rpcUrl);
  const routerAddress = getRouterAddress(config.routerVersion);

  // Pick a random token and wallet for this cycle
  const token = tokens[Math.floor(Math.random() * tokens.length)];
  const walletRow = wallets[Math.floor(Math.random() * wallets.length)];

  const signer = new ethers.Wallet(walletRow.privateKey, provider);
  const router = new ethers.Contract(routerAddress, V2_ROUTER_ABI, signer);
  const tokenContract = new ethers.Contract(token.address, ERC20_ABI, signer);

  // Random trade amount between min and max
  const min = parseFloat(config.minTradeAmount);
  const max = parseFloat(config.maxTradeAmount);
  const amount = min + Math.random() * (max - min);
  const amountWei = ethers.parseEther(amount.toFixed(6));

  const deadline = Math.floor(Date.now() / 1000) + 300; // 5 min deadline
  const slippageBps = config.slippageTolerance;
  const path = [CONTRACTS.wlady, token.address];
  const reversePath = [token.address, CONTRACTS.wlady];

  state.activeSessions++;

  try {
    // ── BUY: LADY → Token ─────────────────────────────────────────────────
    let buyTxHash = "pending";
    let buyAmountOut = "0";

    try {
      // Estimate output
      const buyAmountsOut = await (router as any).getAmountsOut(amountWei, path);
      const expectedOut = buyAmountsOut[1] as bigint;
      const amountOutMin =
        expectedOut - (expectedOut * BigInt(slippageBps)) / BigInt(10000);

      const [buyTxRecord] = await db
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

      const buyTx = await (router as any).swapExactETHForTokens(
        amountOutMin,
        path,
        signer.address,
        deadline,
        { value: amountWei }
      );

      buyTxHash = buyTx.hash;
      const buyReceipt = await buyTx.wait();
      buyAmountOut = ethers.formatUnits(expectedOut, token.decimals);

      await db
        .update(transactionsTable)
        .set({
          txHash: buyTxHash,
          amountOut: buyAmountOut,
          status: buyReceipt.status === 1 ? "confirmed" : "failed",
          volumeUsd: amount.toFixed(4),
        })
        .where(eq(transactionsTable.id, buyTxRecord.id));

      if (buyReceipt.status === 1) {
        state.totalTradesThisSession++;
        logger.info({ txHash: buyTxHash, token: token.symbol, amount }, "Buy confirmed");
      }
    } catch (err: any) {
      logger.error({ err, token: token.symbol }, "Buy failed");
      await db.insert(transactionsTable).values({
        txHash: buyTxHash,
        tokenId: token.id,
        tokenAddress: token.address,
        tokenSymbol: token.symbol,
        walletAddress: walletRow.address,
        type: "buy",
        amountIn: ethers.formatEther(amountWei),
        amountOut: "0",
        volumeUsd: null,
        status: "failed",
        errorMessage: err.message?.substring(0, 500) ?? "Unknown error",
      });
    }

    // Small pause between buy and sell
    await sleep(2000 + Math.random() * 3000);

    if (!state.running) {
      state.activeSessions--;
      return;
    }

    // ── SELL: Token → LADY ────────────────────────────────────────────────
    try {
      const tokenBalance = await (tokenContract as any).balanceOf(signer.address) as bigint;

      if (tokenBalance === 0n) {
        state.activeSessions--;
        return;
      }

      // Approve router to spend tokens
      const allowance = await (tokenContract as any).allowance(signer.address, routerAddress) as bigint;
      if (allowance < tokenBalance) {
        const approveTx = await (tokenContract as any).approve(
          routerAddress,
          ethers.MaxUint256
        );
        await approveTx.wait();
      }

      const sellAmountsOut = await (router as any).getAmountsOut(tokenBalance, reversePath);
      const expectedSellOut = sellAmountsOut[1] as bigint;
      const sellAmountOutMin =
        expectedSellOut - (expectedSellOut * BigInt(slippageBps)) / BigInt(10000);

      const [sellTxRecord] = await db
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

      const sellTx = await (router as any).swapExactTokensForETH(
        tokenBalance,
        sellAmountOutMin,
        reversePath,
        signer.address,
        deadline
      );

      const sellReceipt = await sellTx.wait();
      const sellOut = ethers.formatEther(expectedSellOut);

      await db
        .update(transactionsTable)
        .set({
          txHash: sellTx.hash,
          amountOut: sellOut,
          status: sellReceipt.status === 1 ? "confirmed" : "failed",
          volumeUsd: parseFloat(sellOut).toFixed(4),
        })
        .where(eq(transactionsTable.id, sellTxRecord.id));

      if (sellReceipt.status === 1) {
        state.totalTradesThisSession++;

        // Update token stats
        const prevVolume = parseFloat(token.totalVolumeGenerated || "0");
        const sellVolume = parseFloat(sellOut);
        await db
          .update(tokensTable)
          .set({
            totalVolumeGenerated: (prevVolume + parseFloat(ethers.formatEther(amountWei)) + sellVolume).toFixed(6),
            totalTrades: (token.totalTrades || 0) + 2,
            lastPrice: (parseFloat(sellOut) / parseFloat(ethers.formatUnits(tokenBalance, token.decimals))).toFixed(10),
          })
          .where(eq(tokensTable.id, token.id));

        // Update wallet stats
        await db
          .update(walletsTable)
          .set({ totalTradesExecuted: (walletRow.totalTradesExecuted || 0) + 2 })
          .where(eq(walletsTable.id, walletRow.id));

        logger.info({ txHash: sellTx.hash, token: token.symbol }, "Sell confirmed");
      }
    } catch (err: any) {
      logger.error({ err, token: token.symbol }, "Sell failed");
      await db.insert(transactionsTable).values({
        txHash: "failed",
        tokenId: token.id,
        tokenAddress: token.address,
        tokenSymbol: token.symbol,
        walletAddress: walletRow.address,
        type: "sell",
        amountIn: "0",
        amountOut: "0",
        volumeUsd: null,
        status: "failed",
        errorMessage: err.message?.substring(0, 500) ?? "Unknown error",
      });
    }
  } finally {
    state.activeSessions--;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
