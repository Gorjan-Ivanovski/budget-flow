import { Router } from "express";
import { db, budgetLinesTable, budgetsTable, bucketsTable, transactionsTable } from "@workspace/db";
import { eq, and, inArray, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import multer from "multer";
import { parse as csvParse } from "csv-parse/sync";
import { v4 as uuidv4 } from "uuid";

const router = Router();
router.use(requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ---------- helpers ----------

function normaliseAmount(debit: string | undefined, credit: string | undefined, amount: string | undefined): number | null {
  if (amount !== undefined && amount !== "") {
    const n = parseFloat(amount.replace(/[,$\s]/g, ""));
    if (!isNaN(n)) return n;
  }
  const d = debit !== undefined ? parseFloat(debit.replace(/[,$\s]/g, "")) : NaN;
  const c = credit !== undefined ? parseFloat(credit.replace(/[,$\s]/g, "")) : NaN;
  if (!isNaN(d) && d > 0) return -Math.abs(d);
  if (!isNaN(c) && c > 0) return Math.abs(c);
  return null;
}

function normaliseDate(raw: string): string | null {
  if (!raw) return null;
  raw = raw.trim();
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  // YYYY-MM-DD
  const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return raw;
  // MM/DD/YYYY
  const mdy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) return `${mdy[3]}-${mdy[1].padStart(2, "0")}-${mdy[2].padStart(2, "0")}`;
  return null;
}

const BANK_COLUMN_MAPS: Record<string, Record<string, string>> = {
  // CommBank, Westpac-style
  date: "date", description: "description", narrative: "description",
  "transaction details": "description", details: "description",
  debit: "debit", credit: "credit", amount: "amount",
};

function detectColumns(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const h of headers) {
    const key = h.toLowerCase().trim();
    if (BANK_COLUMN_MAPS[key]) mapping[h] = BANK_COLUMN_MAPS[key];
  }
  return mapping;
}

async function getUserBudgetLineIds(userId: number): Promise<number[]> {
  const rows = await db
    .select({ id: budgetLinesTable.id })
    .from(budgetLinesTable)
    .innerJoin(budgetsTable, eq(budgetLinesTable.budgetId, budgetsTable.id))
    .where(eq(budgetsTable.userId, userId));
  return rows.map((r) => r.id);
}

async function applyRuleSuggestions(
  userId: number,
  descriptions: string[]
): Promise<Record<string, number>> {
  if (descriptions.length === 0) return {};
  const rows = await db.execute(sql`
    SELECT merchant_pattern, budget_line_id FROM assignment_rules
    WHERE user_id = ${userId}
  `);
  const rules = rows.rows as { merchant_pattern: string; budget_line_id: number }[];
  const map: Record<string, number> = {};
  for (const desc of descriptions) {
    const lower = desc.toLowerCase();
    const match = rules.find((r) => lower.includes(r.merchant_pattern.toLowerCase()));
    if (match) map[desc] = match.budget_line_id;
  }
  return map;
}

