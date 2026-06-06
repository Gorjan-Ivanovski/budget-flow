import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Loader2, AlertCircle, CheckCircle, ArrowLeft, Mail } from "lucide-react";

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};
const onFocus = (e: React.FocusEvent<HTMLInputElement>) =>
  (e.target.style.borderColor = "var(--border-focus)");
const onBlur = (e: React.FocusEvent<HTMLInputElement>) =>
  (e.target.style.borderColor = "var(--border-strong)");

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [devUrl, setDevUrl] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
      } else {
        setSubmitted(true);
        // Dev mode: if no SMTP configured, the server returns the reset URL directly
        if (data.devResetUrl) setDevUrl(data.devResetUrl);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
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
              Reset your password
            </h1>
            <p className="mt-2" style={{ color: "var(--text-secondary)" }}>
              Enter your email and we'll send you a reset link.
            </p>
          </div>

          {!submitted ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="p-4 rounded-md flex items-center gap-3 border-l-[3px]"
                  style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-red)", color: "var(--text-primary)" }}>
                  <AlertCircle className="w-5 h-5 shrink-0" style={{ color: "var(--status-red)" }} />
                  <p className="text-sm">{error}</p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-md text-sm focus:outline-none transition-colors"
                  style={inputSt}
                  placeholder="name@example.com"
                  onFocus={onFocus}
                  onBlur={onBlur}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-md font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
                onMouseEnter={(e) => { if (!(e.currentTarget as HTMLButtonElement).disabled) (e.currentTarget as HTMLElement).style.backgroundColor = "#ffffff"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--text-primary)"; }}
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <>
                  <Mail className="w-4 h-4" />
                  Send reset link
                </>}
              </button>

              <p className="text-center text-sm" style={{ color: "var(--text-secondary)" }}>
                <Link href="/login" className="inline-flex items-center gap-1 font-medium underline" style={{ color: "var(--accent-blue)" }}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to sign in
                </Link>
              </p>
            </form>
          ) : (
            <div className="space-y-5">
              <div
                className="p-5 rounded-xl border flex flex-col items-center text-center gap-3"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              >
                <CheckCircle className="w-10 h-10" style={{ color: "var(--status-green)" }} />
                <div>
                  <p className="text-base font-semibold mb-1" style={{ color: "var(--text-primary)" }}>
                    Check your email
                  </p>
                  <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                    If an account exists for <strong>{email}</strong>, you'll receive a reset link shortly. It expires in 1 hour.
                  </p>
                </div>
              </div>

              {/* Dev mode: show the link directly when no email is configured */}
              {devUrl && (
                <div
                  className="p-4 rounded-lg border space-y-2"
                  style={{ backgroundColor: "rgba(59,130,246,0.06)", borderColor: "rgba(59,130,246,0.25)" }}
                >
                  <p className="text-xs font-semibold" style={{ color: "var(--accent-blue)" }}>
                    Development mode — email not configured
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Click the link below to reset your password:
                  </p>
                  <Link
                    href={devUrl}
                    className="text-xs break-all underline"
                    style={{ color: "var(--accent-blue)" }}
                  >
                    {typeof window !== "undefined" ? window.location.origin + devUrl : devUrl}
                  </Link>
                </div>
              )}

              <p className="text-center text-sm" style={{ color: "var(--text-secondary)" }}>
                <Link href="/login" className="inline-flex items-center gap-1 font-medium underline" style={{ color: "var(--accent-blue)" }}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to sign in
                </Link>
              </p>
            </div>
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
