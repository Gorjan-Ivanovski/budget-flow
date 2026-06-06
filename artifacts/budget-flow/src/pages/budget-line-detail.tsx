import { useRoute } from "wouter";
import { useGetBudgetLine, useGetActiveBudget, useCreateTransaction, useDeleteTransaction } from "@workspace/api-client-react";
import { Link } from "wouter";
import { formatCurrency, cn } from "@/lib/utils";
import { ArrowLeft, Plus, Receipt, Trash2, Loader2, Calendar, Pencil, CreditCard, Wallet, Building2, Banknote, CircleDollarSign, Check, X } from "lucide-react";
import { LineProgressBar } from "@/components/line-progress-bar";
import { useState } from "react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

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

function EditLineDialog({ line, budgetId, buckets, onSuccess }: { line: any; budgetId: number; buckets: any[]; onSuccess: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(line.name);
  const [bucketId, setBucketId] = useState(line.bucketId ? String(line.bucketId) : "none");
  const [category, setCategory] = useState(line.category ?? "other");
  const [plannedAmount, setPlannedAmount] = useState(String(line.plannedAmount ?? ""));
  const { toast } = useToast();

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/budgets/${budgetId}/lines/${line.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ name: name.trim(), bucketId: bucketId === "none" ? null : parseInt(bucketId, 10), category, plannedAmount: parseFloat(plannedAmount) || 0 }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || "Failed to update budget line"); }
      return res.json();
    },
    onSuccess: () => { toast({ title: "Budget line updated" }); setOpen(false); onSuccess(); },
    onError: (err: Error) => { toast({ title: "Error", description: err.message, variant: "destructive" }); },
  });

  const handleOpen = (isOpen: boolean) => {
    if (isOpen) { setName(line.name); setBucketId(line.bucketId ? String(line.bucketId) : "none"); setCategory(line.category ?? "other"); setPlannedAmount(String(line.plannedAmount ?? "")); }
    setOpen(isOpen);
  };

  if (!open) {
    return (
      <button onClick={() => handleOpen(true)}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm font-medium transition-colors"
        style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-strong)"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
      >
        <Pencil className="w-3.5 h-3.5" /> Edit line
      </button>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!name.trim() || !plannedAmount) return; mutation.mutate(); }}
      className="rounded-md p-4 border animate-in slide-in-from-top-2 w-full"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--status-amber)" }}
    >
      <div className="flex flex-col md:flex-row gap-3 items-end">
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Line name *</label>
          <input type="text" required autoFocus value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput} />
        </div>
        <div className="w-full md:w-44">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Account</label>
          <select value={bucketId} onChange={(e) => setBucketId(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput}>
            <option value="none">No account</option>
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
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Amount *</label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-sm" style={{ color: "var(--text-tertiary)" }}>$</span>
            <input type="number" step="0.01" min="0" required value={plannedAmount} onChange={(e) => setPlannedAmount(e.target.value)} className="w-full pl-7 pr-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} placeholder="0.00" onFocus={onFocusInput} onBlur={onBlurInput} />
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button type="submit" disabled={mutation.isPending || !name.trim() || !plannedAmount} className="flex items-center gap-1.5 px-4 py-2 rounded-md font-semibold text-sm transition-colors disabled:opacity-50" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check className="w-4 h-4" /> Save</>}
          </button>
          <button type="button" onClick={() => handleOpen(false)} className="flex items-center gap-1 px-3 py-2 border rounded-md font-semibold text-sm transition-colors" style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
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

