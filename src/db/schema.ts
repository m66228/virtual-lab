import { pgTable, uuid, varchar, jsonb, timestamp, primaryKey, integer } from "drizzle-orm/pg-core";

// Гостевой профиль привязан к анонимной cookie, без сбора личных данных.
export const profiles = pgTable("lab_profiles", {
  sessionId: uuid("session_id").primaryKey(),
  name: varchar("name", { length: 60 }).notNull().default("Ученик"),
  grade: integer("grade").notNull().default(8),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export interface StoredRun { value: number; displayValue?: string; unit: string; label: string; details: { label: string; value: string }[]; status: string; tone: string }
export const runs = pgTable("lab_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id").notNull(),
  experimentId: varchar("experiment_id", { length: 100 }).notNull(),
  subject: varchar("subject", { length: 20 }).notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  parameters: jsonb("parameters").$type<Record<string, number>>().notNull(),
  result: jsonb("result").$type<StoredRun>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const bookmarks = pgTable("lab_bookmarks", {
  sessionId: uuid("session_id").notNull(),
  experimentId: varchar("experiment_id", { length: 100 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.sessionId, table.experimentId] })]);
