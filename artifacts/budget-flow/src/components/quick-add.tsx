import { useState, useRef, useEffect } from "react";
import {
  useGetActiveBudget,
  useQuickAddTransaction,
  useDeleteTransaction,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { formatCurrency, cn } from "@/lib/utils";
import { format } from "date-fns";
import { Check, ChevronDown, ChevronUp, Loader2 } from "lucide-react";

const RECENCY_KEY = "qa_recent_lines";
const MAX_RECENT = 4;

function getRecentLines(): number[] {
  try { return JSON.parse(localStorage.getItem(RECENCY_KEY) || "[]"); }
  catch { return []; }
}
function addRecentLine(lineId: number) {
  const recent = getRecentLines().filter((id) => id !== lineId);
  localStorage.setItem(RECENCY_KEY, JSON.stringify([lineId, ...recent].slice(0, MAX_RECENT)));
}

export function QuickAddBar() {
  const { data: budget } = useGetActiveBudget();
  const { mutate: quickAdd, isPending } = useQuickAddTransaction();
  const { mutate: deleteTransaction } = useDeleteTransaction();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [amount, setAmount] = useState("");
  const [selectedLineId, setSelectedLineId] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [recentLineIds, setRecentLineIds] = useState<number[]>(getRecentLines);

  const amountRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!budget) return null;

  const lines = budget.budgetLines || [];
  const selectedLine = lines.find((l) => l.id === selectedLineId);
  const recentLineObjs = recentLineIds.map((id) => lines.find((l) => l.id === id)).filter(Boolean) as typeof lines;
  const nonRecentLines = lines.filter((l) => !recentLineIds.includes(l.id));

  const linesByBucket: Record<string, typeof lines> = {};
  for (const line of nonRecentLines) {
    const key = line.bucketName || "Unassigned";
    if (!linesByBucket[key]) linesByBucket[key] = [];
    linesByBucket[key].push(line);
  }

  const handleSubmit = () => {
    if (!amount || !selectedLineId || !budget.id) return;
    const lineId = selectedLineId;
    quickAdd(
      {
        data: {
          budgetLineId: lineId,
          amount: parseFloat(amount),
          description: description.trim() || undefined,
          date,
        },
      },
      {
        onSuccess: (tx: any) => {
          const newRecent = [lineId, ...getRecentLines().filter((id) => id !== lineId)].slice(0, MAX_RECENT);
          setRecentLineIds(newRecent);
          addRecentLine(lineId);
          queryClient.invalidateQueries();
          setAmount("");
          setDescription("");
          toast({
            title: `${formatCurrency(parseFloat(amount))} added`,
            description: `${selectedLine?.name ?? ""}`,
            duration: 4000,
            action: (
              <ToastAction
                altText="Undo"
                onClick={() => {
                  deleteTransaction(
                    { budgetId: budget.id, lineId, transactionId: tx.id },
                    {
                      onSuccess: () => {
                        queryClient.invalidateQueries();
                        toast({ title: "Transaction removed", duration: 2000 });
                      },
                    }
                  );
                }}
              >
                Undo
              </ToastAction>
            ),
          });
        },
        onError: (err: any) => {
          toast({ title: "Failed to add transaction", description: err.message, variant: "destructive", duration: 3000 });
        },
      }
    );
  };

  const inputBase = "text-sm transition-colors focus:outline-none";
  const inputSt = { backgroundColor: "var(--bg-input)", border: "1px solid var(--border-strong)", color: "var(--text-primary)" };
  const onFocus = (e: React.FocusEvent<HTMLInputElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-focus)"; };
  const onBlur  = (e: React.FocusEvent<HTMLInputElement>) => { (e.target as HTMLElement).style.borderColor = "var(--border-strong)"; };

  return (
    <div style={{ backgroundColor: "var(--bg-elevated)", borderTop: "1px solid var(--border-default)" }}>
      {/* Main row */}
      <div className="max-w-5xl mx-auto px-3 py-2.5 flex items-center gap-2">
        {/* Label — desktop only */}
        <span className="hidden lg:block text-[11px] font-medium shrink-0 select-none" style={{ color: "var(--text-tertiary)" }}>Log a transaction</span>
        <div className="hidden lg:block w-px h-4 shrink-0" style={{ backgroundColor: "var(--border-default)" }} />

        {/* Amount */}
        <div className="relative shrink-0 w-24 sm:w-28">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium pointer-events-none select-none" style={{ color: "var(--text-tertiary)" }}>$</span>
          <input
            ref={amountRef}
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => {
              const val = e.target.value.replace(/[^0-9.]/g, "");
              setAmount(val);
            }}
            onKeyDown={(e) => { if (e.key === "Enter" && selectedLineId) handleSubmit(); }}
            className={`${inputBase} w-full pl-7 pr-2 py-2.5 rounded-md font-semibold`}
            style={inputSt}
            onFocus={onFocus}
            onBlur={onBlur}
          />
        </div>

        {/* Description — always visible */}
        <input
          type="text"
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && selectedLineId && amount) handleSubmit(); }}
          className={`${inputBase} hidden sm:block shrink-0 w-36 lg:w-44 px-3 py-2.5 rounded-md`}
          style={inputSt}
          onFocus={onFocus}
          onBlur={onBlur}
        />

        {/* Budget line picker */}
        <div className="relative flex-1 min-w-0" ref={pickerRef}>
          <button
            type="button"
            onClick={() => setPickerOpen((o) => !o)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium text-left transition-colors"
            style={{
              backgroundColor: "var(--bg-input)",
              border: pickerOpen ? "1px solid var(--border-focus)" : "1px solid var(--border-strong)",
              color: selectedLine ? "var(--text-primary)" : "var(--text-tertiary)",
            }}
          >
            <span className="truncate">{selectedLine ? selectedLine.name : "Select budget line"}</span>
            <ChevronDown className={cn("w-4 h-4 shrink-0 transition-transform duration-200", pickerOpen && "rotate-180")} style={{ color: "var(--text-tertiary)" }} />
          </button>

          {/* Dropdown */}
          {pickerOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-2 rounded-md border z-[300] overflow-hidden max-h-72 overflow-y-auto" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-strong)", boxShadow: "var(--shadow-md)" }}>
              {recentLineObjs.length > 0 && (
                <>
                  <div className="px-3 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-widest sticky top-0 border-b" style={{ color: "var(--text-tertiary)", backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
                    Recent
                  </div>
                  {recentLineObjs.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => { setSelectedLineId(l.id); setPickerOpen(false); amountRef.current?.focus(); }}
                      className="w-full flex items-center justify-between px-3 py-2.5 text-sm text-left transition-colors"
                      style={{ color: l.id === selectedLineId ? "var(--accent-blue)" : "var(--text-primary)", backgroundColor: l.id === selectedLineId ? "var(--bg-active)" : "transparent" }}
                      onMouseEnter={(e) => { if (l.id !== selectedLineId) (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                      onMouseLeave={(e) => { if (l.id !== selectedLineId) (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                    >
                      <span className="font-medium">{l.name}</span>
                      <span className="text-xs ml-2 shrink-0" style={{ color: "var(--text-tertiary)" }}>via {l.bucketName}</span>
                    </button>
                  ))}
                  {Object.keys(linesByBucket).length > 0 && <div className="mx-2 my-0.5 border-t" style={{ borderColor: "var(--border-default)" }} />}
                </>
              )}

              {Object.entries(linesByBucket).map(([bucketName, bucketLines]) => (
                <div key={bucketName}>
                  <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-widest sticky top-0" style={{ color: "var(--text-tertiary)", backgroundColor: "var(--bg-elevated)" }}>
                    {bucketName}
                  </div>
                  {bucketLines.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => { setSelectedLineId(l.id); setPickerOpen(false); amountRef.current?.focus(); }}
                      className="w-full flex items-center justify-between px-3 py-2.5 text-sm text-left transition-colors"
                      style={{ color: l.id === selectedLineId ? "var(--accent-blue)" : "var(--text-primary)", backgroundColor: l.id === selectedLineId ? "var(--bg-active)" : "transparent" }}
                      onMouseEnter={(e) => { if (l.id !== selectedLineId) (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                      onMouseLeave={(e) => { if (l.id !== selectedLineId) (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                    >
                      <span className="font-medium">{l.name}</span>
                      <span className="text-xs ml-2 shrink-0 font-medium" style={{ color: l.remaining < 0 ? "var(--status-red)" : "var(--status-green)" }}>
                        {l.remaining < 0 ? `Over ${formatCurrency(Math.abs(l.remaining))}` : `${formatCurrency(l.remaining)} left`}
                      </span>
                    </button>
                  ))}
                </div>
              ))}

              {lines.length === 0 && (
                <p className="p-4 text-sm text-center" style={{ color: "var(--text-tertiary)" }}>No budget lines available</p>
              )}
            </div>
          )}
        </div>

        {/* Date toggle — desktop only */}
        <button
          type="button"
          onClick={() => setShowDate((o) => !o)}
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-2 rounded-md transition-colors shrink-0 text-[11px] font-medium"
          style={{ border: "1px solid var(--border-strong)", color: showDate ? "var(--text-primary)" : "var(--text-tertiary)" }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; (e.currentTarget as HTMLElement).style.borderColor = "var(--border-focus)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = showDate ? "var(--text-primary)" : "var(--text-tertiary)"; (e.currentTarget as HTMLElement).style.borderColor = "var(--border-strong)"; }}
          title="Change date"
        >
          {showDate ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{showDate ? "Less" : "Date"}</span>
        </button>

        {/* Add button */}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isPending || !amount || !selectedLineId}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-md font-semibold text-sm transition-colors shrink-0 disabled:opacity-40"
          style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
          onMouseEnter={(e) => { if (!(e.currentTarget as HTMLButtonElement).disabled) (e.currentTarget as HTMLElement).style.backgroundColor = "#ffffff"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--text-primary)"; }}
        >
          {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          <span className="hidden sm:inline">Add</span>
        </button>
      </div>

      {/* Mobile description row (sm and below) */}
      <div className="sm:hidden max-w-5xl mx-auto px-3 pb-2.5">
        <input
          type="text"
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={`${inputBase} w-full px-3 py-2 rounded-md`}
          style={inputSt}
          onFocus={onFocus}
          onBlur={onBlur}
        />
      </div>

      {/* Date row (toggled on desktop) */}
      {showDate && (
        <div className="hidden sm:flex max-w-5xl mx-auto px-3 pb-2.5 gap-2 animate-in slide-in-from-top-1 duration-150">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${inputBase} shrink-0 px-3 py-2 rounded-md`}
            style={inputSt}
            onFocus={onFocus}
            onBlur={onBlur}
          />
        </div>
      )}
    </div>
  );
}