function InlineTxEdit({ tx, budgetId, lineId, onDone }: { tx: any; budgetId: number; lineId: number; onDone: () => void }) {
  const [desc, setDesc] = useState(tx.description);
  const [amount, setAmount] = useState(String(tx.amount));
  const [date, setDate] = useState(tx.date?.split("T")[0] ?? new Date().toISOString().split("T")[0]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/budgets/${budgetId}/lines/${lineId}/transactions/${tx.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ description: desc.trim() || "Expense", amount: parseFloat(amount), date }),
      });
      if (!res.ok) throw new Error("Failed to update transaction");
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Transaction updated" }); onDone(); },
    onError: () => { toast({ title: "Could not update transaction", variant: "destructive" }); },
  });

  return (
    <div className="p-3 border-y animate-in slide-in-from-top-2" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--status-amber)" }}>
      <div className="flex flex-col sm:flex-row gap-2 items-end">
        <div className="flex-1">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Description</label>
          <input type="text" value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput} />
        </div>
        <div className="w-full sm:w-28">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Amount</label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-sm" style={{ color: "var(--text-tertiary)" }}>$</span>
            <input type="number" step="0.01" min="0" required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full pl-7 pr-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput} />
          </div>
        </div>
        <div className="w-full sm:w-36">
          <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Date</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput} />
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={() => mutation.mutate()} disabled={mutation.isPending || !amount} className="flex items-center gap-1 px-3 py-2 rounded-md font-semibold text-sm transition-colors disabled:opacity-50" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          </button>
          <button onClick={onDone} className="flex items-center gap-1 px-3 py-2 border rounded-md text-sm transition-colors" style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BudgetLineDetail() {
  const [, params] = useRoute("/lines/:lineId");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: budget } = useGetActiveBudget();
  const { data: line, isLoading, refetch } = useGetBudgetLine(
    budget?.id || 0,
    Number(params?.lineId || 0),
    { query: { enabled: !!(budget?.id && params?.lineId) } }
  );

  const { mutate: createTx, isPending: isAdding } = useCreateTransaction();
  const { mutate: deleteTx, isPending: isDeleting } = useDeleteTransaction();

  const [showAdd, setShowAdd] = useState(false);
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [editingTxId, setEditingTxId] = useState<number | null>(null);

  if (isLoading || !line) {
    return <div className="p-8 text-center animate-pulse text-sm" style={{ color: "var(--text-tertiary)" }}>Loading details…</div>;
  }

  const buckets = budget?.buckets ?? [];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!budget?.id) return;
    createTx(
      { budgetId: budget.id, lineId: line.id, data: { amount: Number(amount), description: desc || "Expense", date, type: "expense" } },
      {
        onSuccess: () => { queryClient.invalidateQueries(); setShowAdd(false); setAmount(""); setDesc(""); toast({ title: "Transaction added" }); },
      }
    );
  };

  const handleDelete = (txId: number) => {
    if (!budget?.id) return;
    deleteTx(
      { budgetId: budget.id, lineId: line.id, transactionId: txId },
      { onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Transaction deleted" }); } }
    );
  };

  const progress = line.plannedAmount > 0 ? (line.actualAmount / line.plannedAmount) * 100 : 0;
  const isOver = line.isOverspent;
  const currentBucket = buckets.find((b) => b.id === line.bucketId);
  const BucketIcon = currentBucket ? ACCOUNT_ICONS[currentBucket.accountType] || ACCOUNT_ICONS.other : null;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <Link href="/lines" className="inline-flex items-center gap-2 text-sm transition-colors" style={{ color: "var(--text-secondary)" }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; }}
      >
        <ArrowLeft className="w-4 h-4" /> Back to Budget Lines
      </Link>

      {/* Header card */}
      <div className="rounded-md border p-6" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-6">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide" style={{ backgroundColor: "var(--bg-active)", color: "var(--text-secondary)" }}>
                {CATEGORIES.find((c) => c.value === line.category)?.label ?? line.category}
              </span>
              <EditLineDialog line={line} budgetId={budget!.id} buckets={buckets} onSuccess={() => { queryClient.invalidateQueries(); refetch(); }} />
            </div>

            <h1 className="text-2xl md:text-3xl font-semibold" style={{ color: "var(--text-primary)" }}>{line.name}</h1>

            <div className="mt-2 inline-flex items-center gap-2 text-sm" style={{ color: "var(--text-secondary)" }}>
              <span>Paid via</span>
              {currentBucket && BucketIcon ? (
                <Link href={`/accounts/${line.bucketId}`} className="inline-flex items-center gap-1.5 font-medium underline underline-offset-2 transition-colors" style={{ color: "var(--accent-blue)" }}>
                  <span className="w-5 h-5 rounded flex items-center justify-center text-white shrink-0" style={{ backgroundColor: currentBucket.colour }}>
                    <BucketIcon className="w-3 h-3" />
                  </span>
                  {line.bucketName}
                </Link>
              ) : (
                <span className="italic" style={{ color: "var(--text-tertiary)" }}>Unassigned</span>
              )}
            </div>
          </div>

          <div className="rounded-md p-5 min-w-[200px] border" style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-default)" }}>
            <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Spent</p>
            <p className="text-3xl font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(line.actualAmount)}</p>
            <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>of {formatCurrency(line.plannedAmount)} planned</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-sm font-semibold">
            <span style={{ color: "var(--text-secondary)" }}>Progress</span>
            <span style={{ color: isOver ? "var(--status-red)" : progress >= 80 ? "var(--status-amber)" : "var(--status-green)" }}>
              {isOver
                ? `Over budget by ${formatCurrency(Math.abs(line.remaining))}`
                : line.remaining === 0 ? `$0.00 left` : `${formatCurrency(line.remaining)} remaining`}
            </span>
          </div>
          <LineProgressBar planned={line.plannedAmount} actual={line.actualAmount} height="h-3" />
        </div>
      </div>

      {/* Transactions header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>Transactions</h2>
        <button onClick={() => { setShowAdd(!showAdd); setEditingTxId(null); }}
          className="flex items-center gap-2 px-3 py-2 rounded-md font-medium text-sm border transition-colors"
          style={showAdd
            ? { backgroundColor: "var(--bg-hover)", color: "var(--text-secondary)", borderColor: "var(--border-strong)" }
            : { backgroundColor: "var(--text-primary)", color: "var(--text-inverse)", borderColor: "var(--text-primary)" }}
        >
          {showAdd ? <><X className="w-4 h-4" /> Cancel</> : <><Plus className="w-4 h-4" /> Add Record</>}
        </button>
      </div>

      {/* Add form */}
      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-md p-4 border animate-in slide-in-from-top-2" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--accent-blue)" }}>
          <div className="flex flex-col md:flex-row gap-3 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Description</label>
              <input type="text" required autoFocus value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} placeholder="e.g. Woolworths" onFocus={onFocusInput} onBlur={onBlurInput} />
            </div>
            <div className="w-full md:w-32">
              <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Amount</label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-sm" style={{ color: "var(--text-tertiary)" }}>$</span>
                <input type="number" required step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full pl-7 pr-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} placeholder="0.00" onFocus={onFocusInput} onBlur={onBlurInput} />
              </div>
            </div>
            <div className="w-full md:w-36">
              <label className="block text-xs font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Date</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} onFocus={onFocusInput} onBlur={onBlurInput} />
            </div>
            <button type="submit" disabled={isAdding} className="flex items-center gap-1.5 px-4 py-2 rounded-md font-semibold text-sm transition-colors disabled:opacity-50" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
              {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check className="w-4 h-4" /> Add</>}
            </button>
          </div>
        </form>
      )}

      {/* Transaction list */}
      <div className="rounded-md border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
        {line.transactions?.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 border" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
              <Receipt className="w-7 h-7" style={{ color: "var(--text-tertiary)" }} />
            </div>
            <p className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>No spending recorded yet</p>
            <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>Tap the add button to record your first transaction.</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border-default)" }}>
            {line.transactions?.map((tx: any) => {
              if (editingTxId === tx.id) {
                return (
                  <InlineTxEdit key={tx.id} tx={tx} budgetId={budget!.id} lineId={line.id} onDone={() => setEditingTxId(null)} />
                );
              }
              return (
                <div key={tx.id} className="p-4 flex items-center justify-between group transition-colors" style={{ borderColor: "var(--border-default)" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-active)" }}>
                      <Receipt className="w-4 h-4" style={{ color: "var(--text-tertiary)" }} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{tx.description}</p>
                      <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                        <Calendar className="w-3 h-3" /> {new Date(tx.date).toLocaleDateString("en-AU")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums text-base" style={{ color: "var(--text-primary)" }}>{formatCurrency(tx.amount)}</span>
                    <button onClick={() => { setEditingTxId(tx.id); setShowAdd(false); }}
                      className="p-2 rounded-md transition-all opacity-0 group-hover:opacity-100 focus:opacity-100" title="Edit" style={{ color: "var(--text-tertiary)" }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--accent-blue)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-active)"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(tx.id)} disabled={isDeleting}
                      className="p-2 rounded-md transition-all opacity-0 group-hover:opacity-100 focus:opacity-100" title="Delete" style={{ color: "var(--text-tertiary)" }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--status-red)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-active)"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
