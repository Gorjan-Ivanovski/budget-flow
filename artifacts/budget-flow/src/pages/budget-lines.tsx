import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { useGetActiveBudget } from "@workspace/api-client-react";
import { formatCurrency, cn } from "@/lib/utils";
import { LineProgressBar } from "@/components/line-progress-bar";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { format } from "date-fns";
import {
  ListFilter,
  CreditCard,
  Wallet,
  Building2,
  Banknote,
  CircleDollarSign,
  ChevronRight,
  Search,
  AlertTriangle,
  Clock,
  Plus,
  PlusCircle,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2,
  ArrowUpDown,
} from "lucide-react";

type SortValue = "default" | "name" | "amount-desc" | "status";
type FilterValue = "all" | "overspent" | "warning" | "ok";

const ACCOUNT_ICONS: Record<string, any> = {
  credit_card: CreditCard,
  debit_card: Wallet,
  bank_account: Building2,
  cash: Banknote,
  other: CircleDollarSign,
};

const CATEGORIES = [
  { value: "bills", label: "Bills" },
  { value: "groceries", label: "Groceries" },
  { value: "savings", label: "Savings" },
  { value: "debt", label: "Debt" },
  { value: "discretionary", label: "Discretionary" },
  { value: "sinking_fund", label: "Sinking Fund" },
  { value: "transport", label: "Transport" },
  { value: "housing", label: "Housing" },
  { value: "insurance", label: "Insurance" },
  { value: "subscriptions", label: "Subscriptions" },
  { value: "other", label: "Other" },
];

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};
const onFocusInput = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-focus)"; };
const onBlurInput  = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-strong)"; };

