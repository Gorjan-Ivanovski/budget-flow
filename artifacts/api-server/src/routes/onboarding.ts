import { Router } from "express";
import { db, budgetsTable, incomeSourcesTable, bucketsTable, budgetLinesTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import {
  computeBudgetTotals, computeBucketTotals, formatBucket, formatBudgetLine,
  formatIncomeSource, formatBudget, computeLineActual
} from "../lib/budgetHelpers";

const router = Router();
router.use(requireAuth);

router.post("/complete", async (req, res) => {
  try {
    const session = req.session as any;
    const { paycycle, budgetName, incomeSources, buckets, budgetLines } = req.body;

    // Calculate date range based on paycycle
    const today = new Date();
    const start = today.toISOString().split("T")[0];
    const endDate = new Date(today);
    if (paycycle === "weekly") endDate.setDate(today.getDate() + 6);
    else if (paycycle === "fortnightly") endDate.setDate(today.getDate() + 13);
    else endDate.setMonth(today.getMonth() + 1);
    const end = endDate.toISOString().split("T")[0];

    // Create budget
    const [budget] = await db.insert(budgetsTable).values({
      name: budgetName || `My ${paycycle} Budget`,
      userId: session.userId,
      periodType: paycycle || "fortnightly",
      startDate: start,
      endDate: end,
      status: "active",
    }).returning();

    // Insert income sources
    if (incomeSources?.length > 0) {
      for (const src of incomeSources) {
        await db.insert(incomeSourcesTable).values({
          budgetId: budget.id,
          name: src.name,
          amount: String(src.amount || 0),
          includeInBudget: src.includeInBudget !== false,
          frequency: src.frequency || paycycle || "fortnightly",
        });
      }
    }

    // Insert buckets (payment accounts) — track their DB IDs by index
    const createdBuckets: any[] = [];
    if (buckets?.length > 0) {
      const colours = ["#0d9488", "#6366f1", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ef4444"];
      for (let i = 0; i < buckets.length; i++) {
        const b = buckets[i];
        const [bucket] = await db.insert(bucketsTable).values({
          budgetId: budget.id,
          name: b.name,
          accountType: b.accountType || "bank_account",
          lastFourDigits: b.lastFourDigits || null,
          colour: b.colour || colours[i % colours.length],
          icon: b.icon || null,
          sortOrder: i,
        }).returning();
        createdBuckets.push(bucket);
      }
    }

    // Insert budget lines — each references a bucket by index
    const createdLines: any[] = [];
    if (budgetLines?.length > 0) {
      for (let i = 0; i < budgetLines.length; i++) {
        const l = budgetLines[i];
        const bucketIndex = typeof l.bucketIndex === "number" ? l.bucketIndex : 0;
        const bucket = createdBuckets[bucketIndex] || createdBuckets[0] || null;
        const [line] = await db.insert(budgetLinesTable).values({
          budgetId: budget.id,
          bucketId: bucket?.id || null,
          name: l.name,
          category: l.category || "other",
          plannedAmount: String(l.plannedAmount || 0),
          sortOrder: i,
        }).returning();
        createdLines.push(line);
      }
    }

    // Mark onboarding complete
    await db.update(usersTable).set({ onboardingCompleted: true }).where(eq(usersTable.id, session.userId));

    const totals = await computeBudgetTotals(budget.id);
    const allIncome = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budget.id));
    const allBuckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budget.id)).orderBy(bucketsTable.sortOrder);
    const allLines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budget.id)).orderBy(budgetLinesTable.sortOrder);
    const bucketsMap = Object.fromEntries(allBuckets.map(b => [b.id, b]));

    res.status(201).json({
      ...formatBudget(budget, totals),
      incomeSources: allIncome.map(formatIncomeSource),
      buckets: await Promise.all(allBuckets.map(async b => {
        const t = await computeBucketTotals(b.id, totals.lineActuals, allLines);
        return formatBucket(b, t);
      })),
      budgetLines: allLines.map(l => formatBudgetLine(l, totals.lineActuals[l.id] || 0, bucketsMap[l.bucketId ?? 0])),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
