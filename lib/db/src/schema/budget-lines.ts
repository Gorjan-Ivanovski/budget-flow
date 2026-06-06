import { pgTable, serial, text, timestamp, integer, numeric, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { budgetsTable } from "./budgets";
import { bucketsTable } from "./buckets";

export const budgetLineCategoryEnum = pgEnum("budget_line_category", [
  "bills", "groceries", "savings", "debt", "discretionary", "sinking_fund",
  "transport", "housing", "insurance", "subscriptions", "other"
]);

export const budgetLinesTable = pgTable("budget_lines", {
  id: serial("id").primaryKey(),
  budgetId: integer("budget_id").notNull().references(() => budgetsTable.id, { onDelete: "cascade" }),
  bucketId: integer("bucket_id").references(() => bucketsTable.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  category: budgetLineCategoryEnum("category").notNull().default("other"),
  plannedAmount: numeric("planned_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertBudgetLineSchema = createInsertSchema(budgetLinesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBudgetLine = z.infer<typeof insertBudgetLineSchema>;
export type BudgetLine = typeof budgetLinesTable.$inferSelect;
