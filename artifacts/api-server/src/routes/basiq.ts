import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();
router.use(requireAuth);

const BASIQ_API = "https://au-api.basiq.io";
const API_KEY = process.env.BASIQ_API_KEY!;

// ── Token cache (in-memory, server-access token valid ~60min) ──
let cachedToken: { token: string; expiresAt: number } | null = null;

async function getServerToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.token;
  }
  const res = await fetch(`${BASIQ_API}/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${API_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "basiq-version": "3.0",
    },
    body: "scope=SERVER_ACCESS",
  });
  if (!res.ok) throw new Error(`Basiq token error: ${res.status}`);
  const data = await res.json() as { access_token: string; expires_in: number };
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cachedToken.token;
}

async function getOrCreateBasiqUser(userId: number, email: string): Promise<string> {
  // Check if we already have a Basiq user ID stored
  const row = await db.execute(sql`SELECT basiq_user_id FROM users WHERE id = ${userId}`);
  const existing = (row.rows[0] as any)?.basiq_user_id as string | null;
  if (existing) return existing;

  // Create a new Basiq user
  const token = await getServerToken();
  const res = await fetch(`${BASIQ_API}/users`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "basiq-version": "3.0",
    },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Basiq create user error: ${res.status} ${err}`);
  }
  const data = await res.json() as { id: string };

  // Store basiq_user_id on our user record
  await db.execute(sql`UPDATE users SET basiq_user_id = ${data.id} WHERE id = ${userId}`);
  return data.id;
}

// GET /api/basiq/status — returns connection status for the current user
router.get("/status", async (req, res) => {
  try {
    const session = req.session as any;
    const row = await db.execute(sql`SELECT email, basiq_user_id FROM users WHERE id = ${session.userId}`);
    const user = row.rows[0] as any;
    if (!user?.basiq_user_id) {
      res.json({ connected: false, basiqUserId: null, connections: [] });
      return;
    }

    const token = await getServerToken();
    const connectionsRes = await fetch(`${BASIQ_API}/users/${user.basiq_user_id}/connections`, {
      headers: { Authorization: `Bearer ${token}`, "basiq-version": "3.0" },
    });
    if (!connectionsRes.ok) {
      res.json({ connected: false, basiqUserId: user.basiq_user_id, connections: [] });
      return;
    }
    const data = await connectionsRes.json() as { data?: any[] };
    const connections = (data.data || []).map((c: any) => ({
      id: c.id,
      institutionId: c.institution?.id,
      institutionName: c.institution?.name,
      status: c.status,
      lastUsed: c.lastUsed,
    }));
    res.json({ connected: connections.length > 0, basiqUserId: user.basiq_user_id, connections });
  } catch (err: any) {
    console.error("Basiq status error:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/basiq/connect — creates Basiq user if needed + returns consent URL
router.post("/connect", async (req, res) => {
  try {
    const session = req.session as any;
    const userRow = await db.execute(sql`SELECT email FROM users WHERE id = ${session.userId}`);
    const email = (userRow.rows[0] as any)?.email;
    if (!email) { res.status(404).json({ error: "User not found" }); return; }

    const basiqUserId = await getOrCreateBasiqUser(session.userId, email);

    // Generate auth link (consent UI URL)
    const token = await getServerToken();
    const authLinkRes = await fetch(`${BASIQ_API}/users/${basiqUserId}/auth_link`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "basiq-version": "3.0",
      },
      body: JSON.stringify({}),
    });
    if (!authLinkRes.ok) {
      const err = await authLinkRes.text();
      throw new Error(`Basiq auth link error: ${authLinkRes.status} ${err}`);
    }
    const linkData = await authLinkRes.json() as { links: { public: string } };
    res.json({ url: linkData.links.public, basiqUserId });
  } catch (err: any) {
    console.error("Basiq connect error:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/basiq/sync — pull transactions from all connections and push to inbox
router.post("/sync", async (req, res) => {
  try {
    const session = req.session as any;
    const row = await db.execute(sql`SELECT basiq_user_id FROM users WHERE id = ${session.userId}`);
    const basiqUserId = (row.rows[0] as any)?.basiq_user_id as string | null;
    if (!basiqUserId) {
      res.status(400).json({ error: "No Basiq account linked. Please connect your bank first." });
      return;
    }

    const token = await getServerToken();

    // Fetch accounts
    const accountsRes = await fetch(`${BASIQ_API}/users/${basiqUserId}/accounts`, {
      headers: { Authorization: `Bearer ${token}`, "basiq-version": "3.0" },
    });
    if (!accountsRes.ok) throw new Error(`Basiq accounts error: ${accountsRes.status}`);
    const accountsData = await accountsRes.json() as { data?: any[] };
    const accounts = accountsData.data || [];

    if (accounts.length === 0) {
      res.json({ imported: 0, message: "No accounts found. Make sure you have connected a bank successfully." });
      return;
    }

    // Fetch transactions for all accounts (last 90 days)
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    let allTxs: any[] = [];

    for (const account of accounts) {
      let url: string | null = `${BASIQ_API}/users/${basiqUserId}/transactions?filter=account.id.eq('${account.id}'),transaction.postDate.gteq('${since}')`;
      while (url) {
        const txRes = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, "basiq-version": "3.0" },
        });
        if (!txRes.ok) break;
        const txData = await txRes.json() as { data?: any[]; links?: { next?: string } };
        allTxs = allTxs.concat(txData.data || []);
        url = txData.links?.next || null;
      }
    }

    // De-duplicate by basiq transaction id before inserting
    let imported = 0;
    for (const tx of allTxs) {
      // Skip credits (positive amounts) — only import debits as expenses
      const amount = parseFloat(tx.amount);
      if (isNaN(amount)) continue;

      const absAmount = Math.abs(amount);
      const txDate = tx.postDate || tx.transactionDate || new Date().toISOString().split("T")[0];
      const description = tx.description || tx.enrich?.merchantName || "Bank transaction";
      const basiqTxId = tx.id;
      const accountName = accounts.find((a: any) => a.id === tx.account?.id)?.name || "Bank account";

      // Check for existing inbox entry with this basiq ID (stored in external_id)
      const exists = await db.execute(
        sql`SELECT id FROM inbox_transactions WHERE external_id = ${basiqTxId}`
      );
      if ((exists.rows as any[]).length > 0) continue;

      await db.execute(sql`
        INSERT INTO inbox_transactions 
          (user_id, date, description, amount, source, raw_data, external_id, account_hint, status)
        VALUES
          (${session.userId}, ${txDate}, ${description}, ${absAmount}, 'basiq', 
           ${JSON.stringify(tx)}::jsonb, ${basiqTxId}, ${accountName}, 'pending')
        ON CONFLICT (external_id) DO NOTHING
      `);
      imported++;
    }

    res.json({ imported, total: allTxs.length, accounts: accounts.length });
  } catch (err: any) {
    console.error("Basiq sync error:", err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/basiq/disconnect — removes the Basiq link from our user record
router.delete("/disconnect", async (req, res) => {
  try {
    const session = req.session as any;
    await db.execute(sql`UPDATE users SET basiq_user_id = NULL WHERE id = ${session.userId}`);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
