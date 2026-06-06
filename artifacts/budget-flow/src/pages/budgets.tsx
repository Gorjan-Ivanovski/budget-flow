import { useListBudgets, useGetActiveBudget } from "@workspace/api-client-react";
import { Link } from "wouter";
import { formatCurrency, cn } from "@/lib/utils";
import { Calendar, CheckCircle2, Lock } from "lucide-react";

export default function Budgets() {
  const { data: activeBudget } = useGetActiveBudget();
  const { data: budgets, isLoading } = useListBudgets();

  if (isLoading || !budgets) return <div className="p-8 text-center animate-pulse text-sm" style={{ color: "var(--text-tertiary)" }}>Loading budgets…</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>Budget History</h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>View and manage past budget periods.</p>
      </div>

      <div className="space-y-3">
        {budgets.map((budget) => {
          const isActive = budget.status === "active";
          return (
            <div
              key={budget.id}
              className="rounded-md border p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 transition-colors"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: isActive ? "var(--accent-blue)" : "var(--border-default)",
              }}
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: isActive ? "var(--accent-blue)" : "var(--bg-active)" }}>
                  <Calendar className="w-5 h-5" style={{ color: isActive ? "#fff" : "var(--text-tertiary)" }} />
                </div>
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="font-semibold text-base" style={{ color: "var(--text-primary)" }}>{budget.name}</h3>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide" style={{ backgroundColor: "var(--bg-active)", color: "var(--status-green)" }}>
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    )}
                    {budget.status === "closed" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide" style={{ backgroundColor: "var(--bg-active)", color: "var(--text-tertiary)" }}>
                        <Lock className="w-3 h-3" /> Closed
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                    {new Date(budget.startDate).toLocaleDateString("en-AU")} – {new Date(budget.endDate).toLocaleDateString("en-AU")}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-8 w-full md:w-auto">
                <div className="text-center">
                  <p className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Allocated</p>
                  <p className="font-semibold tabular-nums text-sm" style={{ color: "var(--text-primary)" }}>{formatCurrency(budget.totalAllocated)}</p>
                </div>
                <div className="text-center">
                  <p className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Spent</p>
                  <p className="font-semibold tabular-nums text-sm" style={{ color: "var(--text-primary)" }}>{formatCurrency(budget.totalSpent)}</p>
                </div>
                <div className="text-center">
                  <p className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Left</p>
                  <p className="font-semibold tabular-nums text-sm" style={{ color: budget.remaining < 0 ? "var(--status-red)" : "var(--status-green)" }}>
                    {formatCurrency(budget.remaining)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
