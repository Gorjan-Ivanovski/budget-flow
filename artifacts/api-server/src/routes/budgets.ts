import { Router } from "express";
import { db, budgetsTable, incomeSourcesTable, bucketsTable, budgetLinesTable, transactionsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import {
  computeBudgetTotals, computeBucketTotals, formatBucket, formatBudgetLine,
  formatIncomeSource, formatBudget, formatTransaction, computeLineActual
} from "../lib/budgetHelpers";

const router = Router();
router.use(requireAuth);

// Helper to load buckets map for a budget
async function loadBucketsMap(budgetId: number): Promise<Record<number, any>> {
  const buckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budgetId));
  return Object.fromEntries(buckets.map(b => [b.id, b]));
}

// ─── Active Budget ───────────────────────────────────────────────────────────

router.get("/active", async (req, res) => {
  try {
    const session = req.session as any;
    const budgets = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.userId, session.userId), eq(budgetsTable.status, "active")))
      .orderBy(desc(budgetsTable.createdAt)).limit(1);

    if (!budgets.length) { res.status(404).json({ error: "No active budget found" }); return; }
    const budget = budgets[0];

    const totals = await computeBudgetTotals(budget.id);
    const incomeSources = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budget.id));
    const buckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budget.id)).orderBy(bucketsTable.sortOrder);
    const lines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budget.id)).orderBy(budgetLinesTable.sortOrder);
    const bucketsMap = Object.fromEntries(buckets.map(b => [b.id, b]));

    res.json({
      ...formatBudget(budget, totals),
      incomeSources: incomeSources.map(formatIncomeSource),
      buckets: await Promise.all(buckets.map(async b => {
        const t = await computeBucketTotals(b.id, totals.lineActuals, lines);
        return formatBucket(b, t);
      })),
      budgetLines: lines.map(l => formatBudgetLine(l, totals.lineActuals[l.id] || 0, bucketsMap[l.bucketId ?? 0])),
    });
  } catch (err) { console.error(err); res.status(500).json({ error: "Internal server error" }); }
});

// ─── Budget CRUD ──────────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const session = req.session as any;
    const budgets = await db.select().from(budgetsTable)
      .where(eq(budgetsTable.userId, session.userId)).orderBy(desc(budgetsTable.createdAt));
    const result = await Promise.all(budgets.map(async b => formatBudget(b, await computeBudgetTotals(b.id))));
    res.json(result);
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.post("/", async (req, res) => {
  try {
    const session = req.session as any;
    const { name, periodType, startDate, endDate, status } = req.body;
    if (!name || !periodType || !startDate || !endDate) {
      res.status(400).json({ error: "name, periodType, startDate, endDate are required" }); return;
    }
    const [budget] = await db.insert(budgetsTable).values({ name, userId: session.userId, periodType, startDate, endDate, status: status || "active" }).returning();
    res.status(201).json(formatBudget(budget, await computeBudgetTotals(budget.id)));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.get("/:budgetId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }

    const totals = await computeBudgetTotals(budget.id);
    const incomeSources = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budget.id));
    const buckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budget.id)).orderBy(bucketsTable.sortOrder);
    const lines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budget.id)).orderBy(budgetLinesTable.sortOrder);
    const bucketsMap = Object.fromEntries(buckets.map(b => [b.id, b]));

    res.json({
      ...formatBudget(budget, totals),
      incomeSources: incomeSources.map(formatIncomeSource),
      buckets: await Promise.all(buckets.map(async b => {
        const t = await computeBucketTotals(b.id, totals.lineActuals, lines);
        return formatBucket(b, t);
      })),
      budgetLines: lines.map(l => formatBudgetLine(l, totals.lineActuals[l.id] || 0, bucketsMap[l.bucketId ?? 0])),
    });
  } catch (err) { console.error(err); res.status(500).json({ error: "Internal server error" }); }
});

