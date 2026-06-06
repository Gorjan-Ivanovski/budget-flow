import { pgTable, serial, text, timestamp, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { budgetsTable } from "./budgets";

export const accountTypeEnum = pgEnum("account_type", [
  "credit_card", "debit_card", "bank_account", "cash", "other"
]);

export const bucketsTable = pgTable("buckets", {
  id: serial("id").primaryKey(),
  budgetId: integer("budget_id").notNull().references(() => budgetsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  accountType: accountTypeEnum("account_type").notNull().default("bank_account"),
  lastFourDigits: text("last_four_digits"),
  colour: text("colour").notNull().default("#0d9488"),
  icon: text("icon"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertBucketSchema = createInsertSchema(bucketsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBucket = z.infer<typeof insertBucketSchema>;
export type Bucket = typeof bucketsTable.$inferSelect;
