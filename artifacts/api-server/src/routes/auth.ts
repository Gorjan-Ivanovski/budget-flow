import { Router } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { hashPassword, verifyPassword } from "../lib/auth";
import { requireAuth } from "../middlewares/requireAuth";
import { sql } from "drizzle-orm";
import crypto from "crypto";
import nodemailer from "nodemailer";

// ---------- email helper ----------

function getAppUrl(): string {
  return process.env.APP_URL || "http://localhost:19731";
}

async function sendResetEmail(to: string, resetUrl: string): Promise<boolean> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST) return false;

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT || "587"),
    secure: SMTP_PORT === "465",
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  });

  await transporter.sendMail({
    from: SMTP_FROM || "Budget Flow <noreply@budgetflow.app>",
    to,
    subject: "Reset your Budget Flow password",
    text: `You requested a password reset. Click the link below to set a new password:\n\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't request this, you can safely ignore this email.`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px;">
        <div style="margin-bottom:24px;">
          <span style="background:#fff;color:#000;font-weight:700;font-size:14px;padding:6px 10px;border-radius:6px;">BF</span>
        </div>
        <h2 style="margin:0 0 8px;font-size:22px;">Reset your password</h2>
        <p style="color:#666;margin:0 0 24px;">Click the button below to set a new password. This link expires in 1 hour.</p>
        <a href="${resetUrl}" style="display:inline-block;background:#3b82f6;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Reset password</a>
        <p style="color:#999;font-size:12px;margin-top:24px;">If you didn't request this, ignore this email. Your password won't change.</p>
      </div>
    `,
  });
  return true;
}

const router = Router();

router.get("/me", requireAuth, async (req, res) => {
  try {
    const session = req.session as any;
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      currency: user.currency,
      defaultPayCycle: user.defaultPayCycle,
      onboardingCompleted: user.onboardingCompleted,
      openingBalance: parseFloat(user.openingBalance as string ?? "0"),
      createdAt: user.createdAt,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/register", async (req, res) => {
  try {
    const { name, email, password, defaultPayCycle } = req.body;
    if (!name || !email || !password) {
      res.status(400).json({ error: "name, email, and password are required" });
      return;
    }
    const existing = await db.select().from(usersTable).where(eq(usersTable.email, email));
    if (existing.length > 0) {
      res.status(400).json({ error: "Email already in use" });
      return;
    }
    const passwordHash = hashPassword(password);
    const [user] = await db.insert(usersTable).values({
      name,
      email,
      passwordHash,
      defaultPayCycle: defaultPayCycle || "fortnightly",
      currency: "AUD",
      onboardingCompleted: false,
    }).returning();
    const session = req.session as any;
    session.userId = user.id;
    res.status(201).json({
      id: user.id,
      name: user.name,
      email: user.email,
      currency: user.currency,
      defaultPayCycle: user.defaultPayCycle,
      onboardingCompleted: user.onboardingCompleted,
      createdAt: user.createdAt,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: "email and password are required" });
      return;
    }
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email));
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    const session = req.session as any;
    session.userId = user.id;
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      currency: user.currency,
      defaultPayCycle: user.defaultPayCycle,
      onboardingCompleted: user.onboardingCompleted,
      createdAt: user.createdAt,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ message: "Logged out" });
  });
});

// ---------- POST /auth/forgot-password ----------
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) { res.status(400).json({ error: "Email is required" }); return; }

    // Always respond OK regardless of whether the email exists (security: don't reveal whether an account exists)
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase().trim()));

    if (user) {
      // Expire any existing tokens for this user
      await db.execute(sql`
        UPDATE password_reset_tokens SET used_at = NOW()
        WHERE user_id = ${user.id} AND used_at IS NULL
      `);

      // Generate secure token
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await db.execute(sql`
        INSERT INTO password_reset_tokens (user_id, token, expires_at)
        VALUES (${user.id}, ${token}, ${expiresAt.toISOString()})
      `);

      const resetPath = `/reset-password?token=${token}`;
      const resetUrl = `${getAppUrl()}${resetPath}`;
      const emailSent = await sendResetEmail(user.email, resetUrl).catch(() => false);

      // In dev (no SMTP), return the path so the SPA can navigate to it directly
      if (!emailSent) {
        res.json({ ok: true, devResetUrl: resetPath });
        return;
      }
    }

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- POST /auth/reset-password ----------
router.post("/reset-password", async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) { res.status(400).json({ error: "Token and password are required" }); return; }
    if (password.length < 8) { res.status(400).json({ error: "Password must be at least 8 characters" }); return; }

    const [row] = await db.execute(sql`
      SELECT * FROM password_reset_tokens
      WHERE token = ${token}
        AND used_at IS NULL
        AND expires_at > NOW()
    `).then((r) => r.rows as any[]);

    if (!row) {
      res.status(400).json({ error: "This reset link is invalid or has expired." }); return;
    }

    // Update password
    await db.update(usersTable)
      .set({ passwordHash: hashPassword(password) } as any)
      .where(eq(usersTable.id, row.user_id));

    // Mark token used
    await db.execute(sql`
      UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ${row.id}
    `);

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ---------- GET /auth/verify-reset-token ----------
router.get("/verify-reset-token", async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) { res.status(400).json({ valid: false }); return; }
    const [row] = await db.execute(sql`
      SELECT id FROM password_reset_tokens
      WHERE token = ${token as string}
        AND used_at IS NULL
        AND expires_at > NOW()
    `).then((r) => r.rows as any[]);
    res.json({ valid: !!row });
  } catch (err) {
    res.status(500).json({ valid: false });
  }
});

router.put("/profile", requireAuth, async (req, res) => {
  try {
    const session = req.session as any;
    const { name, email, currency, defaultPayCycle, currentPassword, newPassword, openingBalance } = req.body;
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    const updates: Partial<typeof user> = {};
    if (name) updates.name = name;
    if (email) updates.email = email;
    if (currency) updates.currency = currency;
    if (defaultPayCycle) updates.defaultPayCycle = defaultPayCycle;
    if (openingBalance !== undefined) (updates as any).openingBalance = String(openingBalance);
    if (newPassword) {
      if (!currentPassword || !verifyPassword(currentPassword, user.passwordHash)) {
        res.status(400).json({ error: "Current password is incorrect" });
        return;
      }
      (updates as any).passwordHash = hashPassword(newPassword);
    }
    const [updated] = await db.update(usersTable).set(updates as any).where(eq(usersTable.id, session.userId)).returning();
    res.json({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      currency: updated.currency,
      defaultPayCycle: updated.defaultPayCycle,
      onboardingCompleted: updated.onboardingCompleted,
      openingBalance: parseFloat(updated.openingBalance as string ?? "0"),
      createdAt: updated.createdAt,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