router.put("/:budgetId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { name, periodType, startDate, endDate, status, isLocked } = req.body;
    const updates: any = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name;
    if (periodType !== undefined) updates.periodType = periodType;
    if (startDate !== undefined) updates.startDate = startDate;
    if (endDate !== undefined) updates.endDate = endDate;
    if (status !== undefined) updates.status = status;
    if (isLocked !== undefined) updates.isLocked = isLocked;
    const [updated] = await db.update(budgetsTable).set(updates).where(eq(budgetsTable.id, budgetId)).returning();
    res.json(formatBudget(updated, await computeBudgetTotals(updated.id)));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:budgetId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    await db.delete(budgetsTable).where(eq(budgetsTable.id, budgetId));
    res.json({ message: "Budget deleted" });
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

// ─── Auto Rollover ─────────────────────────────────────────────────────────

router.post("/auto-rollover", async (req, res) => {
  try {
    const session = req.session as any;

    // Get the active budget
    const budgets = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.userId, session.userId), eq(budgetsTable.status, "active")))
      .orderBy(desc(budgetsTable.createdAt)).limit(1);

    if (!budgets.length) { res.json({ rolledOver: false, reason: "no_active_budget" }); return; }
    const budget = budgets[0];

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endDate = new Date(budget.endDate);
    endDate.setHours(0, 0, 0, 0);

    if (today <= endDate) { res.json({ rolledOver: false, reason: "period_not_lapsed" }); return; }

    // Close the current budget
    await db.update(budgetsTable).set({ status: "closed", isLocked: true, updatedAt: new Date() }).where(eq(budgetsTable.id, budget.id));

    // Compute new period dates: start = day after old end, end = calculated from periodType
    const newStartDate = new Date(endDate);
    newStartDate.setDate(newStartDate.getDate() + 1);
    let newEndDate: Date;
    if (budget.periodType === "weekly") {
      newEndDate = new Date(newStartDate);
      newEndDate.setDate(newEndDate.getDate() + 6);
    } else if (budget.periodType === "fortnightly") {
      newEndDate = new Date(newStartDate);
      newEndDate.setDate(newEndDate.getDate() + 13);
    } else {
      // monthly: last day of start's month
      newEndDate = new Date(newStartDate.getFullYear(), newStartDate.getMonth() + 1, 0);
    }
    const fmtDate = (d: Date) => d.toISOString().split("T")[0];

    // Create new budget period
    const [newBudget] = await db.insert(budgetsTable).values({
      name: budget.name,
      userId: session.userId,
      periodType: budget.periodType,
      startDate: fmtDate(newStartDate),
      endDate: fmtDate(newEndDate),
      status: "active",
    }).returning();

    // Copy income sources
    const incomeSources = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budget.id));
    for (const src of incomeSources) {
      await db.insert(incomeSourcesTable).values({ budgetId: newBudget.id, name: src.name, amount: src.amount, includeInBudget: src.includeInBudget, frequency: src.frequency });
    }

    // Copy buckets and build old→new ID map
    const oldBuckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budget.id));
    const bucketIdMap: Record<number, number> = {};
    for (const b of oldBuckets) {
      const [newBucket] = await db.insert(bucketsTable).values({
        budgetId: newBudget.id, name: b.name, accountType: b.accountType,
        lastFourDigits: b.lastFourDigits, colour: b.colour, icon: b.icon, sortOrder: b.sortOrder,
      }).returning();
      bucketIdMap[b.id] = newBucket.id;
    }

    // Copy budget lines (no transactions)
    const oldLines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budget.id));
    for (const l of oldLines) {
      await db.insert(budgetLinesTable).values({
        budgetId: newBudget.id,
        bucketId: l.bucketId ? bucketIdMap[l.bucketId] : null,
        name: l.name, category: l.category,
        plannedAmount: l.plannedAmount, sortOrder: l.sortOrder,
      });
    }

    res.json({ rolledOver: true, periodType: newBudget.periodType, newBudget: formatBudget(newBudget, await computeBudgetTotals(newBudget.id)) });
  } catch (err) { console.error(err); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/:budgetId/rollforward", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [oldBudget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!oldBudget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { name, startDate, endDate } = req.body;

    const [newBudget] = await db.insert(budgetsTable).values({
      name: name || `${oldBudget.name} (Copy)`,
      userId: session.userId,
      periodType: oldBudget.periodType,
      startDate,
      endDate,
      status: "active",
    }).returning();

    // Copy income sources
    const incomeSources = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budgetId));
    for (const src of incomeSources) {
      await db.insert(incomeSourcesTable).values({ budgetId: newBudget.id, name: src.name, amount: src.amount, includeInBudget: src.includeInBudget, frequency: src.frequency });
    }

    // Copy buckets and build old→new ID map
    const oldBuckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budgetId));
    const bucketIdMap: Record<number, number> = {};
    for (const b of oldBuckets) {
      const [newBucket] = await db.insert(bucketsTable).values({
        budgetId: newBudget.id, name: b.name, accountType: b.accountType,
        lastFourDigits: b.lastFourDigits, colour: b.colour, icon: b.icon, sortOrder: b.sortOrder,
      }).returning();
      bucketIdMap[b.id] = newBucket.id;
    }

    // Copy budget lines (with mapped bucket IDs, no transactions)
    const oldLines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId));
    for (const l of oldLines) {
      await db.insert(budgetLinesTable).values({
        budgetId: newBudget.id,
        bucketId: l.bucketId ? bucketIdMap[l.bucketId] : null,
        name: l.name,
        category: l.category,
        plannedAmount: l.plannedAmount,
        sortOrder: l.sortOrder,
      });
    }

    res.status(201).json(formatBudget(newBudget, await computeBudgetTotals(newBudget.id)));
  } catch (err) { console.error(err); res.status(500).json({ error: "Internal server error" }); }
});

