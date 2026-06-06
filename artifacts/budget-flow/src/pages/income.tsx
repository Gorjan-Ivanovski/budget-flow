import { useGetActiveBudget, useListIncomeSources, useCreateIncomeSource, useDeleteIncomeSource } from "@workspace/api-client-react";
import { formatCurrency, cn } from "@/lib/utils";
import { Plus, Trash2, Loader2, ArrowLeft, Pencil, Check, X } from "lucide-react";
import { useState } from "react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";

const FREQUENCIES = [
  { value: "weekly", label: "Weekly" },
  { value: "fortnightly", label: "Fortnightly" },
  { value: "monthly", label: "Monthly" },
  { value: "one-off", label: "One-off" },
];

const INPUT_CLASS = "w-full px-3 py-2 rounded-md text-sm focus:outline-none transition-colors";
const inputStyle = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};
const inputFocusHandlers = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
  (e.target as HTMLElement).style.borderColor = "var(--border-focus)";
};
const inputBlurHandlers = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
  (e.target as HTMLElement).style.borderColor = "var(--border-strong)";
};

function IncludeToggle({ src, budgetId }: { src: { id: number; includeInBudget: boolean }; budgetId: number }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/budgets/${budgetId}/income/${src.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ includeInBudget: !src.includeInBudget }),
      });
      if (!res.ok) throw new Error("Failed to update");
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries(),
    onError: () => toast({ title: "Could not update source", variant: "destructive" }),
  });

  return (
    <button
      type="button"
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending}
      title={src.includeInBudget ? "Counted in budget — click to exclude" : "Excluded — click to include"}
      className="relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 transition-colors duration-200 focus:outline-none disabled:opacity-50"
      style={{
        borderColor: src.includeInBudget ? "var(--accent-blue)" : "var(--border-strong)",
        backgroundColor: src.includeInBudget ? "var(--accent-blue)" : "var(--border-strong)",
      }}
    >
      <span
        className="pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200"
        style={{ marginTop: "1px", transform: src.includeInBudget ? "translateX(14px)" : "translateX(2px)" }}
      />
    </button>
  );
}

