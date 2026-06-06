import { Router } from "express";
import { db, budgetsTable, bucketsTable, budgetLinesTable, transactionsTable, incomeSourcesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { computeBudgetTotals, computeLineActual, formatIncomeSource } from "../lib/budgetHelpers";

const router = Router();
router.use(requireAuth);

function fmtCurrency(n: number) {
  return n.toLocaleString("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

router.get("/:budgetId/overview", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);
    const [budget] = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }

    const lines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId));
    const buckets = await db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budgetId));
    const bucketsMap = Object.fromEntries(buckets.map(b => [b.id, b]));

    const lineActuals: Record<number, number> = {};
    for (const l of lines) lineActuals[l.id] = await computeLineActual(l.id);

    const categoryMap: Record<string, { planned: number; actual: number }> = {};
    for (const l of lines) {
      const cat = l.category;
      if (!categoryMap[cat]) categoryMap[cat] = { planned: 0, actual: 0 };
      categoryMap[cat].planned += parseFloat(l.plannedAmount);
      categoryMap[cat].actual += lineActuals[l.id] || 0;
    }
    const totalActual = Object.values(lineActuals).reduce((s, v) => s + v, 0);
    const categoryBreakdown = Object.entries(categoryMap).map(([category, vals]) => ({
      category,
      planned: vals.planned,
      actual: vals.actual,
      percentage: totalActual > 0 ? Math.round((vals.actual / totalActual) * 100) : 0,
    }));

    const budgetLineComparison = lines.map(l => ({
      lineName: l.name,
      bucketName: bucketsMap[l.bucketId ?? 0]?.name ?? "Unassigned",
      planned: parseFloat(l.plannedAmount),
      actual: lineActuals[l.id] || 0,
      isOverspent: (lineActuals[l.id] || 0) > parseFloat(l.plannedAmount),
    }));

    const bucketActuals: Record<number, number> = {};
    const bucketAllocated: Record<number, number> = {};
    for (const l of lines) {
      if (l.bucketId) {
        bucketActuals[l.bucketId] = (bucketActuals[l.bucketId] || 0) + (lineActuals[l.id] || 0);
        bucketAllocated[l.bucketId] = (bucketAllocated[l.bucketId] || 0) + parseFloat(l.plannedAmount);
      }
    }
    const bucketBreakdown = buckets.map(b => ({
      bucketName: b.name,
      accountType: b.accountType,
      totalAllocated: bucketAllocated[b.id] || 0,
      totalSpent: bucketActuals[b.id] || 0,
      remaining: (bucketAllocated[b.id] || 0) - (bucketActuals[b.id] || 0),
    }));

    const overspentLines = lines
      .filter(l => (lineActuals[l.id] || 0) > parseFloat(l.plannedAmount))
      .map(l => l.name);

    const totalSaved = lines
      .filter(l => l.category === "savings")
      .reduce((s, l) => s + (lineActuals[l.id] || 0), 0);

    res.json({ budgetId, categoryBreakdown, budgetLineComparison, bucketBreakdown, overspentLines, totalSaved });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/history", async (req, res) => {
  try {
    const session = req.session as any;
    const budgets = await db.select().from(budgetsTable)
      .where(eq(budgetsTable.userId, session.userId))
      .orderBy(desc(budgetsTable.startDate))
      .limit(12);

    const history = await Promise.all(budgets.map(async (b) => {
      const totals = await computeBudgetTotals(b.id);
      const savingsLines = await db.select().from(budgetLinesTable)
        .where(and(eq(budgetLinesTable.budgetId, b.id)));
      let totalSaved = 0;
      for (const l of savingsLines.filter(l => l.category === "savings")) {
        totalSaved += await computeLineActual(l.id);
      }
      return {
        budgetId: b.id,
        name: b.name,
        period: `${b.startDate} – ${b.endDate}`,
        totalIncome: totals.totalIncome,
        totalAllocated: totals.totalAllocated,
        totalSpent: totals.totalSpent,
        totalSaved,
      };
    }));

    res.json(history);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:budgetId/period", async (req, res) => {
  try {
    const session = req.session as any;
    const budgetId = parseInt(req.params.budgetId);

    const [budget] = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.id, budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(404).json({ error: "Budget not found" }); return; }

    const [lines, buckets, incomeSources] = await Promise.all([
      db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId)),
      db.select().from(bucketsTable).where(eq(bucketsTable.budgetId, budgetId)),
      db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budgetId)),
    ]);

    const bucketsMap = Object.fromEntries(buckets.map(b => [b.id, b]));

    const lineActuals: Record<number, number> = {};
    await Promise.all(lines.map(async l => { lineActuals[l.id] = await computeLineActual(l.id); }));

    const totalIncome = incomeSources.filter(i => i.includeInBudget).reduce((s, i) => s + parseFloat(i.amount), 0);
    const totalAllocated = lines.reduce((s, l) => s + parseFloat(l.plannedAmount), 0);
    const totalSpent = Object.values(lineActuals).reduce((s, v) => s + v, 0);
    const remaining = totalIncome - totalSpent;
    const unallocated = totalIncome - totalAllocated;
    const utilisationRate = totalAllocated > 0 ? (totalSpent / totalAllocated) * 100 : 0;

    const variances = lines.map(l => {
      const planned = parseFloat(l.plannedAmount);
      const actual = lineActuals[l.id] || 0;
      if (planned > 0) return Math.abs(actual - planned) / planned * 100;
      return actual > 0 ? 100 : 0;
    });
    const avgVariance = variances.length > 0 ? variances.reduce((s, v) => s + v, 0) / variances.length : 0;
    const healthScore = Math.max(0, Math.min(100, 100 - avgVariance));

    const lineData = lines.map(l => {
      const planned = parseFloat(l.plannedAmount);
      const actual = lineActuals[l.id] || 0;
      const variance = actual - planned;
      const variancePct = planned > 0 ? (variance / planned) * 100 : (actual > 0 ? 100 : 0);
      let status: string;
      if (actual === 0 && planned > 0) status = "unspent";
      else if (actual > planned) status = "over";
      else if (variancePct < -20) status = "under";
      else status = "on_target";
      return {
        id: l.id,
        name: l.name,
        category: l.category,
        bucketName: bucketsMap[l.bucketId ?? 0]?.name ?? "Unassigned",
        planned,
        actual,
        variance,
        variancePct,
        status,
      };
    });

    const sortedByVariance = [...lineData].sort((a, b) => Math.abs(b.variancePct) - Math.abs(a.variancePct));
    const sortedByPlanned = [...lineData].sort((a, b) => b.planned - a.planned);

    const categoryMap: Record<string, { planned: number; actual: number }> = {};
    for (const l of lines) {
      const cat = l.category;
      if (!categoryMap[cat]) categoryMap[cat] = { planned: 0, actual: 0 };
      categoryMap[cat].planned += parseFloat(l.plannedAmount);
      categoryMap[cat].actual += lineActuals[l.id] || 0;
    }
    const categoryBreakdown = Object.entries(categoryMap)
      .map(([category, vals]) => ({
        category,
        planned: vals.planned,
        actual: vals.actual,
        percentage: totalSpent > 0 ? (vals.actual / totalSpent) * 100 : 0,
      }))
      .sort((a, b) => b.actual - a.actual);

    const bucketData = buckets.map(b => {
      const bucketLines = lines.filter(l => l.bucketId === b.id);
      const allocated = bucketLines.reduce((s, l) => s + parseFloat(l.plannedAmount), 0);
      const spent = bucketLines.reduce((s, l) => s + (lineActuals[l.id] || 0), 0);
      return {
        id: b.id,
        name: b.name,
        accountType: b.accountType,
        colour: b.colour,
        lineCount: bucketLines.length,
        totalAllocated: allocated,
        totalSpent: spent,
        remaining: allocated - spent,
        utilisationPct: allocated > 0 ? (spent / allocated) * 100 : 0,
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent);

    const topOverspent = [...lineData]
      .filter(l => l.status === "over")
      .sort((a, b) => b.variance - a.variance)
      .slice(0, 5);

    const topUnderspent = [...lineData]
      .filter(l => l.status === "under")
      .sort((a, b) => a.variance - b.variance)
      .slice(0, 5);

    const zeroActivityLines = lineData.filter(l => l.status === "unspent");

    const insights: { type: string; text: string }[] = [];

    if (totalSpent > totalIncome && totalIncome > 0) {
      insights.push({ type: "alert", text: `You spent ${fmtCurrency(totalSpent - totalIncome)} more than you earned this period. Review high-spend lines to identify areas to cut.` });
    }
    const overLines = lineData.filter(l => l.variancePct > 20);
    for (const l of overLines.slice(0, 2)) {
      insights.push({ type: "alert", text: `${l.name} was over budget by ${l.variancePct.toFixed(0)}%. Consider increasing the allocation or reducing spending in this area.` });
    }
    const bigUnderLines = lineData.filter(l => l.variancePct < -50 && l.planned > 0);
    for (const l of bigUnderLines.slice(0, 2)) {
      insights.push({ type: "warning", text: `${l.name} had ${Math.abs(l.variancePct).toFixed(0)}% of its allocation unused. Consider reducing this line and reallocating the funds.` });
    }
    if (zeroActivityLines.length >= 3) {
      insights.push({ type: "warning", text: `${zeroActivityLines.length} budget lines had no transactions recorded. Consistent tracking is key to accurate reporting.` });
    }
    if (unallocated > totalIncome * 0.05 && unallocated > 0) {
      insights.push({ type: "warning", text: `You had ${fmtCurrency(unallocated)} unallocated this period. Assigning all income to a budget line ensures complete visibility.` });
    }
    if (utilisationRate >= 90 && utilisationRate <= 110) {
      insights.push({ type: "positive", text: `Your budget was well-utilised at ${utilisationRate.toFixed(0)}%. Your allocations closely matched your actual needs.` });
    }
    if (healthScore >= 80) {
      insights.push({ type: "positive", text: `Your Budget Health Score of ${Math.round(healthScore)} reflects spending that closely matched your plan this period.` });
    }

    const pastBudgets = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.userId, session.userId), eq(budgetsTable.status, "closed")))
      .orderBy(desc(budgetsTable.startDate))
      .limit(8);

    const history = await Promise.all(pastBudgets.map(async b => {
      const totals = await computeBudgetTotals(b.id);
      const bLines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, b.id));
      const bVars = bLines.map(l => {
        const planned = parseFloat(l.plannedAmount);
        const actual = totals.lineActuals[l.id] || 0;
        if (planned > 0) return Math.abs(actual - planned) / planned * 100;
        return actual > 0 ? 100 : 0;
      });
      const bAvg = bVars.length > 0 ? bVars.reduce((s, v) => s + v, 0) / bVars.length : 0;
      return {
        budgetId: b.id,
        name: b.name,
        startDate: b.startDate,
        endDate: b.endDate,
        totalAllocated: totals.totalAllocated,
        totalSpent: totals.totalSpent,
        healthScore: Math.round(Math.max(0, Math.min(100, 100 - bAvg))),
      };
    }));

    res.json({
      budget: { id: budget.id, name: budget.name, periodType: budget.periodType, startDate: budget.startDate, endDate: budget.endDate, status: budget.status },
      summary: { totalIncome, totalAllocated, totalSpent, remaining, unallocated, utilisationRate },
      healthScore: Math.round(healthScore),
      lines: sortedByVariance,
      linesForChart: sortedByPlanned.slice(0, 12),
      categoryBreakdown,
      buckets: bucketData,
      incomeSources: incomeSources.map(formatIncomeSource),
      topOverspent,
      topUnderspent,
      zeroActivityLines,
      insights: insights.slice(0, 6),
      history: history.filter(h => h.budgetId !== budgetId),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
