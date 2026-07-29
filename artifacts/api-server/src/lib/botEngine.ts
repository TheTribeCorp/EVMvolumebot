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
import { LADY_CHAIN, CONTRACTS, HODL_TOKEN, V2_ROUTER_ABI, ERC20_ABI, getRouterAddress, checkHodlGate } from "./chain.js";

interface BotState {
  running: boolean;
  startedAt: Date | null;
  activeSessions: number;
  totalTradesThisSession: number;
  errorMessage: string | null;
  intervalHandle: ReturnType<typeof setInterval> | null;
  hodlUngatedWallets: Set<string>; // addresses that failed HODL gate this session
}

const state: BotState = {
  running: false,
  startedAt: null,
  activeSessions: 0,
  totalTradesThisSession: 0,
  errorMessage: null,
  intervalHandle: null,
  hodlUngatedWallets: new Set(),
};

export function getBotState() {
  return {
    running: state.running,
    startedAt: state.startedAt ? state.startedAt.toISOString() : null,
    activeSessions: state.activeSessions,
    totalTradesThisSession: state.totalTradesThisSession,
    errorMessage: state.errorMessage,
    hodlUngatedWallets: Array.from(state.hodlUngatedWallets),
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

  // ── HODL gate: at least one wallet must hold ≥ 10 HODL ──────────────────
  const provider = new ethers.JsonRpcProvider(LADY_CHAIN.rpcUrl);
  const gateResults = await Promise.all(
    wallets.map((w) => checkHodlGate(w.address, provider).then((r) => ({ ...r, address: w.address }))),
  );
  const gatedWallets = gateResults.filter((r) => r.hodlGated);
  const ungatedAddresses = gateResults.filter((r) => !r.hodlGated).map((r) => r.address);

  if (gatedWallets.length === 0) {
    const msg =
      `No wallets hold the required HODL token (≥ 10 HODL). ` +
      `Purchase at least 10 HODL (CA: ${HODL_TOKEN}) for each wallet before running volume.`;
    state.errorMessage = msg;
    throw new Error(msg);
  }

  if (ungatedAddresses.length > 0) {
    logger.warn({ ungated: ungatedAddresses }, "Some wallets lack HODL — they will be skipped");
    ungatedAddresses.forEach((a) => state.hodlUngatedWallets.add(a));
  }
  // ─────────────────────────────────────────────────────────────────────────

  state.running = true;
  state.startedAt = new Date();
  state.totalTradesThisSession = 0;
  state.errorMessage = null;
  state.hodlUngatedWallets = new Set(ungatedAddresses);

  logger.info({ tokens: tokens.length, wallets: gatedWallets.length }, "Bot started");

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

  // ── HODL gate: only use wallets that passed the gate ─────────────────────
  const hodlChecks = await Promise.all(
    wallets.map((w) => checkHodlGate(w.address, provider).then((r) => ({ ...r, wallet: w }))),
  );
  const eligibleWallets = hodlChecks
    .filter((r) => {
      if (!r.hodlGated) {
        state.hodlUngatedWallets.add(r.wallet.address);
        logger.warn(
          { address: r.wallet.address, hodlBalance: r.hodlBalance },
          `Wallet skipped — holds ${r.hodlBalance} HODL, need ≥ 10`,
        );
        return false;
      }
      state.hodlUngatedWallets.delete(r.wallet.address); // cleared if they topped up
      return true;
    })
    .map((r) => r.wallet);

  if (eligibleWallets.length === 0) {
    logger.warn({ hodlToken: HODL_TOKEN }, "Cycle skipped — no wallets hold ≥ 10 HODL");
    return;
  }
  // ─────────────────────────────────────────────────────────────────────────

  // Pick a random token and wallet for this cycle
  const token = tokens[Math.floor(Math.random() * tokens.length)];
  const walletRow = eligibleWallets[Math.floor(Math.random() * eligibleWallets.length)];

  const signer = new ethers.Wallet(walletRow.privateKey, provider);
  const router = new ethers.Contract(routerAddress, V2_ROUTER_ABI, signer);
  const tokenContract = new ethers.Contract(token.address, ERC20_ABI, signer);

  // Random trade amount between min and max
  const min = parseFloat(config.minTradeAmount);
  const max = parseFloat(config.maxTradeAmount);
  const amount = min + Math.random() * (max - min);
  const amountWei = ethers.parseEther(amount.toFixed(6));

  // 5-min deadline, refreshed per-tx
  const deadline = () => Math.floor(Date.now() / 1000) + 300;
  const path = [CONTRACTS.wlady, token.address];
  const reversePath = [token.address, CONTRACTS.wlady];

  state.activeSessions++;

  try {
    // ── BUY: LADY → Token ─────────────────────────────────────────────────
    // Snapshot balance before so we can compute actual received amount
    // regardless of any token transfer fee.
    const balanceBefore = await (tokenContract as any).balanceOf(signer.address) as bigint;

    let buyTxHash = "pending_buy";
    let buySuccess = false;

    try {
      const [buyTxRecord] = await db
        .insert(transactionsTable)
        .values({
          txHash: buyTxHash,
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

      // Use the fee-on-transfer variant: it measures actual received
      // tokens rather than declared amountIn, preventing UniswapV2: K.
      // amountOutMin = 0 — volume bot priority is cycle completion, not
      // price optimisation.
      const buyTx = await (router as any).swapExactETHForTokensSupportingFeeOnTransferTokens(
        0n,          // amountOutMin
        path,
        signer.address,
        deadline(),
        { value: amountWei },
      );

      buyTxHash = buyTx.hash;
      const buyReceipt = await buyTx.wait();

      const balanceAfter = await (tokenContract as any).balanceOf(signer.address) as bigint;
      const received = balanceAfter - balanceBefore;
      const buyAmountOut = ethers.formatUnits(received > 0n ? received : 0n, token.decimals);

      const confirmed = buyReceipt && buyReceipt.status === 1;
      buySuccess = confirmed && received > 0n;

      await db
        .update(transactionsTable)
        .set({
          txHash: buyTxHash,
          amountOut: buyAmountOut,
          status: confirmed ? "confirmed" : "failed",
          volumeUsd: amount.toFixed(4),
        })
        .where(eq(transactionsTable.id, buyTxRecord.id));

      if (buySuccess) {
        state.totalTradesThisSession++;
        logger.info({ txHash: buyTxHash, token: token.symbol, amount, received: buyAmountOut }, "Buy confirmed");
      }
    } catch (err: any) {
      logger.error({ err, token: token.symbol }, "Buy failed");
      await db
        .update(transactionsTable)
        .set({
          txHash: buyTxHash,
          status: "failed",
          errorMessage: (err.shortMessage ?? err.message ?? "Unknown error").substring(0, 500),
        })
        .where(
          and(
            eq(transactionsTable.walletAddress, walletRow.address),
            eq(transactionsTable.type, "buy"),
            eq(transactionsTable.status, "pending"),
          ),
        );
    }

    // Small pause between buy and sell
    await sleep(2000 + Math.random() * 3000);

    if (!state.running) return;

    // ── SELL: Token → LADY ────────────────────────────────────────────────
    // Always attempt to sell the full token balance — this also sweeps any
    // tokens left over from a previous failed sell cycle.
    try {
      const tokenBalance = await (tokenContract as any).balanceOf(signer.address) as bigint;

      if (tokenBalance === 0n) {
        logger.warn({ token: token.symbol, wallet: walletRow.address }, "Sell skipped — zero balance");
        return;
      }

      // Ensure the router is approved for the full balance
      const allowance = await (tokenContract as any).allowance(signer.address, routerAddress) as bigint;
      if (allowance < tokenBalance) {
        const approveTx = await (tokenContract as any).approve(routerAddress, ethers.MaxUint256);
        await approveTx.wait();
        logger.info({ token: token.symbol }, "Approval confirmed");
      }

      const nativeBalanceBefore = await provider.getBalance(signer.address);

      const [sellTxRecord] = await db
        .insert(transactionsTable)
        .values({
          txHash: "pending_sell",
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

      // Use fee-on-transfer variant for the sell too — handles tokens that
      // deduct a fee during transferFrom (pair ← router), which is exactly
      // what causes UniswapV2: K on regular swapExactTokensForETH.
      // amountOutMin = 0: any LADY back is better than a stuck token balance.
      const sellTx = await (router as any).swapExactTokensForETHSupportingFeeOnTransferTokens(
        tokenBalance,
        0n,          // amountOutMin
        reversePath,
        signer.address,
        deadline(),
      );

      const sellReceipt = await sellTx.wait();
      const nativeBalanceAfter = await provider.getBalance(signer.address);

      // Actual LADY recovered = balance delta (minus gas, but close enough)
      const ladyRecovered = nativeBalanceAfter > nativeBalanceBefore
        ? nativeBalanceAfter - nativeBalanceBefore
        : 0n;
      const sellOut = ethers.formatEther(ladyRecovered);

      const sellConfirmed = sellReceipt && sellReceipt.status === 1;

      await db
        .update(transactionsTable)
        .set({
          txHash: sellTx.hash,
          amountOut: sellOut,
          status: sellConfirmed ? "confirmed" : "failed",
          volumeUsd: parseFloat(sellOut).toFixed(4),
        })
        .where(eq(transactionsTable.id, sellTxRecord.id));

      if (sellConfirmed) {
        state.totalTradesThisSession++;

        // Update token stats
        const prevVolume = parseFloat(token.totalVolumeGenerated || "0");
        const cycleVolume = amount + parseFloat(sellOut); // buy LADY + sell LADY
        const tokenBalanceFormatted = ethers.formatUnits(tokenBalance, token.decimals);
        const impliedPrice = parseFloat(sellOut) > 0 && parseFloat(tokenBalanceFormatted) > 0
          ? (parseFloat(sellOut) / parseFloat(tokenBalanceFormatted)).toFixed(10)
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
          .set({ totalTradesExecuted: (walletRow.totalTradesExecuted || 0) + 2 })
          .where(eq(walletsTable.id, walletRow.id));

        logger.info({ txHash: sellTx.hash, token: token.symbol, ladyRecovered: sellOut }, "Sell confirmed");
      } else {
        logger.warn({ txHash: sellTx.hash, token: token.symbol }, "Sell tx landed but status != 1");
      }
    } catch (err: any) {
      logger.error({ err, token: token.symbol }, "Sell failed");
      await db.insert(transactionsTable).values({
        txHash: "error",
        tokenId: token.id,
        tokenAddress: token.address,
        tokenSymbol: token.symbol,
        walletAddress: walletRow.address,
        type: "sell",
        amountIn: "0",
        amountOut: "0",
        volumeUsd: null,
        status: "failed",
        errorMessage: (err.shortMessage ?? err.message ?? "Unknown error").substring(0, 500),
      });
    }
  } finally {
    state.activeSessions--;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
