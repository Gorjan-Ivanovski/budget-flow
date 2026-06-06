import { Router } from "express";
import { db, budgetLinesTable, budgetsTable, transactionsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();
router.use(requireAuth);

// Quick-add transaction — select budget line directly
router.post("/quick", async (req, res) => {
  try {
    const session = req.session as any;
    const { budgetLineId, description, amount, date, type, notes } = req.body;
    if (!budgetLineId || !amount || !date) {
      res.status(400).json({ error: "budgetLineId, amount, and date are required" });
      return;
    }

    // Verify budget line belongs to user
    const [line] = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.id, budgetLineId));
    if (!line) { res.status(404).json({ error: "Budget line not found" }); return; }

    const [budget] = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.id, line.budgetId), eq(budgetsTable.userId, session.userId)));
    if (!budget) { res.status(403).json({ error: "Not authorized" }); return; }
    if (budget.status === "closed") { res.status(403).json({ error: "Budget is closed" }); return; }

    const [tx] = await db.insert(transactionsTable).values({
      budgetLineId,
      description: description || "Quick transaction",
      amount: String(amount),
      date,
      type: type || "expense",
      notes,
    }).returning();

    res.status(201).json({
      id: tx.id,
      budgetLineId: tx.budgetLineId,
      description: tx.description,
      amount: parseFloat(tx.amount),
      date: tx.date,
      type: tx.type,
      notes: tx.notes,
      createdAt: tx.createdAt,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
