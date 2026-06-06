import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import { Loader2, AlertCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};
const onFocusInput = (e: React.FocusEvent<HTMLInputElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-focus)"; };
const onBlurInput  = (e: React.FocusEvent<HTMLInputElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-strong)"; };

export default function Login() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { mutate: login, isPending, error } = useLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login({ data: { email, password } }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] }); setLocation("/"); }
    });
  };

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: "var(--bg-base)" }}>
      {/* Left side - Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8" style={{ backgroundColor: "var(--bg-primary)" }}>
        <div className="w-full max-w-md space-y-8">
          <div className="flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-md flex items-center justify-center font-bold text-lg mb-6" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
              BF
            </div>
            <h1 className="text-3xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>Welcome back</h1>
            <p className="mt-2" style={{ color: "var(--text-secondary)" }}>Plan every line. Track every account.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-4 rounded-md flex items-center gap-3 border-l-[3px]" style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-red)", color: "var(--text-primary)" }}>
                <AlertCircle className="w-5 h-5 shrink-0" style={{ color: "var(--status-red)" }} />
                <p className="text-sm">{(error as any)?.message || "Invalid credentials. Please try again."}</p>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>Email address</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-md text-sm focus:outline-none transition-colors"
                  style={inputSt} placeholder="name@example.com"
                  onFocus={onFocusInput} onBlur={onBlurInput}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Password</label>
                  <Link href="/forgot-password" className="text-xs font-medium" style={{ color: "var(--accent-blue)" }}>
                    Forgot password?
                  </Link>
                </div>
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 rounded-md text-sm focus:outline-none transition-colors"
                  style={inputSt} placeholder="••••••••"
                  onFocus={onFocusInput} onBlur={onBlurInput}
                />
              </div>
            </div>

            <button type="submit" disabled={isPending}
              className="w-full py-3 px-4 rounded-md font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center"
              style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
              onMouseEnter={(e) => { if (!(e.currentTarget as HTMLButtonElement).disabled) (e.currentTarget as HTMLElement).style.backgroundColor = "#ffffff"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--text-primary)"; }}
            >
              {isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Sign in to your account"}
            </button>
          </form>

          <p className="text-center text-sm" style={{ color: "var(--text-secondary)" }}>
            Don't have an account?{' '}
            <Link href="/register" className="font-semibold underline" style={{ color: "var(--accent-blue)" }}>Create one now</Link>
          </p>
        </div>
      </div>

      {/* Right side */}
      <div className="hidden lg:flex lg:w-1/2 items-end p-12" style={{ backgroundColor: "#111111" }}>
        <div>
          <blockquote className="text-2xl font-medium leading-snug" style={{ color: "var(--text-primary)" }}>
            "Budget Flow finally gave me clarity. I know exactly what every dollar is doing and which card it belongs on."
          </blockquote>
          <p className="mt-4 font-medium" style={{ color: "var(--text-tertiary)" }}>Sarah T. &mdash; Early Adopter</p>
        </div>
      </div>
    </div>
  );
}