// Manual early rollover: close current period and start a new one from today
router.post("/:budgetId/rollover-now", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }

    // Close current budget
    await db.update(budgetsTable).set({ status: "closed", isLocked: true, updatedAt: new Date() }).where(eq(budgetsTable.id, budget.id));

    const today = new Date();
    const fmtDate = (d: Date) => d.toISOString().split("T")[0];
    let newEndDate: Date;
    if (budget.periodType === "weekly") {
      newEndDate = new Date(today);
      newEndDate.setDate(newEndDate.getDate() + 6);
    } else if (budget.periodType === "fortnightly") {
      newEndDate = new Date(today);
      newEndDate.setDate(newEndDate.getDate() + 13);
    } else {
      newEndDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    }

    const [newBudget] = await db.insert(budgetsTable).values({
      name: budget.name, userId: session.userId, periodType: budget.periodType,
      startDate: fmtDate(today), endDate: fmtDate(newEndDate), status: "active",
    }).returning();

    const incomeSources = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budget.id));
    for (const src of incomeSources) {
      await db.insert(incomeSourcesTable).values({ budgetId: newBudget.id, name: src.name, amount: src.amount, includeInBudget: src.includeInBudget, frequency: src.frequency });
    }
    const oldBuckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budget.id));
    const bucketIdMap: Record<number, number> = {};
    for (const b of oldBuckets) {
      const [nb] = await db.insert(bucketsTable).values({ budgetId: newBudget.id, name: b.name, accountType: b.accountType, lastFourDigits: b.lastFourDigits, colour: b.colour, icon: b.icon, sortOrder: b.sortOrder }).returning();
      bucketIdMap[b.id] = nb.id;
    }
    const oldLines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budget.id));
    for (const l of oldLines) {
      await db.insert(budgetLinesTable).values({ budgetId: newBudget.id, bucketId: l.bucketId ? bucketIdMap[l.bucketId] : null, name: l.name, category: l.category, plannedAmount: l.plannedAmount, sortOrder: l.sortOrder });
    }

    res.status(201).json({ rolledOver: true, periodType: newBudget.periodType, newBudget: formatBudget(newBudget, await computeBudgetTotals(newBudget.id)) });
  } catch (err) { console.error(err); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/:budgetId/close", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const [updated] = await db.update(budgetsTable).set({ status: "closed", isLocked: true, updatedAt: new Date() }).where(eq(budgetsTable.id, budgetId)).returning();
    res.json(formatBudget(updated, await computeBudgetTotals(updated.id)));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

// ─── Income Sources ────────────────────────────────────────────────────────────

router.get("/:budgetId/income", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const sources = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budgetId));
    res.json(sources.map(formatIncomeSource));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.post("/:budgetId/income", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { name, amount, includeInBudget, frequency } = req.body;
    const [source] = await db.insert(incomeSourcesTable).values({ budgetId, name, amount: String(amount), includeInBudget: includeInBudget !== false, frequency: frequency || "fortnightly" }).returning();
    res.status(201).json(formatIncomeSource(source));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.put("/:budgetId/income/:incomeId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const incomeId = parseInt(req.params.incomeId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { name, amount, includeInBudget, frequency } = req.body;
    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (amount !== undefined) updates.amount = String(amount);
    if (includeInBudget !== undefined) updates.includeInBudget = includeInBudget;
    if (frequency !== undefined) updates.frequency = frequency;
    const [updated] = await db.update(incomeSourcesTable).set(updates).where(eq(incomeSourcesTable.id, incomeId)).returning();
    res.json(formatIncomeSource(updated));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:budgetId/income/:incomeId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    await db.delete(incomeSourcesTable).where(eq(incomeSourcesTable.id, parseInt(req.params.incomeId)));
    res.json({ message: "Income source deleted" });
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

// ─── Buckets (Payment Accounts) ───────────────────────────────────────────────

router.get("/:budgetId/buckets", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const buckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budgetId)).orderBy(bucketsTable.sortOrder);
    const lines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId));
    const lineActuals: Record<number, number> = {};
    for (const l of lines) lineActuals[l.id] = await computeLineActual(l.id);
    const result = await Promise.all(buckets.map(async b => {
      const t = await computeBucketTotals(b.id, lineActuals, lines);
      return formatBucket(b, t);
    }));
    res.json(result);
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.post("/:budgetId/buckets", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { name, accountType, lastFourDigits, colour, icon, sortOrder } = req.body;
    const [bucket] = await db.insert(bucketsTable).values({ budgetId, name, accountType: accountType || "bank_account", lastFourDigits, colour: colour || "#0d9488", icon, sortOrder: sortOrder || 0 }).returning();
    res.status(201).json(formatBucket(bucket, { totalAllocated: 0, totalSpent: 0, remaining: 0, budgetLineCount: 0 }));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.get("/:budgetId/buckets/:bucketId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const bucketId = parseInt(req.params.bucketId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const [bucket] = await db.select().from(bucketsTable).where(and(eq(bucketsTable.id, bucketId), eq(bucketsTable.budgetId, budgetId)));
    if (!bucket) { res.status(404).json({ error: "Bucket not found" }); return; }
    const allLines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId)).orderBy(budgetLinesTable.sortOrder);
    const lineActuals: Record<number, number> = {};
    for (const l of allLines) lineActuals[l.id] = await computeLineActual(l.id);
    const bucketTotals = await computeBucketTotals(bucketId, lineActuals, allLines);
    const bucketLines = allLines.filter(l => l.bucketId === bucketId);
    res.json({
      ...formatBucket(bucket, bucketTotals),
      budgetLines: bucketLines.map(l => formatBudgetLine(l, lineActuals[l.id] || 0, bucket)),
    });
  } catch (err) { console.error(err); res.status(500).json({ error: "Internal server error" }); }
});

