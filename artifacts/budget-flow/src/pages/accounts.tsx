import { useListBuckets, useGetActiveBudget } from "@workspace/api-client-react";
import { Link } from "wouter";
import { BasiqConnect } from "@/components/basiq-connect";
import { formatCurrency, cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  CreditCard,
  Wallet,
  Building2,
  Banknote,
  CircleDollarSign,
  Plus,
  ChevronRight,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2,
} from "lucide-react";
import { useState } from "react";

const ACCOUNT_ICONS: Record<string, any> = {
  credit_card: CreditCard,
  debit_card: Wallet,
  bank_account: Building2,
  cash: Banknote,
  other: CircleDollarSign,
};

const ACCOUNT_TYPES = [
  { value: "bank_account", label: "Bank Account" },
  { value: "credit_card", label: "Credit Card" },
  { value: "debit_card", label: "Debit Card" },
  { value: "cash", label: "Cash" },
  { value: "other", label: "Other" },
];

const PRESET_COLOURS = [
  "#0d9488", "#6366f1", "#f59e0b", "#ef4444", "#10b981",
  "#3b82f6", "#ec4899", "#8b5cf6", "#f97316", "#06b6d4",
];

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};
const onFocusInput = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-focus)"; };
const onBlurInput  = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-strong)"; };

function InlineAccountForm({ budgetId, initial, mode, accountId, onSuccess, onCancel }: {
  budgetId: number;
  initial?: { name: string; accountType: string; lastFourDigits: string; colour: string };
  mode: "add" | "edit";
  accountId?: number;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [accountType, setAccountType] = useState(initial?.accountType ?? "bank_account");
  const [lastFourDigits, setLastFourDigits] = useState(initial?.lastFourDigits ?? "");
  const [colour, setColour] = useState(initial?.colour ?? PRESET_COLOURS[0]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const url = mode === "add" ? `/api/budgets/${budgetId}/buckets` : `/api/budgets/${budgetId}/buckets/${accountId}`;
      const res = await fetch(url, {
        method: mode === "add" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: name.trim(), accountType, lastFourDigits: lastFourDigits || null, colour }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || "Failed"); }
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries(); toast({ title: mode === "add" ? "Account added" : "Account updated" }); onSuccess(); },
    onError: (err: Error) => { toast({ title: "Error", description: err.message, variant: "destructive" }); },
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; mutation.mutate(); }}
      className="rounded-md p-4 border animate-in slide-in-from-top-2"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--accent-blue)" }}
    >
      <h3 className="text-sm font-semibold mb-3" style={{ color: "var(--text-primary)" }}>{mode === "add" ? "Add account" : "Edit account"}</h3>
      <div className="flex flex-col md:flex-row gap-3 items-end flex-wrap">
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Name *</label>
          <input type="text" required autoFocus value={name} onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt}
            placeholder="e.g. AMEX, ANZ Savings" onFocus={onFocusInput} onBlur={onBlurInput}
          />
        </div>
        <div className="w-full md:w-44">
          <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Type</label>
          <select value={accountType} onChange={(e) => setAccountType(e.target.value)}
            className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt}
            onFocus={onFocusInput} onBlur={onBlurInput}
          >
            {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="w-full md:w-28">
          <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Last 4 digits</label>
          <input type="text" maxLength={4} value={lastFourDigits} onChange={(e) => setLastFourDigits(e.target.value.replace(/\D/g, "").slice(0, 4))}
            className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt}
            placeholder="1234" onFocus={onFocusInput} onBlur={onBlurInput}
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Colour</label>
          <div className="flex gap-1 flex-wrap">
            {PRESET_COLOURS.map((c) => (
              <button key={c} type="button" onClick={() => setColour(c)}
                className="w-5 h-5 rounded-full transition-all shrink-0 focus:outline-none"
                style={{
                  backgroundColor: c,
                  boxShadow: colour === c ? `0 0 0 2px var(--bg-elevated), 0 0 0 3.5px ${c}` : "none",
                }}
              />
            ))}
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button type="submit" disabled={mutation.isPending || !name.trim()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-md font-semibold text-sm transition-colors disabled:opacity-50"
            style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
          >
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === "add" ? <><Plus className="w-4 h-4" /> Add</> : <><Check className="w-4 h-4" /> Save</>}
          </button>
          <button type="button" onClick={onCancel} className="p-2 rounded-md border transition-colors"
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