function EditableRow({ src, budgetId, onDone }: { src: { id: number; name: string; amount: number; frequency: string; includeInBudget: boolean }; budgetId: number; onDone: () => void }) {
  const [name, setName] = useState(src.name);
  const [amount, setAmount] = useState(String(src.amount));
  const [freq, setFreq] = useState(src.frequency);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/budgets/${budgetId}/income/${src.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: name.trim(), amount: parseFloat(amount) || 0, frequency: freq }),
      });
      if (!res.ok) throw new Error("Failed to update");
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Income source updated" }); onDone(); },
    onError: () => toast({ title: "Could not update source", variant: "destructive" }),
  });

  return (
    <div className="p-4 flex flex-col sm:flex-row gap-3 items-end border-b" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
      <div className="flex-1 min-w-0">
        <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Name</label>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} style={inputStyle} autoFocus onFocus={inputFocusHandlers} onBlur={inputBlurHandlers} />
      </div>
      <div className="w-full sm:w-32">
        <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Amount</label>
        <div className="relative">
          <span className="absolute left-3 top-2.5 text-sm" style={{ color: "var(--text-tertiary)" }}>$</span>
          <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT_CLASS + " pl-7"} style={inputStyle} onFocus={inputFocusHandlers} onBlur={inputBlurHandlers} />
        </div>
      </div>
      <div className="w-full sm:w-36">
        <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Frequency</label>
        <select value={freq} onChange={(e) => setFreq(e.target.value)} className={INPUT_CLASS} style={inputStyle} onFocus={inputFocusHandlers} onBlur={inputBlurHandlers}>
          {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
      </div>
      <div className="flex gap-2 shrink-0">
        <button onClick={() => mutation.mutate()} disabled={mutation.isPending || !name.trim()} className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
          {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          Save
        </button>
        <button onClick={onDone} className="p-2 rounded-md transition-colors" style={{ color: "var(--text-secondary)" }} onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }} onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}>
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function IncomePage() {
  const { data: budget } = useGetActiveBudget();
  const { data: sources } = useListIncomeSources(budget?.id ?? 0, { enabled: !!budget?.id });
  const { mutate: addSrc, isPending: isAdding } = useCreateIncomeSource();
  const { mutate: deleteSrc, isPending: isDeleting } = useDeleteIncomeSource();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [freq, setFreq] = useState("monthly");
  const [editingId, setEditingId] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!budget?.id || !name.trim() || !amount) return;
    addSrc({ budgetId: budget.id, name: name.trim(), amount: parseFloat(amount), frequency: freq }, {
      onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Income source added" }); setName(""); setAmount(""); },
    });
  };

  const handleDelete = (id: number) => {
    if (!budget?.id) return;
    deleteSrc({ budgetId: budget.id, incomeId: id }, {
      onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Income source removed" }); },
    });
  };

  const includedSources = sources?.filter((s) => s.includeInBudget) ?? [];
  const total = includedSources.reduce((s, i) => s + i.amount, 0);
  const excludedCount = (sources?.length ?? 0) - includedSources.length;
  const periodLabel = budget?.periodType ? budget.periodType.charAt(0).toUpperCase() + budget.periodType.slice(1) : "Period";

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm transition-colors" style={{ color: "var(--text-secondary)" }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; }}
      >
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </Link>

      <div>
        <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>Income Sources</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
          {periodLabel} total:{" "}
          <span className="text-lg font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(total)}</span>
          {excludedCount > 0 && (
            <span className="ml-2" style={{ color: "var(--text-tertiary)" }}>({excludedCount} source{excludedCount !== 1 ? "s" : ""} excluded)</span>
          )}
        </p>
      </div>

      <div className="rounded-md overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
        {/* Add form */}
        <div className="p-4 border-b" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
          <h3 className="text-sm font-semibold mb-3" style={{ color: "var(--text-primary)" }}>Add New Source</h3>
          <form onSubmit={handleAdd} className="flex flex-col md:flex-row gap-3 items-end">
            <div className="w-full md:flex-1">
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Name</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} style={inputStyle} placeholder="e.g. Salary" onFocus={inputFocusHandlers} onBlur={inputBlurHandlers} />
            </div>
            <div className="w-full md:w-32">
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Amount</label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-sm" style={{ color: "var(--text-tertiary)" }}>$</span>
                <input type="number" required step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT_CLASS + " pl-7"} style={inputStyle} placeholder="0.00" onFocus={inputFocusHandlers} onBlur={inputBlurHandlers} />
              </div>
            </div>
            <div className="w-full md:w-36">
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Frequency</label>
              <select value={freq} onChange={(e) => setFreq(e.target.value)} className={INPUT_CLASS} style={inputStyle} onFocus={inputFocusHandlers} onBlur={inputBlurHandlers}>
                {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
            <button type="submit" disabled={isAdding} className="w-full md:w-auto px-4 py-2 rounded-md text-sm font-medium flex justify-center items-center gap-1.5 transition-colors disabled:opacity-50" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}>
              {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Plus className="w-4 h-4" /> Add</>}
            </button>
          </form>
        </div>

        {/* Source list */}
        <div>
          {!sources || sources.length === 0 ? (
            <p className="p-8 text-center text-sm" style={{ color: "var(--text-tertiary)" }}>No income sources added yet.</p>
          ) : (
            sources.map((src) => (
              <div key={src.id}>
                {editingId === src.id ? (
                  <EditableRow src={src} budgetId={budget!.id} onDone={() => setEditingId(null)} />
                ) : (
                  <div
                    className={cn("px-4 py-3 flex items-center justify-between group transition-colors border-b last:border-b-0", !src.includeInBudget && "opacity-50")}
                    style={{ borderColor: "var(--border-default)" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <IncludeToggle src={src} budgetId={budget!.id} />
                      <div className="min-w-0">
                        <h4 className={cn("text-sm font-medium", !src.includeInBudget && "line-through")} style={{ color: "var(--text-primary)", textDecorationColor: "var(--text-tertiary)" }}>
                          {src.name}
                        </h4>
                        <p className="text-xs capitalize flex items-center gap-1.5" style={{ color: "var(--text-tertiary)" }}>
                          {src.frequency}
                          {!src.includeInBudget && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded" style={{ backgroundColor: "var(--bg-hover)", color: "var(--text-tertiary)" }}>excluded</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-base font-semibold tabular-nums" style={{ color: !src.includeInBudget ? "var(--text-tertiary)" : "var(--text-primary)" }}>
                        {formatCurrency(src.amount)}
                      </span>
                      <button onClick={() => setEditingId(src.id)} className="p-1.5 rounded-md transition-all opacity-0 group-hover:opacity-100 focus:opacity-100" style={{ color: "var(--text-tertiary)" }} title="Edit"
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(src.id)} disabled={isDeleting} className="p-1.5 rounded-md transition-all opacity-0 group-hover:opacity-100 focus:opacity-100" style={{ color: "var(--text-tertiary)" }} title="Delete"
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--status-red)"; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {sources && sources.length > 0 && (
          <div className="px-4 py-2.5 border-t" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
              Toggle the switch on each source to include or exclude it from your budget total.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