router.put("/:budgetId/buckets/:bucketId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const bucketId = parseInt(req.params.bucketId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { name, accountType, lastFourDigits, colour, icon, sortOrder } = req.body;
    const updates: any = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name;
    if (accountType !== undefined) updates.accountType = accountType;
    if (lastFourDigits !== undefined) updates.lastFourDigits = lastFourDigits;
    if (colour !== undefined) updates.colour = colour;
    if (icon !== undefined) updates.icon = icon;
    if (sortOrder !== undefined) updates.sortOrder = sortOrder;
    const [updated] = await db.update(bucketsTable).set(updates).where(eq(bucketsTable.id, bucketId)).returning();
    const allLines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId));
    const lineActuals: Record<number, number> = {};
    for (const l of allLines) lineActuals[l.id] = await computeLineActual(l.id);
    const t = await computeBucketTotals(bucketId, lineActuals, allLines);
    res.json(formatBucket(updated, t));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:budgetId/buckets/:bucketId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    await db.delete(bucketsTable).where(eq(bucketsTable.id, parseInt(req.params.bucketId)));
    res.json({ message: "Bucket deleted" });
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

// ─── Budget Lines ──────────────────────────────────────────────────────────────

router.get("/:budgetId/lines", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const lines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId)).orderBy(budgetLinesTable.sortOrder);
    const bucketsMap = await loadBucketsMap(budgetId);
    const result = await Promise.all(lines.map(async l => {
      const actual = await computeLineActual(l.id);
      return formatBudgetLine(l, actual, bucketsMap[l.bucketId ?? 0]);
    }));
    res.json(result);
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.post("/:budgetId/lines", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { bucketId, name, category, plannedAmount, sortOrder } = req.body;
    const [line] = await db.insert(budgetLinesTable).values({ budgetId, bucketId: bucketId || null, name, category: category || "other", plannedAmount: String(plannedAmount || 0), sortOrder: sortOrder || 0 }).returning();
    const bucketsMap = await loadBucketsMap(budgetId);
    res.status(201).json(formatBudgetLine(line, 0, bucketsMap[line.bucketId ?? 0]));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.get("/:budgetId/lines/:lineId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const lineId = parseInt(req.params.lineId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const [line] = await db.select().from(budgetLinesTable).where(and(eq(budgetLinesTable.id, lineId), eq(budgetLinesTable.budgetId, budgetId)));
    if (!line) { res.status(404).json({ error: "Budget line not found" }); return; }
    const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.budgetLineId, lineId)).orderBy(desc(transactionsTable.date));
    const actual = await computeLineActual(lineId);
    const bucketsMap = await loadBucketsMap(budgetId);
    res.json({
      ...formatBudgetLine(line, actual, bucketsMap[line.bucketId ?? 0]),
      transactions: txs.map(t => ({
        id: t.id, budgetLineId: t.budgetLineId, description: t.description,
        amount: parseFloat(t.amount), date: t.date, type: t.type, notes: t.notes, createdAt: t.createdAt,
      })),
    });
  } catch (err) { console.error(err); res.status(500).json({ error: "Internal server error" }); }
});

