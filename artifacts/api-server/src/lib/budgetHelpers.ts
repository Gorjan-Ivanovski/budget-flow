import { db, budgetsTable, incomeSourcesTable, bucketsTable, budgetLinesTable, transactionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// Compute actual spend for a budget line from its transactions
export async function computeLineActual(lineId: number): Promise<number> {
  const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.budgetLineId, lineId));
  const spent = txs.filter(t => t.type === "expense").reduce((s, t) => s + parseFloat(t.amount), 0);
  const refunded = txs.filter(t => t.type === "refund").reduce((s, t) => s + parseFloat(t.amount), 0);
  return spent - refunded;
}

// Compute all budget totals for a budget
export async function computeBudgetTotals(budgetId: number) {
  const incomeSources = await db.select().from(incomeSourcesTable).where(eq(incomeSourcesTable.budgetId, budgetId));
  const lines = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.budgetId, budgetId));

  const totalIncome = incomeSources
    .filter(i => i.includeInBudget)
    .reduce((sum, i) => sum + parseFloat(i.amount), 0);

  const totalAllocated = lines.reduce((sum, l) => sum + parseFloat(l.plannedAmount), 0);

  // Compute actual per line
  const lineActuals: Record<number, number> = {};
  let totalSpent = 0;
  for (const line of lines) {
    const actual = await computeLineActual(line.id);
    lineActuals[line.id] = actual;
    totalSpent += actual;
  }

  return {
    totalIncome,
    totalAllocated,
    totalSpent,
    unallocated: totalIncome - totalAllocated,
    remaining: totalIncome - totalSpent,
    lineActuals,
  };
}

// Compute bucket totals from budget lines
export async function computeBucketTotals(bucketId: number, lineActuals: Record<number, number>, lines: any[]) {
  const bucketLines = lines.filter(l => l.bucketId === bucketId);
  const totalAllocated = bucketLines.reduce((s, l) => s + parseFloat(l.plannedAmount), 0);
  const totalSpent = bucketLines.reduce((s, l) => s + (lineActuals[l.id] || 0), 0);
  return {
    totalAllocated,
    totalSpent,
    remaining: totalAllocated - totalSpent,
    budgetLineCount: bucketLines.length,
  };
}

export function formatBucket(bucket: any, totals: { totalAllocated: number; totalSpent: number; remaining: number; budgetLineCount: number }) {
  return {
    id: bucket.id,
    budgetId: bucket.budgetId,
    name: bucket.name,
    accountType: bucket.accountType,
    lastFourDigits: bucket.lastFourDigits,
    totalAllocated: totals.totalAllocated,
    totalSpent: totals.totalSpent,
    remaining: totals.remaining,
    budgetLineCount: totals.budgetLineCount,
    colour: bucket.colour,
    icon: bucket.icon,
    sortOrder: bucket.sortOrder,
    createdAt: bucket.createdAt,
  };
}

export function formatBudgetLine(line: any, actual: number, bucket?: any) {
  const planned = parseFloat(line.plannedAmount);
  return {
    id: line.id,
    budgetId: line.budgetId,
    bucketId: line.bucketId ?? null,
    bucketName: bucket?.name ?? null,
    bucketAccountType: bucket?.accountType ?? null,
    name: line.name,
    category: line.category,
    plannedAmount: planned,
    actualAmount: actual,
    remaining: planned - actual,
    isOverspent: actual > planned,
    sortOrder: line.sortOrder,
    createdAt: line.createdAt,
  };
}

export function formatIncomeSource(income: any) {
  return {
    id: income.id,
    budgetId: income.budgetId,
    name: income.name,
    amount: parseFloat(income.amount),
    includeInBudget: income.includeInBudget,
    frequency: income.frequency,
    createdAt: income.createdAt,
  };
}

export function formatTransaction(tx: any) {
  return {
    id: tx.id,
    budgetLineId: tx.budgetLineId,
    description: tx.description,
    amount: parseFloat(tx.amount),
    date: tx.date,
    type: tx.type,
    notes: tx.notes,
    createdAt: tx.createdAt,
  };
}

export function formatBudget(budget: any, totals: ReturnType<typeof computeBudgetTotals> extends Promise<infer T> ? T : never) {
  return {
    id: budget.id,
    name: budget.name,
    periodType: budget.periodType,
    startDate: budget.startDate,
    endDate: budget.endDate,
    status: budget.status,
    isLocked: budget.isLocked,
    totalIncome: totals.totalIncome,
    totalAllocated: totals.totalAllocated,
    totalSpent: totals.totalSpent,
    unallocated: totals.unallocated,
    remaining: totals.remaining,
    createdAt: budget.createdAt,
  };
}