function InlineLineQuickAdd({ line, budgetId, onDone }: { line: { id: number; name: string }; budgetId: number; onDone: () => void }) {
  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleSubmit = async () => {
    const amt = parseFloat(amount);
    if (!amt || isNaN(amt)) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/budgets/${budgetId}/lines/${line.id}/transactions`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ amount: amt, description: "Expense", date: format(new Date(), "yyyy-MM-dd"), type: "expense" }),
      });
      if (!res.ok) throw new Error("Failed");
      const tx = await res.json();
      queryClient.invalidateQueries();
      onDone();
      toast({
        title: `${formatCurrency(amt)} added to ${line.name}`,
        duration: 4000,
        action: (
          <ToastAction altText="Undo" onClick={() => {
            fetch(`/api/budgets/${budgetId}/lines/${line.id}/transactions/${tx.id}`, { method: "DELETE", credentials: "include" })
              .then(() => { queryClient.invalidateQueries(); toast({ title: "Transaction removed", duration: 2000 }); });
          }}>Undo</ToastAction>
        ),
      });
    } catch {
      toast({ title: "Failed to add", variant: "destructive", duration: 3000 });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="px-5 pb-4 pt-1 flex items-center gap-2 animate-in slide-in-from-top-1 duration-150 border-t" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
      <div className="relative w-36 shrink-0">
        <span className="absolute left-3 top-2.5 text-sm pointer-events-none select-none" style={{ color: "var(--text-tertiary)" }}>$</span>
        <input
          ref={inputRef}
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleSubmit(); if (e.key === "Escape") onDone(); }}
          className="w-full pl-7 pr-3 py-2 rounded-md text-sm font-semibold focus:outline-none transition-colors"
          style={inputSt}
          onFocus={onFocusInput}
          onBlur={onBlurInput}
        />
      </div>
      <button onClick={handleSubmit} disabled={isSubmitting || !amount}
        className="flex items-center gap-1 px-3 py-2 rounded-md text-sm font-semibold transition-colors disabled:opacity-40"
        style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
      >
        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
        Add
      </button>
      <button onClick={onDone} className="p-2 rounded-md transition-colors" style={{ color: "var(--text-tertiary)" }} title="Cancel"
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
      >
        <X className="w-4 h-4" />
      </button>
      <p className="text-xs hidden sm:block" style={{ color: "var(--text-tertiary)" }}>
        Adding to <strong style={{ color: "var(--text-secondary)" }}>{line.name}</strong> — press Enter or Esc
      </p>
    </div>
  );
}

function InlineLineForm({ budgetId, buckets, initial, onSuccess, onCancel, mode, lineId }: {
  budgetId: number;
  buckets: { id: number; name: string; accountType: string; colour: string }[];
  initial?: { name: string; bucketId: string; category: string; plannedAmount: string };
  onSuccess: () => void;
  onCancel: () => void;
  mode: "add" | "edit";
  lineId?: number;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [bucketId, setBucketId] = useState(initial?.bucketId ?? "");
  const [category, setCategory] = useState(initial?.category ?? "other");
  const [plannedAmount, setPlannedAmount] = useState(initial?.plannedAmount ?? "");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const url = mode === "add" ? `/api/budgets/${budgetId}/lines` : `/api/budgets/${budgetId}/lines/${lineId}`;
      const res = await fetch(url, {
        method: mode === "add" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: name.trim(), bucketId: bucketId ? parseInt(bucketId, 10) : null, category, plannedAmount: parseFloat(plannedAmount) || 0 }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || "Failed to save budget line"); }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast({ title: mode === "add" ? "Budget line added" : "Budget line updated" });
      if (mode === "add") { setName(""); setBucketId(""); setCategory("other"); setPlannedAmount(""); }
      onSuccess();
    },
    onError: (err: Error) => { toast({ title: "Error", description: err.message, variant: "destructive" }); },
  });

  const formRowStyle: React.CSSProperties = {
    backgroundColor: mode === "add" ? "var(--bg-elevated)" : "var(--bg-elevated)",
    border: `1px solid ${mode === "add" ? "var(--accent-blue)" : "var(--status-amber)"}`,
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!name.trim() || !plannedAmount) return; mutation.mutate(); }}
      className="rounded-md p-4 animate-in slide-in-from-top-2"
      style={formRowStyle}
    >
      <div className="flex flex-col md:flex-row gap-3 items-end">
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Line name <span style={{ color: "var(--status-red)" }}>*</span></label>
          <input type="text" required autoFocus={mode === "add"} value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} placeholder="e.g. Netflix, Gym, Phone Bill" onFocus={onFocusInput} onBlur={onBlurInput} />
        </div>
        <div className="w-full md:w-44">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Account</label>
          <select value={bucketId} onChange={(e) => setBucketId(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput}>
            <option value="">No account</option>
            {buckets.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
          </select>
        </div>
        <div className="w-full md:w-40">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div className="w-full md:w-32">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Amount <span style={{ color: "var(--status-red)" }}>*</span></label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-sm" style={{ color: "var(--text-tertiary)" }}>$</span>
            <input type="number" step="0.01" min="0" required value={plannedAmount} onChange={(e) => setPlannedAmount(e.target.value)} className="w-full pl-7 pr-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} placeholder="0.00" onFocus={onFocusInput} onBlur={onBlurInput} />
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button type="submit" disabled={mutation.isPending || !name.trim() || !plannedAmount}
            className="flex items-center gap-1.5 px-4 py-2 rounded-md font-semibold text-sm transition-colors disabled:opacity-50"
            style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
          >
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === "add" ? <><Plus className="w-4 h-4" /> Add</> : <><Check className="w-4 h-4" /> Save</>}
          </button>
          <button type="button" onClick={onCancel}
            className="flex items-center gap-1 px-3 py-2 rounded-md font-semibold text-sm transition-colors border"
            style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </form>
  );
}

export default function BudgetLines() {
  const { data: budget, isLoading, refetch } = useGetActiveBudget();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [sort, setSort] = useState<SortValue>("default");
  const [groupByAccount, setGroupByAccount] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [editingLineId, setEditingLineId] = useState<number | null>(null);
  const [addingTxLineId, setAddingTxLineId] = useState<number | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: async (lineId: number) => {
      const res = await fetch(`/api/budgets/${budget!.id}/lines/${lineId}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Failed to delete");
    },
    onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Budget line deleted" }); },
    onError: () => { toast({ title: "Could not delete line", variant: "destructive" }); },
  });

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-10 rounded-md w-48" style={{ backgroundColor: "var(--bg-elevated)" }} />
        <div className="h-12 rounded-md" style={{ backgroundColor: "var(--bg-elevated)" }} />
        <div className="space-y-2">
          {[1,2,3,4,5].map((i) => <div key={i} className="h-14 rounded-md" style={{ backgroundColor: "var(--bg-elevated)" }} />)}
        </div>
      </div>
    );
  }

  if (!budget) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>No active budget</h2>
        <p className="mt-2" style={{ color: "var(--text-secondary)" }}>Set up a budget to start tracking your lines.</p>
        <Link href="/budgets" className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-md font-semibold transition-colors" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
          Manage Budgets
        </Link>
      </div>
    );
  }

  const { budgetLines, buckets } = budget;

  const filtered = budgetLines
    .filter((line) => {
      const matchesSearch = line.name.toLowerCase().includes(search.toLowerCase());
      const progress = line.plannedAmount > 0 ? line.actualAmount / line.plannedAmount : 0;
      const isWarning = progress >= 0.8 && !line.isOverspent;
      if (filter === "overspent" && !line.isOverspent) return false;
      if (filter === "warning" && !isWarning) return false;
      if (filter === "ok" && (line.isOverspent || isWarning)) return false;
      return matchesSearch;
    })
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "amount-desc") return (b.plannedAmount ?? 0) - (a.plannedAmount ?? 0);
      if (sort === "status") {
        const progress = (l: typeof a) => l.isOverspent ? 2 : l.plannedAmount > 0 && l.actualAmount / l.plannedAmount >= 0.8 ? 1 : 0;
        return progress(b) - progress(a);
      }
      return 0;
    });

  const overspentCount = budgetLines.filter((l) => l.isOverspent).length;
  const warningCount = budgetLines.filter((l) => {
    const p = l.plannedAmount > 0 ? l.actualAmount / l.plannedAmount : 0;
    return p >= 0.8 && !l.isOverspent;
  }).length;

  const renderLine = (line: (typeof budgetLines)[number]) => {
    if (editingLineId === line.id) {
      return (
        <InlineLineForm
          key={line.id}
          mode="edit"
          lineId={line.id}
          budgetId={budget.id}
          buckets={buckets}
          initial={{ name: line.name, bucketId: line.bucketId ? String(line.bucketId) : "", category: line.category ?? "other", plannedAmount: String(line.plannedAmount ?? "") }}
          onSuccess={() => { setEditingLineId(null); refetch(); }}
          onCancel={() => setEditingLineId(null)}
        />
      );
    }

    const progress = line.plannedAmount > 0 ? (line.actualAmount / line.plannedAmount) * 100 : 0;
    const isOver = line.isOverspent;
    const isWarning = progress >= 80 && !isOver;
    const isAddingTx = addingTxLineId === line.id;

    return (
      <div key={line.id} className="group relative">
        <Link href={`/lines/${line.id}`}>
          <div className={cn("transition-colors duration-150 cursor-pointer overflow-hidden border", isAddingTx ? "rounded-t-md" : "rounded-md")}
            style={{ borderColor: isAddingTx ? "var(--accent-blue)" : "var(--border-default)" }}
            onMouseEnter={(e) => { if (!isAddingTx) (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
            onMouseLeave={(e) => { if (!isAddingTx) (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
          >
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <h3 className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>{line.name}</h3>
                  {isOver && (
                    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded" style={{ color: "var(--status-red)" }}>
                      <AlertTriangle className="w-3 h-3" /> Over
                    </span>
                  )}
                  {isWarning && (
                    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded" style={{ color: "var(--status-amber)" }}>
                      <Clock className="w-3 h-3" /> Near limit
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>via {line.bucketName ?? "Unassigned"}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(line.actualAmount)}</p>
                  <p className="text-xs tabular-nums" style={{ color: "var(--text-secondary)" }}>of {formatCurrency(line.plannedAmount)}</p>
                </div>
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAddingTxLineId(isAddingTx ? null : line.id); setEditingLineId(null); setShowAdd(false); }}
                  className={cn("p-2 rounded-md transition-all", isAddingTx ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100")}
                  style={{ color: isAddingTx ? "var(--accent-blue)" : "var(--text-tertiary)", backgroundColor: isAddingTx ? "var(--bg-active)" : "transparent" }}
                  title={isAddingTx ? "Cancel" : "Quick-add transaction"}
                  onMouseEnter={(e) => { if (!isAddingTx) { (e.currentTarget as HTMLElement).style.color = "var(--status-green)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; } }}
                  onMouseLeave={(e) => { if (!isAddingTx) { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; } }}
                >
                  {isAddingTx ? <X className="w-4 h-4" /> : <PlusCircle className="w-4 h-4" />}
                </button>
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setEditingLineId(line.id); setShowAdd(false); setAddingTxLineId(null); }}
                  className="p-2 rounded-md transition-all opacity-0 group-hover:opacity-100 focus:opacity-100"
                  style={{ color: "var(--text-tertiary)" }}
                  title="Edit"
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--accent-blue)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); deleteMutation.mutate(line.id); }}
                  disabled={deleteMutation.isPending}
                  className="p-2 rounded-md transition-all opacity-0 group-hover:opacity-100 focus:opacity-100"
                  style={{ color: "var(--text-tertiary)" }}
                  title="Delete"
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--status-red)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <ChevronRight className="w-4 h-4 transition-colors opacity-0 group-hover:opacity-100" style={{ color: "var(--text-tertiary)" }} />
              </div>
            </div>
            <LineProgressBar planned={line.plannedAmount} actual={line.actualAmount} height="h-[3px]" className="rounded-none" />
          </div>
        </Link>

        {isAddingTx && (
          <div className="border-x border-b rounded-b-md overflow-hidden" style={{ borderColor: "var(--accent-blue)" }}>
            <InlineLineQuickAdd line={line} budgetId={budget.id} onDone={() => setAddingTxLineId(null)} />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>Budget Lines</h1>
          <p className="mt-0.5 text-sm" style={{ color: "var(--text-secondary)" }}>
            {budgetLines.length} lines across {buckets.length} account{buckets.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setGroupByAccount((g) => !g)}
            className="px-3 py-2 rounded-md text-sm font-medium border transition-colors"
            style={groupByAccount
              ? { backgroundColor: "var(--text-primary)", color: "var(--text-inverse)", borderColor: "var(--text-primary)" }
              : { backgroundColor: "transparent", color: "var(--text-secondary)", borderColor: "var(--border-strong)" }}
            onMouseEnter={(e) => { if (!groupByAccount) { (e.currentTarget as HTMLElement).style.borderColor = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; } }}
            onMouseLeave={(e) => { if (!groupByAccount) { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-strong)"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; } }}
          >
            {groupByAccount ? "Flat list" : "Group by account"}
          </button>
          <button onClick={() => { setShowAdd((s) => !s); setEditingLineId(null); }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium border transition-colors"
            style={showAdd
              ? { backgroundColor: "var(--bg-hover)", color: "var(--text-secondary)", borderColor: "var(--border-strong)" }
              : { backgroundColor: "var(--text-primary)", color: "var(--text-inverse)", borderColor: "var(--text-primary)" }}
          >
            {showAdd ? <><X className="w-4 h-4" /> Cancel</> : <><Plus className="w-4 h-4" /> Add Line</>}
          </button>
        </div>
      </div>

      {/* Inline add */}
      {showAdd && (
        <InlineLineForm mode="add" budgetId={budget.id} buckets={buckets} onSuccess={() => refetch()} onCancel={() => setShowAdd(false)} />
      )}

      {/* Status alerts */}
      {(overspentCount > 0 || warningCount > 0) && (
        <div className="space-y-2">
          {overspentCount > 0 && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold border-l-[3px]" style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-red)", color: "var(--text-primary)" }}>
              <AlertTriangle className="w-4 h-4" style={{ color: "var(--status-red)" }} />
              {overspentCount} line{overspentCount > 1 ? "s" : ""} overspent
            </div>
          )}
          {warningCount > 0 && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold border-l-[3px]" style={{ backgroundColor: "var(--bg-elevated)", borderLeftColor: "var(--status-amber)", color: "var(--text-primary)" }}>
              <Clock className="w-4 h-4" style={{ color: "var(--status-amber)" }} />
              {warningCount} line{warningCount > 1 ? "s" : ""} near limit
            </div>
          )}
        </div>
      )}

      {/* Search & filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: "var(--text-tertiary)" }} />
          <input
            type="text"
            placeholder="Search budget lines…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-md text-sm focus:outline-none transition-colors"
            style={inputSt}
            onFocus={onFocusInput}
            onBlur={onBlurInput}
          />
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {(["all", "overspent", "warning", "ok"] as FilterValue[]).map((f) => {
            const isActive = filter === f;
            const activeColor = f === "overspent" ? "var(--status-red)" : f === "warning" ? "var(--status-amber)" : f === "ok" ? "var(--status-green)" : "var(--accent-blue)";
            return (
              <button key={f} onClick={() => setFilter(f)}
                className="px-3 py-2 rounded-md text-sm font-medium capitalize transition-colors border"
                style={{
                  backgroundColor: isActive ? "var(--bg-active)" : "transparent",
                  borderColor: isActive ? "var(--text-primary)" : "var(--border-strong)",
                  color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                }}
                onMouseEnter={(e) => { if (!isActive) { (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.borderColor = "var(--text-primary)"; } }}
                onMouseLeave={(e) => { if (!isActive) { (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; (e.currentTarget as HTMLElement).style.borderColor = "var(--border-strong)"; } }}
              >
                {f === "ok" ? "On track" : f === "all" ? "All" : f === "overspent" ? "Overspent" : "Near limit"}
              </button>
            );
          })}

          <div className="relative ml-auto shrink-0">
            <ArrowUpDown className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none" style={{ color: "var(--text-tertiary)" }} />
            <select value={sort} onChange={(e) => setSort(e.target.value as SortValue)}
              className="pl-8 pr-8 py-2 rounded-md text-sm focus:outline-none appearance-none cursor-pointer transition-colors"
              style={inputSt}
              onFocus={onFocusInput}
              onBlur={onBlurInput}
            >
              <option value="default">Sort: Default</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="amount-desc">Sort: Amount (high–low)</option>
              <option value="status">Sort: Status (issues first)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Lines */}
      {filtered.length === 0 ? (
        <div className="text-center py-16" style={{ color: "var(--text-tertiary)" }}>
          <ListFilter className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-semibold">No lines match your filter</p>
          <button onClick={() => { setSearch(""); setFilter("all"); setSort("default"); }} className="mt-3 text-sm underline" style={{ color: "var(--accent-blue)" }}>
            Clear filters
          </button>
        </div>
      ) : groupByAccount ? (
        <div className="space-y-8">
          {buckets.map((bucket) => {
            const lines = filtered.filter((l) => l.bucketId === bucket.id);
            if (lines.length === 0) return null;
            const Icon = ACCOUNT_ICONS[bucket.accountType] || ACCOUNT_ICONS.other;
            return (
              <div key={bucket.id}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-active)" }}>
                    <Icon className="w-3.5 h-3.5" style={{ color: "var(--text-tertiary)" }} />
                  </div>
                  <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{bucket.name}</h2>
                  <span className="text-xs font-medium" style={{ color: "var(--text-tertiary)" }}>{lines.length} line{lines.length > 1 ? "s" : ""}</span>
                </div>
                <div className="space-y-2">{lines.map(renderLine)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">{filtered.map(renderLine)}</div>
      )}
    </div>
  );
}