function AccountsPageContent({ budget }: { budget: any }) {
  const { data: accounts, isLoading } = useListBuckets(budget.id, { enabled: !!budget.id });
  const [showAdd, setShowAdd] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: async (accountId: number) => {
      const res = await fetch(`/api/budgets/${budget.id}/buckets/${accountId}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Failed to delete");
    },
    onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Account removed" }); },
    onError: () => { toast({ title: "Could not delete account", description: "Remove all budget lines first.", variant: "destructive" }); },
  });

  if (isLoading || !accounts) {
    return <div className="p-8 text-center animate-pulse text-sm" style={{ color: "var(--text-tertiary)" }}>Loading accounts…</div>;
  }

  const totalAllocated = accounts.reduce((s, a) => s + (a.totalAllocated ?? 0), 0);
  const totalSpent = accounts.reduce((s, a) => s + (a.totalSpent ?? 0), 0);
  const totalRemaining = totalAllocated - totalSpent;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>Payment Accounts</h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            Manage the real-world accounts you use to pay for things.
          </p>
        </div>
        <button
          onClick={() => { setShowAdd((s) => !s); setEditingAccountId(null); }}
          className="flex items-center gap-2 px-4 py-2 rounded-md font-medium text-sm border transition-colors"
          style={showAdd
            ? { backgroundColor: "var(--bg-hover)", color: "var(--text-secondary)", borderColor: "var(--border-strong)" }
            : { backgroundColor: "var(--text-primary)", color: "var(--text-inverse)", borderColor: "var(--text-primary)" }}
        >
          {showAdd ? <><X className="w-4 h-4" /> Cancel</> : <><Plus className="w-4 h-4" /> Add Account</>}
        </button>
      </div>

      {/* Summary row */}
      {accounts.length > 0 && (
        <div className="flex flex-wrap gap-x-8 gap-y-3 px-5 py-4 rounded-md border" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-0.5" style={{ color: "var(--text-tertiary)" }}>Total allocated</p>
            <p className="text-base font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalAllocated)}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-0.5" style={{ color: "var(--text-tertiary)" }}>Total spent</p>
            <p className="text-base font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalSpent)}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.05em] mb-0.5" style={{ color: "var(--text-tertiary)" }}>Total remaining</p>
            <p className="text-base font-semibold tabular-nums" style={{ color: totalRemaining < 0 ? "var(--status-red)" : "var(--status-green)" }}>{formatCurrency(totalRemaining)}</p>
          </div>
          <div className="flex items-end pb-0.5">
            <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{accounts.length} account{accounts.length !== 1 ? "s" : ""}</p>
          </div>
        </div>
      )}

      {/* Inline add */}
      {showAdd && (
        <InlineAccountForm mode="add" budgetId={budget.id} onSuccess={() => setShowAdd(false)} onCancel={() => setShowAdd(false)} />
      )}

      {/* Account list */}
      {accounts.length > 0 ? (
        <div className="rounded-md border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
          {accounts.map((acc) => {
            if (editingAccountId === acc.id) {
              return (
                <InlineAccountForm
                  key={acc.id}
                  mode="edit"
                  budgetId={budget.id}
                  accountId={acc.id}
                  initial={{ name: acc.name, accountType: acc.accountType, lastFourDigits: acc.lastFourDigits ?? "", colour: acc.colour ?? PRESET_COLOURS[0] }}
                  onSuccess={() => setEditingAccountId(null)}
                  onCancel={() => setEditingAccountId(null)}
                />
              );
            }

            const Icon = ACCOUNT_ICONS[acc.accountType] || ACCOUNT_ICONS.other;
            const remaining = acc.remaining ?? (acc.totalAllocated - acc.totalSpent);
            const spent = acc.totalSpent ?? 0;
            const allocated = acc.totalAllocated ?? 0;
            const isOver = remaining < 0;
            const lineCount = (acc as any).budgetLineCount ?? (acc as any).lineCount ?? 0;

            return (
              <div key={acc.id} className="group relative border-b last:border-b-0 transition-colors" style={{ borderColor: "var(--border-default)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
              >
                {/* Edit / Delete */}
                <div className="absolute top-3.5 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                  <button onClick={() => { setEditingAccountId(acc.id); setShowAdd(false); }}
                    className="p-1.5 rounded-md transition-colors" title="Edit account"
                    style={{ color: "var(--text-tertiary)" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-active)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => deleteMutation.mutate(acc.id)} disabled={deleteMutation.isPending}
                    className="p-1.5 rounded-md transition-colors" title="Delete account"
                    style={{ color: "var(--text-tertiary)" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-active)"; (e.currentTarget as HTMLElement).style.color = "var(--status-red)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <Link href={`/accounts/${acc.id}`}>
                  <div className="flex items-center gap-4 px-4 py-3.5 cursor-pointer pr-24">
                    {/* Icon */}
                    <Icon className="w-5 h-5 shrink-0" style={{ color: "var(--text-tertiary)" }} />

                    {/* Name + type */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{acc.name}</span>
                        {acc.lastFourDigits && (
                          <span className="text-[10px] font-mono" style={{ color: "var(--text-tertiary)" }}>••{acc.lastFourDigits}</span>
                        )}
                      </div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.05em]" style={{ color: "var(--text-tertiary)" }}>
                        {acc.accountType.replace(/_/g, " ")}
                      </p>
                    </div>

                    {/* Allocated */}
                    <div className="text-right hidden sm:block w-24">
                      <p className="text-[11px] uppercase tracking-wide mb-0.5" style={{ color: "var(--text-tertiary)" }}>Allocated</p>
                      <p className="text-sm font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(allocated)}</p>
                    </div>

                    {/* Spent */}
                    <div className="text-right hidden md:block w-24">
                      <p className="text-[11px] uppercase tracking-wide mb-0.5" style={{ color: "var(--text-tertiary)" }}>Spent</p>
                      <p className="text-sm font-semibold tabular-nums" style={{ color: "var(--text-secondary)" }}>{formatCurrency(spent)}</p>
                    </div>

                    {/* Remaining */}
                    <div className="text-right w-24">
                      <p className="text-[11px] uppercase tracking-wide mb-0.5" style={{ color: "var(--text-tertiary)" }}>Remaining</p>
                      <p className="text-sm font-semibold tabular-nums" style={{ color: isOver ? "var(--status-red)" : "var(--status-green)" }}>{formatCurrency(remaining)}</p>
                    </div>

                    {/* Lines count */}
                    {lineCount > 0 && (
                      <div className="text-right hidden lg:block w-16">
                        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{lineCount} line{lineCount !== 1 ? "s" : ""}</p>
                      </div>
                    )}

                    {/* Chevron */}
                    <ChevronRight className="w-4 h-4 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "var(--text-tertiary)" }} />
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      ) : !showAdd ? (
        <div className="text-center py-16 rounded-md border border-dashed" style={{ borderColor: "var(--border-strong)" }}>
          <Building2 className="w-10 h-10 mx-auto mb-3 opacity-20" style={{ color: "var(--text-secondary)" }} />
          <p className="font-semibold" style={{ color: "var(--text-secondary)" }}>No accounts yet</p>
          <button onClick={() => setShowAdd(true)} className="mt-3 text-sm underline" style={{ color: "var(--accent-blue)" }}>
            Add your first account
          </button>
        </div>
      ) : null}

      {/* Open Banking */}
      <div>
        <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--text-secondary)" }}>Open Banking</h2>
        <BasiqConnect />
      </div>
    </div>
  );
}

export default function AccountsPage() {
  const { data: budget } = useGetActiveBudget();
  if (!budget) return <div className="p-8 text-center text-sm animate-pulse" style={{ color: "var(--text-tertiary)" }}>Loading…</div>;
  return <AccountsPageContent budget={budget} />;
}
