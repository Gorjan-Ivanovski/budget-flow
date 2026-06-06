import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { useGetActiveBudget } from "@workspace/api-client-react";
import { formatCurrency, cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Plus,
  CreditCard,
  Wallet,
  Building2,
  Banknote,
  CircleDollarSign,
  AlertCircle,
  ChevronRight,
  CalendarDays,
  Lock,
  LockOpen,
  MoreHorizontal,
  XCircle,
  RefreshCw,
  X,
  CheckCircle2,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
} from "recharts";
import { LineProgressBar } from "@/components/line-progress-bar";

const ACCOUNT_ICONS: Record<string, any> = {
  credit_card: CreditCard,
  debit_card: Wallet,
  bank_account: Building2,
  cash: Banknote,
  other: CircleDollarSign,
};

const CATEGORY_COLORS: Record<string, string> = {
  housing:       "#14b8a6",
  groceries:     "#f59e0b",
  transport:     "#6366f1",
  bills:         "#3b82f6",
  savings:       "#10b981",
  debt:          "#ef4444",
  discretionary: "#ec4899",
  sinking_fund:  "#8b5cf6",
  insurance:     "#f97316",
  subscriptions: "#06b6d4",
  other:         "#94a3b8",
};

const CATEGORY_LABELS: Record<string, string> = {
  housing: "Housing", groceries: "Groceries", transport: "Transport",
  bills: "Bills", savings: "Savings", debt: "Debt",
  discretionary: "Discretionary", sinking_fund: "Sinking Fund",
  insurance: "Insurance", subscriptions: "Subscriptions", other: "Other",
};

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function calcEndDate(startDate: string, periodType: string): string {
  if (periodType === "weekly")      return addDays(startDate, 6);
  if (periodType === "fortnightly") return addDays(startDate, 13);
  const d = new Date(startDate);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split("T")[0];
}