// ---------- GET /api/inbox ----------
router.get("/", async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;
    const status = (req.query.status as string) || "pending";

    const rows = await db.execute(sql`
      SELECT it.*,
             bl.name AS budget_line_name,
             sbl.name AS suggested_line_name,
             b.name AS bucket_name
      FROM inbox_transactions it
      LEFT JOIN budget_lines bl ON bl.id = it.assigned_budget_line_id
      LEFT JOIN budget_lines sbl ON sbl.id = it.suggested_budget_line_id
      LEFT JOIN buckets b ON b.id = it.target_bucket_id
      WHERE it.user_id = ${userId}
        AND it.status = ${status}
      ORDER BY it.date DESC, it.id DESC
    `);

    res.json(rows.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- GET /api/inbox/count (pending count for badge) ----------
router.get("/count", async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;
    const rows = await db.execute(sql`
      SELECT COUNT(*) AS count FROM inbox_transactions
      WHERE user_id = ${userId} AND status = 'pending'
    `);
    res.json({ count: parseInt((rows.rows[0] as any).count, 10) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- POST /api/inbox/assign (single) ----------
router.post("/assign", async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;
    const { inboxId, budgetLineId } = req.body;
    if (!inboxId || !budgetLineId) {
      res.status(400).json({ error: "inboxId and budgetLineId required" });
      return;
    }

    // Verify ownership
    const [inbox] = await db.execute(sql`
      SELECT * FROM inbox_transactions WHERE id = ${inboxId} AND user_id = ${userId} AND status = 'pending'
    `).then((r) => r.rows as any[]);
    if (!inbox) { res.status(404).json({ error: "Inbox item not found" }); return; }

    const lineIds = await getUserBudgetLineIds(userId);
    if (!lineIds.includes(parseInt(budgetLineId))) {
      res.status(403).json({ error: "Not authorized" }); return;
    }

    // Get active budget for that line
    const [line] = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.id, parseInt(budgetLineId)));
    if (!line) { res.status(404).json({ error: "Budget line not found" }); return; }
    const [budget] = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.id, line.budgetId), eq(budgetsTable.userId, userId)));
    if (!budget || budget.status === "closed") {
      res.status(403).json({ error: "Budget is not active" }); return;
    }

    // Create transaction
    await db.insert(transactionsTable).values({
      budgetLineId: parseInt(budgetLineId),
      description: inbox.description,
      amount: String(Math.abs(inbox.amount)),
      date: inbox.date,
      type: inbox.amount < 0 ? "expense" : "expense",
      notes: null,
    });

    // Update inbox status
    await db.execute(sql`
      UPDATE inbox_transactions
      SET status = 'assigned', assigned_budget_line_id = ${budgetLineId}, assigned_at = NOW()
      WHERE id = ${inboxId}
    `);

    // Update/create assignment rule
    const merchant = (inbox.merchant_name || inbox.description).substring(0, 80);
    await db.execute(sql`
      INSERT INTO assignment_rules (user_id, merchant_pattern, budget_line_id, match_count)
      VALUES (${userId}, ${merchant}, ${budgetLineId}, 1)
      ON CONFLICT (user_id, merchant_pattern)
      DO UPDATE SET budget_line_id = ${budgetLineId}, match_count = assignment_rules.match_count + 1, updated_at = NOW()
    `);

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- POST /api/inbox/assign-bulk ----------
router.post("/assign-bulk", async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;
    const { inboxIds, budgetLineId } = req.body;
    if (!Array.isArray(inboxIds) || !budgetLineId) {
      res.status(400).json({ error: "inboxIds and budgetLineId required" }); return;
    }

    const lineIds = await getUserBudgetLineIds(userId);
    if (!lineIds.includes(parseInt(budgetLineId))) {
      res.status(403).json({ error: "Not authorized" }); return;
    }
    const [line] = await db.select().from(budgetLinesTable).where(eq(budgetLinesTable.id, parseInt(budgetLineId)));
    if (!line) { res.status(404).json({ error: "Budget line not found" }); return; }
    const [budget] = await db.select().from(budgetsTable)
      .where(and(eq(budgetsTable.id, line.budgetId), eq(budgetsTable.userId, userId)));
    if (!budget || budget.status === "closed") {
      res.status(403).json({ error: "Budget is not active" }); return;
    }

    const inboxRows = await db.execute(sql`
      SELECT * FROM inbox_transactions
      WHERE id = ANY(${inboxIds}::int[]) AND user_id = ${userId} AND status = 'pending'
    `).then((r) => r.rows as any[]);

    for (const inbox of inboxRows) {
      await db.insert(transactionsTable).values({
        budgetLineId: parseInt(budgetLineId),
        description: inbox.description,
        amount: String(Math.abs(inbox.amount)),
        date: inbox.date,
        type: "expense",
        notes: null,
      });
      const merchant = (inbox.merchant_name || inbox.description).substring(0, 80);
      await db.execute(sql`
        INSERT INTO assignment_rules (user_id, merchant_pattern, budget_line_id, match_count)
        VALUES (${userId}, ${merchant}, ${budgetLineId}, 1)
        ON CONFLICT (user_id, merchant_pattern)
        DO UPDATE SET budget_line_id = ${budgetLineId}, match_count = assignment_rules.match_count + 1, updated_at = NOW()
      `);
    }

    await db.execute(sql`
      UPDATE inbox_transactions
      SET status = 'assigned', assigned_budget_line_id = ${budgetLineId}, assigned_at = NOW()
      WHERE id = ANY(${inboxIds}::int[]) AND user_id = ${userId}
    `);

    res.json({ ok: true, assigned: inboxRows.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- POST /api/inbox/ignore ----------
router.post("/ignore", async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;
    const { inboxIds } = req.body;
    if (!Array.isArray(inboxIds) || inboxIds.length === 0) {
      res.status(400).json({ error: "inboxIds required" }); return;
    }

    await db.execute(sql`
      UPDATE inbox_transactions SET status = 'ignored'
      WHERE id = ANY(${inboxIds}::int[]) AND user_id = ${userId}
    `);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- POST /api/inbox/parse-csv (preview + detect columns) ----------
router.post("/parse-csv", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }
    const ext = req.file.originalname.split(".").pop()?.toLowerCase();
    if (!["csv"].includes(ext || "")) {
      res.status(400).json({ error: "Only CSV files are supported" }); return;
    }

    const text = req.file.buffer.toString("utf-8");
    const rows: string[][] = csvParse(text, { relax_quotes: true, skip_empty_lines: true });
    if (rows.length < 2) { res.status(400).json({ error: "File appears to be empty" }); return; }

    const headers: string[] = rows[0];
    const preview = rows.slice(1, 8).map((r) =>
      Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""]))
    );
    const detectedMapping = detectColumns(headers);

    res.json({ headers, preview, detectedMapping, totalRows: rows.length - 1 });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: "Failed to parse file. Please check the format." });
  }
});

