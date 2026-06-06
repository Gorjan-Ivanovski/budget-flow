import { useRoute } from "wouter";
import { useGetBucket, useGetActiveBudget } from "@workspace/api-client-react";
import { Link } from "wouter";
import { formatCurrency, cn } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";
import { LineProgressBar } from "@/components/line-progress-bar";

export default function AccountDetail() {
  const [, params] = useRoute("/accounts/:bucketId");
  const { data: budget } = useGetActiveBudget();
  const { data: account, isLoading } = useGetBucket(budget?.id || 0, Number(params?.bucketId || 0), {
    query: { enabled: !!(budget?.id && params?.bucketId) }
  });

  if (isLoading || !account) {
    return <div className="p-8 text-center animate-pulse text-sm" style={{ color: "var(--text-tertiary)" }}>Loading account…</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <Link href="/" className="inline-flex items-center gap-2 text-sm transition-colors" style={{ color: "var(--text-secondary)" }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; }}
      >
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </Link>

      {/* Header */}
      <div className="rounded-md border p-6 flex flex-col md:flex-row gap-6 justify-between items-start md:items-center" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: account.colour }} />
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: "var(--text-tertiary)" }}>
              {account.accountType.replace(/_/g, ' ')}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-semibold" style={{ color: "var(--text-primary)" }}>{account.name}</h1>
          {account.lastFourDigits && (
            <p className="text-base font-mono mt-1" style={{ color: "var(--text-secondary)" }}>•••• {account.lastFourDigits}</p>
          )}
        </div>

        <div className="rounded-md p-5 min-w-[220px] border" style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-default)" }}>
          <p className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Total needed this period</p>
          <p className="text-3xl font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(account.totalAllocated)}</p>
          <div className="mt-3 flex justify-between text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
            <span>Spent: <span className="tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(account.totalSpent)}</span></span>
            <span style={{ color: account.remaining < 0 ? "var(--status-red)" : "var(--status-green)" }}>
              Left: {formatCurrency(account.remaining)}
            </span>
          </div>
        </div>
      </div>

      {/* Budget lines */}
      <div>
        <h2 className="text-lg font-semibold mb-4" style={{ color: "var(--text-primary)" }}>Assigned Budget Lines</h2>

        {account.budgetLines?.length === 0 ? (
          <div className="text-center py-12 rounded-md border border-dashed" style={{ borderColor: "var(--border-strong)" }}>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>No budget lines are assigned to this account yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {account.budgetLines?.map((line) => {
              const progress = line.plannedAmount > 0 ? (line.actualAmount / line.plannedAmount) * 100 : 0;
              const isOver = line.isOverspent;
              const isWarning = progress >= 80 && !isOver;

              return (
                <Link key={line.id} href={`/lines/${line.id}`}>
                  <div className="rounded-md p-4 border cursor-pointer transition-colors group flex flex-col h-full" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-focus)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-default)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-elevated)"; }}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <h3 className="text-sm font-semibold transition-colors" style={{ color: "var(--text-primary)" }}>{line.name}</h3>
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ml-2 shrink-0" style={{ backgroundColor: "var(--bg-active)", color: "var(--text-tertiary)" }}>
                        {line.category}
                      </span>
                    </div>

                    <div className="mt-auto">
                      <div className="flex justify-between items-end mb-2">
                        <div>
                          <p className="text-base font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(line.actualAmount)}</p>
                          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>of {formatCurrency(line.plannedAmount)}</p>
                        </div>
                        <p className="text-xs font-semibold tabular-nums" style={{ color: isOver ? "var(--status-red)" : isWarning ? "var(--status-amber)" : "var(--status-green)" }}>
                          {isOver ? `Over ${formatCurrency(Math.abs(line.remaining))}` : `${formatCurrency(line.remaining)} left`}
                        </p>
                      </div>
                      <LineProgressBar planned={line.plannedAmount} actual={line.actualAmount} height="h-1.5" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
