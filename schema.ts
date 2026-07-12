import { pgTable, serial, text, timestamp, integer, numeric, jsonb, boolean } from "drizzle-orm/pg-core";

// Signal journal + self-learning tracking. Each top pick is recorded with its
// factor votes; a background reconciliation marks it WIN/LOSS as price hits the
// TP or SL, which feeds the adaptive (self-improving) weighting model.
export const signals = pgTable("signals", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  symbol: text("symbol").notNull(),
  timeframe: text("timeframe").notNull(),
  direction: text("direction").notNull(), // long | short | neutral
  price: numeric("price", { precision: 20, scale: 8 }).notNull(),
  entry: numeric("entry", { precision: 20, scale: 8 }).notNull(),
  takeProfit: numeric("take_profit", { precision: 20, scale: 8 }).notNull(),
  stopLoss: numeric("stop_loss", { precision: 20, scale: 8 }).notNull(),
  confidence: integer("confidence").notNull(),
  score: numeric("score", { precision: 10, scale: 4 }).notNull(),
  rank: integer("rank").notNull(),
  reasons: jsonb("reasons"),
  indicators: jsonb("indicators"),
  votes: jsonb("votes"),
  factors: jsonb("factors"),
  htfAgrees: boolean("htf_agrees"),
  // self-learning / outcome fields
  status: text("status").default("active").notNull(), // active | win | loss | expired
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  exitPrice: numeric("exit_price", { precision: 20, scale: 8 }),
  peak: numeric("peak", { precision: 20, scale: 8 }),
  trough: numeric("trough", { precision: 20, scale: 8 }),
});

// Manual trades the user opens from the planner. Persisted so they appear on
// any device (the "open on any laptop/phone" requirement). Status open/closed.
export const trades = pgTable("trades", {
  id: serial("id").primaryKey(),
  openedAt: timestamp("opened_at", { withTimezone: true }).defaultNow().notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  symbol: text("symbol").notNull(),
  base: text("base").notNull(),
  direction: text("direction").notNull(), // long | short
  status: text("status").default("open").notNull(), // open | closed
  capital: numeric("capital", { precision: 20, scale: 8 }).notNull(),
  entry: numeric("entry", { precision: 20, scale: 8 }).notNull(),
  takeProfit: numeric("take_profit", { precision: 20, scale: 8 }).notNull(),
  stopLoss: numeric("stop_loss", { precision: 20, scale: 8 }).notNull(),
  leverage: integer("leverage").notNull(),
  margin: numeric("margin", { precision: 20, scale: 8 }).notNull(),
  quantity: numeric("quantity", { precision: 20, scale: 8 }).notNull(),
  notional: numeric("notional", { precision: 20, scale: 8 }).notNull(),
  confidence: integer("confidence").notNull(),
  riskReward: numeric("risk_reward", { precision: 10, scale: 4 }).notNull(),
  // closing fields
  exitPrice: numeric("exit_price", { precision: 20, scale: 8 }),
  closeReason: text("close_reason"), // manual | tp | sl
  realizedPnl: numeric("realized_pnl", { precision: 20, scale: 8 }),
  realizedPnlPct: numeric("realized_pnl_pct", { precision: 10, scale: 4 }),
  peakPnl: numeric("peak_pnl", { precision: 20, scale: 8 }),
});

export type Signal = typeof signals.$inferSelect;
export type Trade = typeof trades.$inferSelect;
