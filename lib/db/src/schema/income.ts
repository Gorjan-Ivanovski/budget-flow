import { pgTable, serial, text, timestamp, boolean, integer, numeric, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { budgetsTable } from "./budgets";

export const incomeFrequencyEnum = pgEnum("income_frequency", ["one-off", "weekly", "fortnightly", "monthly"]);

export const incomeSourcesTable = pgTable("income_sources", {
  id: serial("id").primaryKey(),
  budgetId: integer("budget_id").notNull().references(() => budgetsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull().default("0"),
  includeInBudget: boolean("include_in_budget").notNull().default(true),
  frequency: incomeFrequencyEnum("frequency").notNull().default("fortnightly"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertIncomeSourceSchema = createInsertSchema(incomeSourcesTable).omit({ id: true, createdAt: true });
export type InsertIncomeSource = z.infer<typeof insertIncomeSourceSchema>;
export type IncomeSource = typeof incomeSourcesTable.$inferSelect;