function EditPayCycleDates({ budget }: { budget: any }) {
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState(budget.startDate?.split("T")[0] ?? "");
  const [endDate, setEndDate] = useState(budget.endDate?.split("T")[0] ?? "");
  const [autoCalc, setAutoCalc] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleOpen = (isOpen: boolean) => {
    if (isOpen) { setStartDate(budget.startDate?.split("T")[0] ?? ""); setEndDate(budget.endDate?.split("T")[0] ?? ""); setAutoCalc(true); }
    setOpen(isOpen);
  };
  const handleStartChange = (val: string) => { setStartDate(val); if (autoCalc && val) setEndDate(calcEndDate(val, budget.periodType)); };

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/budgets/${budget.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ startDate, endDate }) });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || "Failed to update pay cycle"); }
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Pay cycle updated" }); setOpen(false); },
    onError: (err: Error) => { toast({ title: "Error", description: err.message, variant: "destructive" }); },
  });

  const cycleLength = startDate && endDate ? Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1 : null;

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger asChild>
        <button className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-transparent transition-all" style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.borderColor = "var(--border-default)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; (e.currentTarget as HTMLElement).style.borderColor = "transparent"; }}
          title="Edit pay cycle dates"
        >
          <CalendarDays className="w-3.5 h-3.5" /> Edit dates
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm p-6">
        <DialogHeader className="mb-4">
          <DialogTitle className="text-xl font-semibold">Pay Cycle Dates</DialogTitle>
          <p className="text-sm mt-1 capitalize" style={{ color: "var(--text-secondary)" }}>{budget.periodType} cycle &mdash; {budget.name}</p>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>Start date</label>
            <Input type="date" value={startDate} onChange={(e) => handleStartChange(e.target.value)} className="h-10" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>End date</label>
              <button type="button" onClick={() => { const next = !autoCalc; setAutoCalc(next); if (next && startDate) setEndDate(calcEndDate(startDate, budget.periodType)); }}
                className={cn("text-xs font-medium px-2 py-0.5 rounded transition-colors", autoCalc ? "bg-primary/10 text-primary" : "")}
                style={!autoCalc ? { color: "var(--text-secondary)" } : {}}
              >
                {autoCalc ? "Auto-calculated" : "Set manually"}
              </button>
            </div>
            <Input type="date" value={endDate} onChange={(e) => { setAutoCalc(false); setEndDate(e.target.value); }} className="h-10" min={startDate} />
          </div>
          {cycleLength !== null && startDate && endDate && (
            <p className="text-xs px-3 py-2 rounded-md" style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-hover)" }}>
              This cycle spans <strong style={{ color: "var(--text-primary)" }}>{cycleLength} day{cycleLength !== 1 ? "s" : ""}</strong>{" "}
              ({new Date(startDate).toLocaleDateString("en-AU", { day: "numeric", month: "short" })} to{" "}
              {new Date(endDate).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })})
            </p>
          )}
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending || !startDate || !endDate || endDate < startDate} className="w-full h-10 text-sm font-medium" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
            {mutation.isPending ? "Saving…" : "Save dates"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BudgetControls({ budget, onRolloverNow }: { budget: any; onRolloverNow?: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"close" | "rollover" | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setConfirmAction(null); } };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const lockMutation = useMutation({
    mutationFn: async (locked: boolean) => {
      const res = await fetch(`/api/budgets/${budget.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ isLocked: locked }) });
      if (!res.ok) throw new Error("Failed to update");
      return res.json();
    },
    onSuccess: (_, locked) => { queryClient.invalidateQueries(); toast({ title: locked ? "Budget locked" : "Budget unlocked" }); setOpen(false); },
    onError: () => toast({ title: "Could not update budget", variant: "destructive" }),
  });

  const closeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/budgets/${budget.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ status: "closed" }) });
      if (!res.ok) throw new Error("Failed to close budget");
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Budget period closed" }); setOpen(false); setConfirmAction(null); },
    onError: () => toast({ title: "Could not close budget", variant: "destructive" }),
  });

  const rolloverNowMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/budgets/${budget.id}/rollover-now`, { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error("Failed to start new period");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries();
      const label = data.periodType === "weekly" ? "weekly" : data.periodType === "fortnightly" ? "fortnightly" : "monthly";
      toast({ title: `New ${label} period started`, description: "Previous period has been closed and saved to Reports." });
      setOpen(false); setConfirmAction(null); onRolloverNow?.();
    },
    onError: () => toast({ title: "Could not start new period", variant: "destructive" }),
  });

  const menuItemClass = "w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium transition-colors text-left";

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => { setOpen((o) => !o); setConfirmAction(null); }}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-transparent transition-all"
        style={{ color: "var(--text-secondary)" }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.borderColor = "var(--border-default)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; (e.currentTarget as HTMLElement).style.borderColor = "transparent"; }}
        title="Budget options"
      >
        <MoreHorizontal className="w-3.5 h-3.5" /> Manage
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 w-56 rounded-md border z-50 overflow-hidden animate-in slide-in-from-top-2 duration-150" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-strong)", boxShadow: "var(--shadow-md)" }}>
          {!confirmAction ? (
            <>
              <div className="px-3 pt-2.5 pb-1">
                <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: "var(--text-tertiary)" }}>Budget Options</p>
              </div>
              <button onClick={() => lockMutation.mutate(!budget.isLocked)} disabled={lockMutation.isPending}
                className={menuItemClass} style={{ color: "var(--text-primary)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
              >
                {budget.isLocked
                  ? <><LockOpen className="w-4 h-4" style={{ color: "var(--text-secondary)" }} /> Unlock budget</>
                  : <><Lock className="w-4 h-4" style={{ color: "var(--text-secondary)" }} /> Lock budget</>}
              </button>
              <div className="border-t" style={{ borderColor: "var(--border-default)" }} />
              <button onClick={() => setConfirmAction("rollover")} className={menuItemClass} style={{ color: "var(--accent-blue)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
              >
                <RefreshCw className="w-4 h-4" /> Close &amp; Start New Period
              </button>
              <div className="border-t" style={{ borderColor: "var(--border-default)" }} />
              <button onClick={() => setConfirmAction("close")} className={menuItemClass} style={{ color: "var(--status-red)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
              >
                <XCircle className="w-4 h-4" /> Close period only
              </button>
            </>
          ) : confirmAction === "rollover" ? (
            <div className="p-4 space-y-3">
              <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Start a new period now?</p>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>This closes the current period and immediately starts a fresh one with all your budget lines copied over.</p>
              <div className="flex gap-2">
                <button onClick={() => rolloverNowMutation.mutate()} disabled={rolloverNowMutation.isPending}
                  className="flex-1 px-3 py-2 rounded-md text-xs font-medium transition-colors disabled:opacity-50"
                  style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
                >
                  {rolloverNowMutation.isPending ? "Starting…" : "Yes, start new period"}
                </button>
                <button onClick={() => setConfirmAction(null)} className="px-3 py-2 rounded-md text-xs font-medium transition-colors border"
                  style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                >Cancel</button>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Close this period?</p>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>This marks the budget as closed with no new period created.</p>
              <div className="flex gap-2">
                <button onClick={() => closeMutation.mutate()} disabled={closeMutation.isPending}
                  className="flex-1 px-3 py-2 rounded-md text-xs font-medium transition-colors disabled:opacity-50"
                  style={{ backgroundColor: "var(--status-red)", color: "#fff" }}
                >
                  {closeMutation.isPending ? "Closing…" : "Yes, close it"}
                </button>
                <button onClick={() => setConfirmAction(null)} className="px-3 py-2 rounded-md text-xs font-medium transition-colors border"
                  style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                >Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { data: budget, isLoading, refetch } = useGetActiveBudget();
  const [view, setView] = useState<"lines" | "accounts">("lines");
  const [rolloverBanner, setRolloverBanner] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    fetch("/api/budgets/auto-rollover", { method: "POST", credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.rolledOver) {
          const label = data.periodType === "weekly" ? "weekly" : data.periodType === "fortnightly" ? "fortnightly" : "monthly";
          setRolloverBanner(`Your new ${label} budget has started. Previous period has been closed and saved to Reports.`);
          queryClient.invalidateQueries();
        }
      })
      .catch(() => {});
  }, []);

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-8 rounded w-40" style={{ backgroundColor: "var(--bg-elevated)" }} />
        <div className="flex gap-8">
          {[1,2,3,4].map((i) => <div key={i} className="h-14 w-32 rounded" style={{ backgroundColor: "var(--bg-elevated)" }} />)}
        </div>
        <div className="h-64 rounded" style={{ backgroundColor: "var(--bg-elevated)" }} />
      </div>
    );
  }

  if (!budget) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>No active budget</h2>
        <p className="mt-2" style={{ color: "var(--text-secondary)" }}>It looks like you don't have an active budget for this period.</p>
        <Link href="/budgets" className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-medium transition-colors" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
          Manage Budgets
        </Link>
      </div>
    );
  }

  const { totalIncome, totalAllocated, totalSpent, remaining, unallocated, budgetLines, buckets } = budget;

  const accountChartData = buckets.map((b) => ({ name: b.name, value: b.totalAllocated > 0 ? b.totalAllocated : 0, color: b.colour })).filter((d) => d.value > 0);

  const categoryTotals: Record<string, { planned: number; actual: number }> = {};
  for (const line of budgetLines) {
    const cat = line.category ?? "other";
    if (!categoryTotals[cat]) categoryTotals[cat] = { planned: 0, actual: 0 };
    categoryTotals[cat].planned += line.plannedAmount ?? 0;
    categoryTotals[cat].actual += line.actualAmount ?? 0;
  }
  const categoryChartData = Object.entries(categoryTotals).map(([cat, vals]) => ({ name: CATEGORY_LABELS[cat] ?? cat, cat, planned: vals.planned, actual: vals.actual, color: CATEGORY_COLORS[cat] ?? CATEGORY_COLORS.other })).sort((a, b) => b.planned - a.planned);

  const tooltipStyle = { backgroundColor: "var(--bg-elevated)", border: "1px solid var(--border-strong)", borderRadius: "6px", fontSize: "13px", color: "var(--text-primary)" };
  const tooltipLabelStyle = { color: "var(--text-secondary)", marginBottom: "2px", fontSize: "12px" };
  const tooltipItemStyle = { color: "var(--text-primary)", padding: 0 };

  return (
    <div className="space-y-6 pb-10">
      {/* Rollover banner */}
      {rolloverBanner && (
        <div className="rounded-md p-3 flex items-start gap-3 border-l-[3px]" style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-green)", borderTop: "1px solid var(--border-default)", borderRight: "1px solid var(--border-default)", borderBottom: "1px solid var(--border-default)" }}>
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--status-green)" }} />
          <p className="flex-1 text-sm" style={{ color: "var(--text-primary)" }}>{rolloverBanner}</p>
          <button onClick={() => setRolloverBanner(null)} className="shrink-0 transition-colors" style={{ color: "var(--text-tertiary)" }}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>Dashboard</h1>
            {budget.isLocked && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--status-amber)", color: "var(--status-amber)" }}>
                <Lock className="w-3 h-3" /> Locked
              </span>
            )}
          </div>
          <div className="mt-1 text-sm flex items-center gap-2 flex-wrap" style={{ color: "var(--text-secondary)" }}>
            <span>
              {new Date(budget.startDate).toLocaleDateString("en-AU", { month: "short", day: "numeric" })} &mdash;{" "}
              {new Date(budget.endDate).toLocaleDateString("en-AU", { month: "short", day: "numeric", year: "numeric" })}
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-widest" style={{ backgroundColor: "var(--bg-hover)", color: "var(--text-tertiary)" }}>
              {budget.periodType}
            </span>
            <EditPayCycleDates budget={budget} />
            <BudgetControls budget={budget} onRolloverNow={() => setRolloverBanner(null)} />
          </div>
        </div>
      </div>

      {/* Unallocated notice */}
      {unallocated > 0 && (
        <div className="rounded-md p-3 flex items-center gap-3 border-l-[3px]" style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-amber)", borderTop: "1px solid var(--border-default)", borderRight: "1px solid var(--border-default)", borderBottom: "1px solid var(--border-default)" }}>
          <AlertCircle className="w-4 h-4 shrink-0" style={{ color: "var(--status-amber)" }} />
          <p className="flex-1 text-sm" style={{ color: "var(--text-primary)" }}>
            <strong className="font-semibold">{formatCurrency(unallocated)}</strong> <span style={{ color: "var(--text-secondary)" }}>of income is not yet assigned to a budget line.</span>
          </p>
          <Link href="/lines" className="shrink-0 text-xs font-medium underline underline-offset-2 transition-colors" style={{ color: "var(--accent-blue)" }}>
            Allocate now
          </Link>
        </div>
      )}

      {/* Summary panel */}
      <div className="flex flex-wrap gap-x-8 gap-y-4 px-6 py-4 rounded-md border" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-1" style={{ color: "var(--text-tertiary)" }}>Income</p>
          <p className="text-[22px] font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalIncome)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-1" style={{ color: "var(--text-tertiary)" }}>Allocated</p>
          <p className="text-[22px] font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalAllocated)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-1" style={{ color: "var(--text-tertiary)" }}>Spent</p>
          <p className="text-[22px] font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalSpent)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-1" style={{ color: "var(--text-tertiary)" }}>Remaining</p>
          <p className="text-[22px] font-semibold tabular-nums" style={{ color: remaining < 0 ? "var(--status-red)" : "var(--status-green)" }}>{formatCurrency(remaining)}</p>
        </div>
        {unallocated > 0 && (
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-1" style={{ color: "var(--text-tertiary)" }}>Unallocated</p>
            <p className="text-[22px] font-semibold tabular-nums" style={{ color: "var(--status-amber)" }}>{formatCurrency(unallocated)}</p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b" style={{ borderColor: "var(--border-default)" }}>
        {(["lines", "accounts"] as const).map((tab) => (
          <button key={tab} onClick={() => setView(tab)}
            className="px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors"
            style={{
              borderBottomColor: view === tab ? "var(--text-primary)" : "transparent",
              color: view === tab ? "var(--text-primary)" : "var(--text-secondary)",
            }}
          >
            {tab === "lines" ? "By Budget Line" : "By Account"}
          </button>
        ))}
      </div>

      {/* ── By Budget Line ── */}
      {view === "lines" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <div className="rounded-md overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
              {budgetLines.map((line) => {
                const isOver = line.isOverspent;
                const progress = line.plannedAmount > 0 ? (line.actualAmount / line.plannedAmount) * 100 : 0;
                const isWarning = progress >= 80 && !isOver;
                return (
                  <Link key={line.id} href={`/lines/${line.id}`}>
                    <div className="group border-b last:border-b-0 transition-colors cursor-pointer" style={{ borderColor: "var(--border-default)" }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                    >
                      <div className="flex items-center gap-3 px-4 py-3">
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_COLORS[line.category ?? "other"] ?? CATEGORY_COLORS.other }} />
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{line.name}</span>
                          <span className="text-xs ml-2" style={{ color: "var(--text-tertiary)" }}>via {line.bucketName || "Unassigned"}</span>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right hidden sm:block">
                            <span className="text-sm font-medium tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(line.actualAmount)}</span>
                            <span className="text-xs tabular-nums ml-1" style={{ color: "var(--text-tertiary)" }}>/ {formatCurrency(line.plannedAmount)}</span>
                          </div>
                          <span className="text-xs font-medium tabular-nums w-28 text-right shrink-0" style={{ color: isOver ? "var(--status-red)" : isWarning ? "var(--status-amber)" : "var(--status-green)" }}>
                            {isOver ? `Over ${formatCurrency(Math.abs(line.remaining))}` : `${formatCurrency(line.remaining)} left`}
                          </span>
                          <ChevronRight className="w-4 h-4 shrink-0 transition-colors opacity-0 group-hover:opacity-100" style={{ color: "var(--text-tertiary)" }} />
                        </div>
                      </div>
                      <LineProgressBar planned={line.plannedAmount} actual={line.actualAmount} height="h-[3px]" className="rounded-none" />
                    </div>
                  </Link>
                );
              })}
              <Link href="/lines" className="flex items-center gap-2 px-4 py-3 text-xs font-medium transition-colors border-t" style={{ color: "var(--text-secondary)", borderColor: "var(--border-default)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; }}
              >
                <Plus className="w-3.5 h-3.5" /> Manage Budget Lines
              </Link>
            </div>
          </div>

          {/* Category chart */}
          <div className="rounded-md p-5 h-max sticky top-6 border" style={{ borderColor: "var(--border-default)" }}>
            <h3 className="text-sm font-semibold mb-0.5" style={{ color: "var(--text-primary)" }}>Spending by Category</h3>
            <p className="text-xs mb-4" style={{ color: "var(--text-tertiary)" }}>Planned allocation per category</p>
            {categoryChartData.length > 0 ? (
              <>
                <div className="h-48 relative mb-5">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart style={{ background: "transparent" }}>
                      <Pie data={categoryChartData} cx="50%" cy="50%" innerRadius={52} outerRadius={70} paddingAngle={2} dataKey="planned" strokeWidth={0}>
                        {categoryChartData.map((entry, i) => <Cell key={i} fill={entry.color} stroke="transparent" />)}
                      </Pie>
                      <RechartsTooltip
                        formatter={(value: number, _name: string, props: any) => {
                          const pct = totalAllocated > 0 ? ((value / totalAllocated) * 100).toFixed(1) : "0.0";
                          return [`${formatCurrency(value)} (${pct}%)`, props.payload.name];
                        }}
                        contentStyle={tooltipStyle}
                        labelStyle={tooltipLabelStyle}
                        itemStyle={tooltipItemStyle}
                        cursor={false}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>Allocated</span>
                    <span className="text-base font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalAllocated)}</span>
                  </div>
                </div>
                <div className="space-y-3">
                  {categoryChartData.map((d) => {
                    const spentPct = d.planned > 0 ? Math.min((d.actual / d.planned) * 100, 100) : 0;
                    const allocPct = totalAllocated > 0 ? ((d.planned / totalAllocated) * 100).toFixed(1) : "0.0";
                    const isOver = d.actual > d.planned;
                    return (
                      <div key={d.cat}>
                        <div className="flex items-center gap-2 mb-1">
                          <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                          <span className="font-medium flex-1" style={{ fontSize: "13px", color: "var(--text-primary)" }}>{d.name}</span>
                          <span className="tabular-nums shrink-0 text-right font-medium" style={{ fontSize: "13px", color: "var(--text-secondary)", minWidth: "44px" }}>{allocPct}%</span>
                        </div>
                        <div className="text-xs mb-1.5 pl-4" style={{ color: "var(--text-tertiary)" }}>
                          <span style={{ color: isOver ? "var(--status-red)" : "var(--text-tertiary)" }}>
                            {formatCurrency(d.actual)}
                          </span>
                          {" "}spent of {formatCurrency(d.planned)}
                        </div>
                        <div className="h-[3px] w-full rounded-full overflow-hidden" style={{ backgroundColor: "var(--progress-track)" }}>
                          <div className="h-full rounded-full transition-all duration-300" style={{ width: `${spentPct}%`, backgroundColor: isOver ? "var(--status-red)" : d.color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="h-48 flex items-center justify-center text-sm" style={{ color: "var(--text-tertiary)" }}>No category data available</div>
            )}
          </div>
        </div>
      ) : (
        /* ── By Account ── */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            {buckets.map((bucket) => {
              const Icon = ACCOUNT_ICONS[bucket.accountType] || ACCOUNT_ICONS.other;
              return (
                <div key={bucket.id} className="rounded-md overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
                  <div className="px-4 py-3 border-b flex items-center gap-3" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
                    <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-active)" }}>
                      <Icon className="w-4 h-4" style={{ color: "var(--text-tertiary)" }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                        {bucket.name}
                        {bucket.lastFourDigits && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: "var(--bg-active)", color: "var(--text-tertiary)" }}>
                            ••{bucket.lastFourDigits}
                          </span>
                        )}
                      </h3>
                      <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{bucket.budgetLineCount} budget line{bucket.budgetLineCount !== 1 ? "s" : ""}</p>
                    </div>
                    <Link href={`/accounts/${bucket.id}`}
                      className="w-8 h-8 rounded-md border flex items-center justify-center transition-colors"
                      style={{ borderColor: "var(--border-default)", color: "var(--text-tertiary)" }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-default)"; (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>
                  <div className="px-4 py-3 grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Needed</p>
                      <p className="text-base font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(bucket.totalAllocated)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Spent</p>
                      <p className="text-base font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(bucket.totalSpent)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Remaining</p>
                      <p className="text-base font-semibold tabular-nums" style={{ color: bucket.remaining < 0 ? "var(--status-red)" : "var(--status-green)" }}>{formatCurrency(bucket.remaining)}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="rounded-md p-5 h-max sticky top-6 border" style={{ borderColor: "var(--border-default)" }}>
            <h3 className="text-sm font-semibold mb-5" style={{ color: "var(--text-primary)" }}>Allocation by Account</h3>
            {accountChartData.length > 0 ? (
              <div className="h-52 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart style={{ background: "transparent" }}>
                    <Pie data={accountChartData} cx="50%" cy="50%" innerRadius={55} outerRadius={74} paddingAngle={2} dataKey="value" strokeWidth={0}>
                      {accountChartData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" />)}
                    </Pie>
                    <RechartsTooltip
                      formatter={(value: number) => formatCurrency(value)}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                      itemStyle={tooltipItemStyle}
                      cursor={false}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>Total</span>
                  <span className="text-base font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalAllocated)}</span>
                </div>
              </div>
            ) : (
              <div className="h-52 flex items-center justify-center text-sm" style={{ color: "var(--text-tertiary)" }}>No allocation data available</div>
            )}
            <div className="mt-4 space-y-2">
              {accountChartData.map((data, i) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: data.color }} />
                    <span className="font-medium" style={{ color: "var(--text-primary)" }}>{data.name}</span>
                  </div>
                  <span className="font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(data.value)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
