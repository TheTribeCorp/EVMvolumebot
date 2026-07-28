import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// ── Bot config (single row) ──────────────────────────────────────────────────
export const botConfigTable = pgTable("bot_config", {
  id: serial("id").primaryKey(),
  ladyBudgetPerCycle: text("lady_budget_per_cycle").notNull().default("1"),
  minTradeAmount: text("min_trade_amount").notNull().default("0.1"),
  maxTradeAmount: text("max_trade_amount").notNull().default("1"),
  tradeIntervalSeconds: integer("trade_interval_seconds").notNull().default(60),
  slippageTolerance: integer("slippage_tolerance").notNull().default(100),
  marketCapTarget: text("market_cap_target"),
  volumeTarget: text("volume_target"),
  routerVersion: text("router_version").notNull().default("v2"),
  // ── Bot runtime state (updated by start/stop/tick) ───────────────────────
  running: boolean("running").notNull().default(false),
  startedAt: timestamp("started_at"),
  lastTradeAt: timestamp("last_trade_at"),
  totalTradesThisSession: integer("total_trades_this_session")
    .notNull()
    .default(0),
  lastErrorMessage: text("last_error_message"),
  // ─────────────────────────────────────────────────────────────────────────
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertBotConfigSchema = createInsertSchema(botConfigTable).omit({
  id: true,
  updatedAt: true,
});
export type InsertBotConfig = z.infer<typeof insertBotConfigSchema>;
export type BotConfig = typeof botConfigTable.$inferSelect;

// ── Tokens ───────────────────────────────────────────────────────────────────
export const tokensTable = pgTable("tokens", {
  id: serial("id").primaryKey(),
  address: text("address").notNull().unique(),
  symbol: text("symbol").notNull(),
  name: text("name").notNull(),
  decimals: integer("decimals").notNull().default(18),
  active: boolean("active").notNull().default(true),
  totalVolumeGenerated: text("total_volume_generated").notNull().default("0"),
  totalTrades: integer("total_trades").notNull().default(0),
  lastPrice: text("last_price"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertTokenSchema = createInsertSchema(tokensTable).omit({
  id: true,
  totalVolumeGenerated: true,
  totalTrades: true,
  lastPrice: true,
  createdAt: true,
});
export type InsertToken = z.infer<typeof insertTokenSchema>;
export type Token = typeof tokensTable.$inferSelect;

// ── Wallets ──────────────────────────────────────────────────────────────────
export const walletsTable = pgTable("wallets", {
  id: serial("id").primaryKey(),
  address: text("address").notNull().unique(),
  privateKey: text("private_key").notNull(),
  label: text("label"),
  active: boolean("active").notNull().default(true),
  totalTradesExecuted: integer("total_trades_executed").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertWalletSchema = createInsertSchema(walletsTable).omit({
  id: true,
  address: true,
  totalTradesExecuted: true,
  createdAt: true,
});
export type InsertWallet = z.infer<typeof insertWalletSchema>;
export type Wallet = typeof walletsTable.$inferSelect;

// ── Transactions ─────────────────────────────────────────────────────────────
export const transactionsTable = pgTable("transactions", {
  id: serial("id").primaryKey(),
  txHash: text("tx_hash").notNull(),
  tokenId: integer("token_id")
    .notNull()
    .references(() => tokensTable.id),
  tokenAddress: text("token_address").notNull(),
  tokenSymbol: text("token_symbol").notNull(),
  walletAddress: text("wallet_address").notNull(),
  type: text("type").notNull(), // 'buy' | 'sell'
  amountIn: text("amount_in").notNull(),
  amountOut: text("amount_out").notNull(),
  volumeUsd: text("volume_usd"),
  status: text("status").notNull().default("pending"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertTransactionSchema = createInsertSchema(
  transactionsTable,
).omit({ id: true, createdAt: true });
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type Transaction = typeof transactionsTable.$inferSelect;

// ── Whitelisted wallets ───────────────────────────────────────────────────────
// Addresses in this table bypass the HODL gate requirement entirely.
// Only an admin (verified by ADMIN_PASSWORD) can add/remove entries.
export const whitelistedWalletsTable = pgTable("whitelisted_wallets", {
  id: serial("id").primaryKey(),
  address: text("address").notNull().unique(),
  label: text("label"),
  addedAt: timestamp("added_at").notNull().defaultNow(),
});

export const insertWhitelistedWalletSchema = createInsertSchema(
  whitelistedWalletsTable,
).omit({ id: true, addedAt: true });
export type InsertWhitelistedWallet = z.infer<
  typeof insertWhitelistedWalletSchema
>;
export type WhitelistedWallet = typeof whitelistedWalletsTable.$inferSelect;
