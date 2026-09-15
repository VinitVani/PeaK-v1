import { sqliteTable, text, integer, real, uniqueIndex, primaryKey } from "drizzle-orm/sqlite-core";

export const holdings = sqliteTable("holdings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  // bank | fd | mf | stock | bond | ppf | epf | nps | gold | other
  type: text("type").notNull(),
  // cash | equity | debt | hybrid | gold | other
  assetClass: text("asset_class").notNull(),
  institution: text("institution"),
  notes: text("notes"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
  // Identifier at the price source: mfapi scheme code, Yahoo ticker (RELIANCE.NS), or null.
  symbol: text("symbol"),
  // mfapi | yahoo | gold_spot | null (no live price)
  priceSource: text("price_source"),
  // Optional recurring investment: amount per month and the day it lands (1-28).
  sipAmount: real("sip_amount"),
  sipDay: integer("sip_day"),
});

export const dailyValues = sqliteTable(
  "daily_values",
  {
    date: text("date").notNull(), // YYYY-MM-DD (IST)
    holdingId: integer("holding_id")
      .notNull()
      .references(() => holdings.id, { onDelete: "cascade" }),
    price: real("price"),
    value: real("value").notNull(),
    source: text("source").notNull(), // live | stale | backfill | snapshot
    invested: real("invested"), // cost basis that day — splits changes into new money vs market
  },
  (t) => [primaryKey({ columns: [t.date, t.holdingId] })],
);

export const marketCache = sqliteTable("market_cache", {
  symbol: text("symbol").primaryKey(),
  price: real("price"),
  dayChangePct: real("day_change_pct"),
  priceDate: text("price_date"),
  fetchedAt: text("fetched_at").notNull(),
});

export const marketHistory = sqliteTable(
  "market_history",
  {
    symbol: text("symbol").notNull(),
    date: text("date").notNull(),
    close: real("close").notNull(),
  },
  (t) => [primaryKey({ columns: [t.symbol, t.date] })],
);

export const checkins = sqliteTable("checkins", {
  date: text("date").primaryKey(),
});

export const priceCache = sqliteTable("price_cache", {
  holdingId: integer("holding_id")
    .primaryKey()
    .references(() => holdings.id, { onDelete: "cascade" }),
  price: real("price"),
  priceDate: text("price_date"),
  dayChangePct: real("day_change_pct"),
  fetchedAt: text("fetched_at").notNull(), // last attempt
  source: text("source").notNull(),
  error: text("error"), // error of the last attempt, null when it succeeded
  successAt: text("success_at"), // last successful refresh
});

export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // "YYYY-MM"
  month: text("month").notNull().unique(),
  note: text("note"),
  createdAt: text("created_at").notNull(),
});

export const snapshotEntries = sqliteTable(
  "snapshot_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => snapshots.id, { onDelete: "cascade" }),
    holdingId: integer("holding_id")
      .notNull()
      .references(() => holdings.id, { onDelete: "cascade" }),
    // Cumulative amount put in (cost basis). For bank/cash this equals value.
    invested: real("invested").notNull(),
    // Market value at month end.
    value: real("value").notNull(),
    units: real("units"),
    price: real("price"),
  },
  (t) => [uniqueIndex("snapshot_holding_idx").on(t.snapshotId, t.holdingId)],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Holding = typeof holdings.$inferSelect;
export type Snapshot = typeof snapshots.$inferSelect;
export type SnapshotEntry = typeof snapshotEntries.$inferSelect;
export type PriceCacheRow = typeof priceCache.$inferSelect;
