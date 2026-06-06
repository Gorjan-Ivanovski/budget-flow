import { useListBudgets } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { Link } from "wouter";
import { FileText, ChevronRight, Calendar, TrendingUp } from "lucide-react";

function periodLabel(p: string) {
  if (p === "fortnightly") return "FORTNIGHTLY";
  if (p === "weekly") return "WEEKLY";
  if (p === "monthly") return "MONTHLY";
  return p.toUpperCase();
}

function formatDateRange(start: string, end: string) {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
  return `${new Date(start).toLocaleDateString("en-AU", opts)} — ${new Date(end).toLocaleDateString("en-AU", opts)}`;
}

export default function Reports() {
  const { data: budgets, isLoading } = useListBudgets();
  const closed = budgets?.filter(b => b.status === "closed") ?? [];

  if (isLoading) {
    return (
      <div className="p-8 text-center animate-pulse text-sm" style={{ color: "var(--text-tertiary)" }}>
        Loading reports…
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>Period Reports</h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-tertiary)" }}>
          Closed budget periods — click any row to view the full report.
        </p>
      </div>

      {closed.length === 0 ? (
        <div
          className="rounded-md border p-10 text-center"
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ backgroundColor: "var(--bg-active)" }}
          >
            <FileText className="w-5 h-5" style={{ color: "var(--text-tertiary)" }} />
          </div>
          <p className="text-sm font-medium mb-1" style={{ color: "var(--text-primary)" }}>No closed periods yet</p>
          <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
            Once you close a budget period, it will appear here as a report you can review.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {closed.map(b => {
            const utilisationPct = b.totalAllocated > 0 ? (b.totalSpent / b.totalAllocated) * 100 : 0;
            const netColor = b.remaining >= 0 ? "var(--status-green)" : "var(--status-red)";
            return (
              <Link key={b.id} href={`/reports/${b.id}`}>
                <div
                  className="rounded-md border p-4 flex items-center gap-4 cursor-pointer transition-colors"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-elevated)"}
                >
                  <div
                    className="w-9 h-9 rounded flex items-center justify-center shrink-0"
                    style={{ backgroundColor: "var(--bg-active)" }}
                  >
                    <FileText className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{b.name}</span>
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                        style={{ color: "var(--text-tertiary)", borderColor: "var(--border-default)", backgroundColor: "var(--bg-base)" }}
                      >
                        {periodLabel(b.periodType)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Calendar className="w-3 h-3" style={{ color: "var(--text-tertiary)" }} />
                      <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                        {formatDateRange(b.startDate, b.endDate)}
                      </span>
                    </div>
                  </div>

                  <div className="hidden sm:flex items-center gap-6 text-right shrink-0">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide mb-0.5" style={{ color: "var(--text-tertiary)" }}>Spent</p>
                      <p className="text-sm font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(b.totalSpent)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide mb-0.5" style={{ color: "var(--text-tertiary)" }}>Remaining</p>
                      <p className="text-sm font-semibold tabular-nums" style={{ color: netColor }}>{formatCurrency(b.remaining)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide mb-0.5" style={{ color: "var(--text-tertiary)" }}>Utilisation</p>
                      <p className="text-sm font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                        {utilisationPct.toFixed(0)}%
                      </p>
                    </div>
                  </div>

                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--text-tertiary)" }} />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {closed.length > 0 && (
        <p className="text-xs text-center" style={{ color: "var(--text-tertiary)" }}>
          {closed.length} closed period{closed.length !== 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}