// ---------- POST /api/inbox/import-csv ----------
router.post("/import-csv", upload.single("file"), async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;
    if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }

    const { bucketId, columnMapping, skipDuplicates = "true" } = req.body;
    if (!bucketId) { res.status(400).json({ error: "bucketId required" }); return; }

    // Verify bucket belongs to user
    const bucketRow = await db.execute(sql`
      SELECT bk.* FROM buckets bk
      INNER JOIN budgets bg ON bg.id = bk.budget_id
      WHERE bk.id = ${parseInt(bucketId)} AND bg.user_id = ${userId}
    `).then((r) => r.rows[0] as any);
    if (!bucketRow) { res.status(403).json({ error: "Bucket not found or not authorized" }); return; }

    // Parse mapping
    let mapping: Record<string, string> = {};
    try { mapping = JSON.parse(columnMapping || "{}"); } catch { mapping = {}; }

    const text = req.file.buffer.toString("utf-8");
    const rows: string[][] = csvParse(text, { relax_quotes: true, skip_empty_lines: true });
    if (rows.length < 2) { res.status(400).json({ error: "File appears to be empty" }); return; }

    const headers: string[] = rows[0];
    const dataRows = rows.slice(1);

    // Apply detected mapping if none provided
    if (Object.keys(mapping).length === 0) mapping = detectColumns(headers);

    // Reverse mapping: csvColumn → field
    const colFor = (field: string) =>
      headers.find((h) => mapping[h] === field);

    const dateCol = colFor("date");
    const descCol = colFor("description");
    const amountCol = colFor("amount");
    const debitCol = colFor("debit");
    const creditCol = colFor("credit");

    // Build import batch
    const batchId = uuidv4();
    const parsed: { date: string; description: string; amount: number }[] = [];

    for (const row of dataRows) {
      const rowObj = Object.fromEntries(headers.map((h, i) => [h, (row[i] ?? "").trim()]));
      const rawDate = dateCol ? rowObj[dateCol] : "";
      const rawDesc = descCol ? rowObj[descCol] : "";
      const rawAmt = amountCol ? rowObj[amountCol] : undefined;
      const rawDebit = debitCol ? rowObj[debitCol] : undefined;
      const rawCredit = creditCol ? rowObj[creditCol] : undefined;

      const date = normaliseDate(rawDate);
      if (!date || !rawDesc) continue;
      const amount = normaliseAmount(rawDebit, rawCredit, rawAmt);
      if (amount === null) continue;
      parsed.push({ date, description: rawDesc, amount });
    }

    if (parsed.length === 0) {
      res.status(400).json({ error: "No valid transactions found in file" }); return;
    }

    // Duplicate detection
    let skipped = 0;
    const toInsert: typeof parsed = [];
    for (const row of parsed) {
      if (skipDuplicates === "true") {
        const dup = await db.execute(sql`
          SELECT id FROM inbox_transactions
          WHERE user_id = ${userId}
            AND date = ${row.date}
            AND description = ${row.description}
            AND amount = ${row.amount}
          LIMIT 1
        `).then((r) => r.rows[0]);
        if (dup) { skipped++; continue; }
      }
      toInsert.push(row);
    }

    // Apply rule suggestions
    const suggestions = await applyRuleSuggestions(userId, toInsert.map((r) => r.description));

    // Batch insert
    for (const row of toInsert) {
      const suggestedLineId = suggestions[row.description] ?? null;
      await db.execute(sql`
        INSERT INTO inbox_transactions
          (user_id, source, target_bucket_id, date, description, amount, suggested_budget_line_id, status, import_batch_id)
        VALUES
          (${userId}, 'csv_import', ${parseInt(bucketId)}, ${row.date}, ${row.description}, ${row.amount}, ${suggestedLineId}, 'pending', ${batchId})
      `);
    }

    res.json({
      imported: toInsert.length,
      skipped,
      batchId,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- GET /api/inbox/budget-lines (for assignment dropdown) ----------
router.get("/budget-lines", async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;

    const rows = await db
      .select({
        id: budgetLinesTable.id,
        name: budgetLinesTable.name,
        category: budgetLinesTable.category,
        budgetId: budgetLinesTable.budgetId,
        bucketId: budgetLinesTable.bucketId,
        bucketName: bucketsTable.name,
        budgetStatus: budgetsTable.status,
      })
      .from(budgetLinesTable)
      .innerJoin(budgetsTable, eq(budgetLinesTable.budgetId, budgetsTable.id))
      .leftJoin(bucketsTable, eq(budgetLinesTable.bucketId, bucketsTable.id))
      .where(and(eq(budgetsTable.userId, userId), eq(budgetsTable.status, "active")));

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- GET /api/inbox/buckets (for CSV import target selection) ----------
router.get("/buckets", async (req, res) => {
  try {
    const session = req.session as any;
    const userId: number = session.userId;

    const rows = await db
      .select({
        id: bucketsTable.id,
        name: bucketsTable.name,
        accountType: bucketsTable.accountType,
        colour: bucketsTable.colour,
      })
      .from(bucketsTable)
      .innerJoin(budgetsTable, eq(bucketsTable.budgetId, budgetsTable.id))
      .where(and(eq(budgetsTable.userId, userId), eq(budgetsTable.status, "active")));

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