router.put("/:budgetId/lines/:lineId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const lineId = parseInt(req.params.lineId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    if (budget.isLocked) { res.status(403).json({ error: "Budget is locked. Planned amounts cannot be changed." }); return; }
    const { bucketId, name, category, plannedAmount, sortOrder } = req.body;
    const updates: any = { updatedAt: new Date() };
    if (bucketId !== undefined) updates.bucketId = bucketId;
    if (name !== undefined) updates.name = name;
    if (category !== undefined) updates.category = category;
    if (plannedAmount !== undefined) updates.plannedAmount = String(plannedAmount);
    if (sortOrder !== undefined) updates.sortOrder = sortOrder;
    const [updated] = await db.update(budgetLinesTable).set(updates).where(eq(budgetLinesTable.id, lineId)).returning();
    const actual = await computeLineActual(lineId);
    const bucketsMap = await loadBucketsMap(budgetId);
    res.json(formatBudgetLine(updated, actual, bucketsMap[updated.bucketId ?? 0]));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:budgetId/lines/:lineId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    await db.delete(budgetLinesTable).where(eq(budgetLinesTable.id, parseInt(req.params.lineId)));
    res.json({ message: "Budget line deleted" });
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

// ─── Transactions ──────────────────────────────────────────────────────────────

router.get("/:budgetId/lines/:lineId/transactions", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const lineId = parseInt(req.params.lineId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.budgetLineId, lineId)).orderBy(desc(transactionsTable.date));
    res.json(txs.map(t => ({ id: t.id, budgetLineId: t.budgetLineId, description: t.description, amount: parseFloat(t.amount), date: t.date, type: t.type, notes: t.notes, createdAt: t.createdAt })));
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.post("/:budgetId/lines/:lineId/transactions", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const lineId = parseInt(req.params.lineId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    if (budget.status === "closed") { res.status(403).json({ error: "Budget is closed." }); return; }
    const { description, amount, date, type, notes } = req.body;
    const [tx] = await db.insert(transactionsTable).values({ budgetLineId: lineId, description: description || "Transaction", amount: String(amount), date, type: type || "expense", notes }).returning();
    res.status(201).json({ id: tx.id, budgetLineId: tx.budgetLineId, description: tx.description, amount: parseFloat(tx.amount), date: tx.date, type: tx.type, notes: tx.notes, createdAt: tx.createdAt });
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.put("/:budgetId/lines/:lineId/transactions/:transactionId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const txId = parseInt(req.params.transactionId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    const { description, amount, date, type, notes } = req.body;
    const updates: any = {};
    if (description !== undefined) updates.description = description;
    if (amount !== undefined) updates.amount = String(amount);
    if (date !== undefined) updates.date = date;
    if (type !== undefined) updates.type = type;
    if (notes !== undefined) updates.notes = notes;
    const [updated] = await db.update(transactionsTable).set(updates).where(eq(transactionsTable.id, txId)).returning();
    res.json({ id: updated.id, budgetLineId: updated.budgetLineId, description: updated.description, amount: parseFloat(updated.amount), date: updated.date, type: updated.type, notes: updated.notes, createdAt: updated.createdAt });
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:budgetId/lines/:lineId/transactions/:transactionId", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable).where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }
    await db.delete(transactionsTable).where(eq(transactionsTable.id, parseInt(req.params.transactionId)));
    res.json({ message: "Transaction deleted" });
  } catch (err) { res.status(500).json({ error: "Internal server error" }); }
});

export default router;
