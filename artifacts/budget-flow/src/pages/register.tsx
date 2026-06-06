import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useRegister } from "@workspace/api-client-react";
import { Loader2, AlertCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};
const onFocusInput = (e: React.FocusEvent<HTMLInputElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-focus)"; };
const onBlurInput  = (e: React.FocusEvent<HTMLInputElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-strong)"; };

export default function Register() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { mutate: register, isPending, error } = useRegister();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [paycycle, setPaycycle] = useState<"weekly" | "fortnightly" | "monthly">("fortnightly");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    register({ data: { name, email, password, defaultPayCycle: paycycle } }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] }); setLocation("/onboarding"); }
    });
  };

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: "var(--bg-base)" }}>
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8" style={{ backgroundColor: "var(--bg-primary)" }}>
        <div className="w-full max-w-md space-y-8">
          <div className="flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-md flex items-center justify-center font-bold text-lg mb-6" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
              BF
            </div>
            <h1 className="text-3xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>Create your account</h1>
            <p className="mt-2" style={{ color: "var(--text-secondary)" }}>Start taking control of your finances today.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-4 rounded-md flex items-center gap-3 border-l-[3px]" style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-red)", color: "var(--text-primary)" }}>
                <AlertCircle className="w-5 h-5 shrink-0" style={{ color: "var(--status-red)" }} />
                <p className="text-sm">{(error as any)?.message || "Failed to create account. Please try again."}</p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>Full name</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3 rounded-md text-sm focus:outline-none transition-colors" style={inputSt}
                placeholder="Jane Doe" onFocus={onFocusInput} onBlur={onBlurInput}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>Email address</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-md text-sm focus:outline-none transition-colors" style={inputSt}
                placeholder="jane@example.com" onFocus={onFocusInput} onBlur={onBlurInput}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>Password</label>
              <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-md text-sm focus:outline-none transition-colors" style={inputSt}
                placeholder="••••••••" onFocus={onFocusInput} onBlur={onBlurInput}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-3" style={{ color: "var(--text-primary)" }}>How often are you paid?</label>
              <div className="grid grid-cols-3 gap-3">
                {["weekly", "fortnightly", "monthly"].map((cycle) => (
                  <button key={cycle} type="button" onClick={() => setPaycycle(cycle as any)}
                    className="py-2.5 px-2 rounded-md text-sm font-semibold capitalize border transition-colors"
                    style={paycycle === cycle
                      ? { borderColor: "var(--accent-blue)", color: "var(--accent-blue)", backgroundColor: "var(--bg-active)" }
                      : { borderColor: "var(--border-strong)", color: "var(--text-secondary)", backgroundColor: "transparent" }}
                  >
                    {cycle}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" disabled={isPending}
              className="w-full py-3 px-4 rounded-md font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center"
              style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
              onMouseEnter={(e) => { if (!(e.currentTarget as HTMLButtonElement).disabled) (e.currentTarget as HTMLElement).style.backgroundColor = "#ffffff"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--text-primary)"; }}
            >
              {isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Create account"}
            </button>
          </form>

          <p className="text-center text-sm" style={{ color: "var(--text-secondary)" }}>
            Already have an account?{' '}
            <Link href="/login" className="font-semibold underline" style={{ color: "var(--accent-blue)" }}>Sign in</Link>
          </p>
        </div>
      </div>

      <div className="hidden lg:flex lg:w-1/2 items-end p-12" style={{ backgroundColor: "#111111" }}>
        <div>
          <blockquote className="text-2xl font-medium leading-snug" style={{ color: "var(--text-primary)" }}>
            "Finally, a tool that models my real accounts. I don't just know what I'm spending, I know exactly which card pays for it."
          </blockquote>
          <p className="mt-4 font-medium" style={{ color: "var(--text-tertiary)" }}>David K. &mdash; Early Adopter</p>
        </div>
      </div>
    </div>
  );
}
