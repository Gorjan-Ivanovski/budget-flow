import { Router } from "express";
import { db, budgetsTable, incomeSourcesTable, bucketsTable, budgetLinesTable, transactionsTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import {
  computeBudgetTotals, computeBucketTotals, formatBucket, formatBudgetLine,
  formatIncomeSource, formatBudget
} from "../lib/budgetHelpers";

const router = Router();
router.use(requireAuth);

router.post("/demo", async (req, res) => {
  try {
    const session = req.session as any;

    const today = new Date();
    const start = today.toISOString().split("T")[0];
    const endDate = new Date(today);
    endDate.setDate(today.getDate() + 13);
    const end = endDate.toISOString().split("T")[0];

    // Seed date = 3 days ago
    const txDate = new Date(today);
    txDate.setDate(today.getDate() - 3);
    const txDateStr = txDate.toISOString().split("T")[0];

    // Create budget
    const [budget] = await db.insert(budgetsTable).values({
      name: "Sample Fortnightly Budget",
      userId: session.userId,
      periodType: "fortnightly",
      startDate: start,
      endDate: end,
      status: "active",
    }).returning();

    // Income sources
    await db.insert(incomeSourcesTable).values({
      budgetId: budget.id, name: "Salary", amount: "3200", includeInBudget: true, frequency: "fortnightly",
    });
    await db.insert(incomeSourcesTable).values({
      budgetId: budget.id, name: "Side Hustle", amount: "400", includeInBudget: true, frequency: "fortnightly",
    });

    // ── Payment accounts (buckets) ────────────────────────────────────────────
    const [westpac] = await db.insert(bucketsTable).values({
      budgetId: budget.id, name: "Westpac Everyday", accountType: "bank_account",
      colour: "#0d9488", sortOrder: 0,
    }).returning();

    const [amex] = await db.insert(bucketsTable).values({
      budgetId: budget.id, name: "American Express", accountType: "credit_card",
      colour: "#6366f1", sortOrder: 1,
    }).returning();

    const [nab] = await db.insert(bucketsTable).values({
      budgetId: budget.id, name: "NAB Mastercard", accountType: "credit_card",
      colour: "#f59e0b", sortOrder: 2,
    }).returning();

    // ── Budget lines with planned amounts ─────────────────────────────────────
    const lineData = [
      // Westpac Everyday lines
      { name: "Rent", category: "housing", planned: "1200", bucket: westpac, txs: [{ desc: "Monthly rent payment", amount: "1200" }] },
      { name: "Utilities", category: "bills", planned: "200", bucket: westpac, txs: [{ desc: "Electricity bill", amount: "124" }, { desc: "Internet plan", amount: "65" }] },
      { name: "Savings", category: "savings", planned: "500", bucket: westpac, txs: [{ desc: "Savings transfer", amount: "500" }] },
      // Amex lines
      { name: "Car Payment", category: "debt", planned: "350", bucket: amex, txs: [{ desc: "Car loan repayment", amount: "350" }] },
      { name: "Insurance", category: "insurance", planned: "120", bucket: amex, txs: [{ desc: "Car insurance", amount: "120" }] },
      // NAB Mastercard lines
      { name: "Groceries", category: "groceries", planned: "400", bucket: nab, txs: [{ desc: "Woolworths", amount: "187.50" }, { desc: "Coles", amount: "92" }, { desc: "Harris Farm", amount: "68" }] },
      { name: "Transport", category: "transport", planned: "150", bucket: nab, txs: [{ desc: "Opal card top up", amount: "80" }, { desc: "Petrol", amount: "82.30" }] },
      { name: "Fun Money", category: "discretionary", planned: "250", bucket: nab, txs: [{ desc: "Dinner out", amount: "95" }, { desc: "Cinema", amount: "42" }, { desc: "Streaming services", amount: "35" }, { desc: "Coffee runs", amount: "68" }, { desc: "Books", amount: "38" }] },
    ];

    for (let i = 0; i < lineData.length; i++) {
      const ld = lineData[i];
      const [line] = await db.insert(budgetLinesTable).values({
        budgetId: budget.id,
        bucketId: ld.bucket.id,
        name: ld.name,
        category: ld.category as any,
        plannedAmount: ld.planned,
        sortOrder: i,
      }).returning();

      for (const tx of ld.txs) {
        await db.insert(transactionsTable).values({
          budgetLineId: line.id,
          description: tx.desc,
          amount: tx.amount,
          date: txDateStr,
          type: "expense",
        });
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
