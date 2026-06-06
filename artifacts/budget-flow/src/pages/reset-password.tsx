import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Loader2, AlertCircle, CheckCircle, Eye, EyeOff, ArrowLeft, ShieldCheck } from "lucide-react";

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};
const onFocus = (e: React.FocusEvent<HTMLInputElement>) =>
  (e.target.style.borderColor = "var(--border-focus)");
const onBlur = (e: React.FocusEvent<HTMLInputElement>) =>
  (e.target.style.borderColor = "var(--border-strong)");

function getToken(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get("token") || "";
}

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "Contains a number", ok: /\d/.test(password) },
    { label: "Contains a letter", ok: /[a-zA-Z]/.test(password) },
  ];
  const score = checks.filter((c) => c.ok).length;
  const colours = ["var(--status-red)", "var(--status-amber)", "var(--status-amber)", "var(--status-green)"];
  const labels = ["", "Weak", "Fair", "Strong"];

  if (!password) return null;
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-1 flex-1 rounded-full transition-colors"
            style={{ backgroundColor: i < score ? colours[score] : "var(--bg-hover)" }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          {checks.map((c) => (
            <span key={c.label} className="text-[11px]" style={{ color: c.ok ? "var(--status-green)" : "var(--text-tertiary)" }}>
              {c.ok ? "✓" : "·"} {c.label}
            </span>
          ))}
        </div>
        {score > 0 && (
          <span className="text-[11px] font-medium shrink-0" style={{ color: colours[score] }}>
            {labels[score]}
          </span>
        )}
      </div>
    </div>
  );
}

export default function ResetPassword() {
  const [, setLocation] = useLocation();
  const [token] = useState(getToken);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  // Verify token on mount
  useEffect(() => {
    if (!token) {
      setTokenValid(false);
      setVerifying(false);
      return;
    }
    fetch(`/api/auth/verify-reset-token?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => setTokenValid(d.valid))
      .catch(() => setTokenValid(false))
      .finally(() => setVerifying(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirm) { setError("Passwords don't match."); return; }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
      } else {
        setSuccess(true);
        setTimeout(() => setLocation("/login"), 3000);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: "var(--bg-base)" }}>
      {/* Left: Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8" style={{ backgroundColor: "var(--bg-primary)" }}>
        <div className="w-full max-w-md space-y-8">
          {/* Logo */}
          <div className="flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-md flex items-center justify-center font-bold text-lg mb-6"
              style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
              BF
            </div>
            <h1 className="text-3xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Set new password
            </h1>
            <p className="mt-2" style={{ color: "var(--text-secondary)" }}>
              Choose a strong password for your account.
            </p>
          </div>

          {/* Loading: verifying token */}
          {verifying && (
            <div className="flex items-center justify-center py-8 gap-3" style={{ color: "var(--text-secondary)" }}>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Verifying your reset link…</span>
            </div>
          )}

          {/* Invalid / expired token */}
          {!verifying && !tokenValid && (
            <div className="space-y-5">
              <div
                className="p-5 rounded-xl border flex flex-col items-center text-center gap-3"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              >
                <AlertCircle className="w-10 h-10" style={{ color: "var(--status-red)" }} />
                <div>
                  <p className="text-base font-semibold mb-1" style={{ color: "var(--text-primary)" }}>
                    Link invalid or expired
                  </p>
                  <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                    This reset link has expired or already been used. Reset links are valid for 1 hour.
                  </p>
                </div>
              </div>
              <div className="text-center">
                <Link href="/forgot-password" className="text-sm font-medium underline" style={{ color: "var(--accent-blue)" }}>
                  Request a new reset link
                </Link>
              </div>
            </div>
          )}

          {/* Success */}
          {!verifying && tokenValid && success && (
            <div className="space-y-5">
              <div
                className="p-5 rounded-xl border flex flex-col items-center text-center gap-3"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              >
                <CheckCircle className="w-10 h-10" style={{ color: "var(--status-green)" }} />
                <div>
                  <p className="text-base font-semibold mb-1" style={{ color: "var(--text-primary)" }}>
                    Password updated!
                  </p>
                  <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                    Your password has been changed. Redirecting you to sign in…
                  </p>
                </div>
              </div>
              <div className="text-center">
                <Link href="/login" className="text-sm font-medium underline" style={{ color: "var(--accent-blue)" }}>
                  Sign in now
                </Link>
              </div>
            </div>
          )}

          {/* Form */}
          {!verifying && tokenValid && !success && (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="p-4 rounded-md flex items-center gap-3 border-l-[3px]"
                  style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-red)", color: "var(--text-primary)" }}>
                  <AlertCircle className="w-5 h-5 shrink-0" style={{ color: "var(--status-red)" }} />
                  <p className="text-sm">{error}</p>
                </div>
              )}

              {/* New password */}
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>
                  New password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-3 pr-12 rounded-md text-sm focus:outline-none transition-colors"
                    style={inputSt}
                    placeholder="At least 8 characters"
                    onFocus={onFocus}
                    onBlur={onBlur}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                    style={{ color: "var(--text-tertiary)" }}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <PasswordStrength password={password} />
              </div>

              {/* Confirm password */}
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>
                  Confirm new password
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    required
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className="w-full px-4 py-3 pr-12 rounded-md text-sm focus:outline-none transition-colors"
                    style={{
                      ...inputSt,
                      borderColor: confirm && confirm !== password ? "var(--status-red)" : "var(--border-strong)",
                    }}
                    placeholder="Repeat your password"
                    onFocus={onFocus}
                    onBlur={onBlur}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                    style={{ color: "var(--text-tertiary)" }}
                    tabIndex={-1}
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {confirm && confirm !== password && (
                  <p className="text-xs mt-1" style={{ color: "var(--status-red)" }}>Passwords don't match</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || password.length < 8 || password !== confirm}
                className="w-full py-3 px-4 rounded-md font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
                onMouseEnter={(e) => { if (!(e.currentTarget as HTMLButtonElement).disabled) (e.currentTarget as HTMLElement).style.backgroundColor = "#ffffff"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--text-primary)"; }}
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <><ShieldCheck className="w-4 h-4" /> Update password</>
                )}
              </button>

              <p className="text-center text-sm" style={{ color: "var(--text-secondary)" }}>
                <Link href="/login" className="inline-flex items-center gap-1 font-medium underline" style={{ color: "var(--accent-blue)" }}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to sign in
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>

      {/* Right: Quote panel */}
      <div className="hidden lg:flex lg:w-1/2 items-end p-12" style={{ backgroundColor: "#111111" }}>
        <div>
          <blockquote className="text-2xl font-medium leading-snug" style={{ color: "var(--text-primary)" }}>
            "Budget Flow finally gave me clarity. I know exactly what every dollar is doing and which card it belongs on."
          </blockquote>
          <p className="mt-4 font-medium" style={{ color: "var(--text-tertiary)" }}>
            Sarah T. &mdash; Early Adopter
          </p>
        </div>
      </div>
    </div>
  );
}
