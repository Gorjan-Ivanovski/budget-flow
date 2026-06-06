import { useState, useCallback, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Inbox as InboxIcon,
  Upload,
  CheckCircle,
  X,
  Check,
  ChevronDown,
  Loader2,
  AlertCircle,
  ArrowUpDown,
  BadgeCheck,
  Filter,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { CsvImportModal } from "@/components/csv-import-modal";
import { cn } from "@/lib/utils";

// ---------- types ----------

interface InboxItem {
  id: number;
  source: string;
  date: string;
  description: string;
  amount: number;
  merchant_name: string | null;
  suggested_budget_line_id: number | null;
  suggested_line_name: string | null;
  target_bucket_id: number | null;
  bucket_name: string | null;
  status: string;
  import_batch_id: string | null;
}

interface BudgetLine {
  id: number;
  name: string;
  category: string;
  bucketName: string | null;
}

// ---------- api helpers ----------

async function fetchJson(url: string, opts?: RequestInit) {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || "Request failed");
  }
  return res.json();
}

// ---------- component ----------

export default function InboxPage() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkLineId, setBulkLineId] = useState<string>("");
  const [lineSelections, setLineSelections] = useState<Record<number, string>>({});
  const [showImport, setShowImport] = useState(false);
  const [filterBucket, setFilterBucket] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const { data: items = [], isLoading, isError } = useQuery<InboxItem[]>({
    queryKey: ["inbox", "pending"],
    queryFn: () => fetchJson("/api/inbox"),
    refetchInterval: 30000,
  });

  const { data: budgetLines = [] } = useQuery<BudgetLine[]>({
    queryKey: ["inbox-budget-lines"],
    queryFn: () => fetchJson("/api/inbox/budget-lines"),
  });

  const assignMutation = useMutation({
    mutationFn: ({ inboxId, budgetLineId }: { inboxId: number; budgetLineId: number }) =>
      fetchJson("/api/inbox/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inboxId, budgetLineId }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["inbox-count"] });
      toast({ title: "Transaction assigned", description: "Added to your budget." });
    },
    onError: (e: any) => toast({ title: "Failed to assign", description: e.message, variant: "destructive" }),
  });

  const bulkAssignMutation = useMutation({
    mutationFn: ({ inboxIds, budgetLineId }: { inboxIds: number[]; budgetLineId: number }) =>
      fetchJson("/api/inbox/assign-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inboxIds, budgetLineId }),
      }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["inbox-count"] });
      setSelectedIds(new Set());
      setBulkLineId("");
      toast({ title: `${data.assigned} transactions assigned` });
    },
    onError: (e: any) => toast({ title: "Failed to assign", description: e.message, variant: "destructive" }),
  });

  const ignoreMutation = useMutation({
    mutationFn: (inboxIds: number[]) =>
      fetchJson("/api/inbox/ignore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inboxIds }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["inbox-count"] });
      setSelectedIds(new Set());
      toast({ title: "Transactions ignored" });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  // Unique bucket names for filter
  const bucketNames = Array.from(new Set(items.map((i) => i.bucket_name).filter(Boolean))) as string[];

  const displayed = [...items]
    .filter((i) => filterBucket === "all" || i.bucket_name === filterBucket)
    .sort((a, b) =>
      sortOrder === "newest"
        ? new Date(b.date).getTime() - new Date(a.date).getTime()
        : new Date(a.date).getTime() - new Date(b.date).getTime()
    );

  const allSelected = displayed.length > 0 && displayed.every((i) => selectedIds.has(i.id));

  const toggleAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(displayed.map((i) => i.id)));
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleAssign = (item: InboxItem) => {
    const lineId = parseInt(lineSelections[item.id] || String(item.suggested_budget_line_id || ""));
    if (!lineId) {
      toast({ title: "Select a budget line first", variant: "destructive" });
      return;
    }
    assignMutation.mutate({ inboxId: item.id, budgetLineId: lineId });
  };

  const handleBulkAssign = () => {
    if (!bulkLineId || selectedIds.size === 0) return;
    bulkAssignMutation.mutate({ inboxIds: Array.from(selectedIds), budgetLineId: parseInt(bulkLineId) });
  };

  const formatDate = (d: string) =>
    new Date(d + "T00:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" });

  const formatAmount = (n: number) => {
    const abs = Math.abs(n).toFixed(2);
    return n < 0 ? `-$${abs}` : `+$${abs}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <InboxIcon className="w-5 h-5" style={{ color: "var(--accent-blue)" }} />
            <h1 className="text-xl font-semibold" style={{ color: "var(--text-primary)" }}>
              Transaction Inbox
            </h1>
            {items.length > 0 && (
              <span
                className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full"
                style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
              >
                {items.length}
              </span>
            )}
          </div>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Review imported transactions and assign them to budget lines.
          </p>
        </div>
        <button
          onClick={() => setShowImport(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
        >
          <Upload size={15} />
          Import CSV
        </button>
      </div>

      {/* Filters + Sort */}
      {items.length > 0 && (
        <div className="flex items-center gap-3 flex-wrap">
          {/* Bucket filter */}
          {bucketNames.length > 1 && (
            <div className="flex items-center gap-1.5">
              <Filter size={13} style={{ color: "var(--text-tertiary)" }} />
              <select
                value={filterBucket}
                onChange={(e) => setFilterBucket(e.target.value)}
                className="text-xs rounded px-2 py-1.5 border"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-secondary)",
                }}
              >
                <option value="all">All accounts</option>
                {bucketNames.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          )}
          {/* Sort */}
          <button
            onClick={() => setSortOrder((s) => s === "newest" ? "oldest" : "newest")}
            className="flex items-center gap-1.5 text-xs px-2 py-1.5 rounded border"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowUpDown size={12} />
            {sortOrder === "newest" ? "Newest first" : "Oldest first"}
          </button>

          <span className="text-xs ml-auto" style={{ color: "var(--text-tertiary)" }}>
            {displayed.length} transaction{displayed.length !== 1 ? "s" : ""}
          </span>
        </div>
      )}

      {/* Bulk action bar */}
      {selectedIds.size > 0 && (
        <div
          className="flex items-center gap-3 p-3 rounded-lg border flex-wrap"
          style={{ backgroundColor: "rgba(59,130,246,0.06)", borderColor: "rgba(59,130,246,0.25)" }}
        >
          <span className="text-sm font-medium" style={{ color: "var(--accent-blue)" }}>
            {selectedIds.size} selected
          </span>
          <select
            value={bulkLineId}
            onChange={(e) => setBulkLineId(e.target.value)}
            className="text-xs rounded px-2 py-1.5 border flex-1 min-w-[180px] max-w-xs"
            style={{
              backgroundColor: "var(--bg-input)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <option value="">Select budget line...</option>
            {budgetLines.map((bl) => (
              <option key={bl.id} value={bl.id}>{bl.name}{bl.bucketName ? ` (${bl.bucketName})` : ""}</option>
            ))}
          </select>
          <button
            onClick={handleBulkAssign}
            disabled={!bulkLineId || bulkAssignMutation.isPending}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded font-medium disabled:opacity-50"
            style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
          >
            {bulkAssignMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
            Assign all
          </button>
          <button
            onClick={() => ignoreMutation.mutate(Array.from(selectedIds))}
            disabled={ignoreMutation.isPending}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded font-medium disabled:opacity-50"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)", border: "1px solid var(--border-default)" }}
          >
            <X size={12} />
            Ignore all
          </button>
          <button onClick={() => setSelectedIds(new Set())} className="ml-auto text-xs" style={{ color: "var(--text-tertiary)" }}>
            Clear
          </button>
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: "var(--text-tertiary)" }} />
        </div>
      )}

      {/* Error */}
      {isError && (
        <div className="flex items-center gap-2 p-4 rounded-lg" style={{ backgroundColor: "rgba(239,68,68,0.08)", color: "var(--status-red)" }}>
          <AlertCircle size={16} />
          <span className="text-sm">Failed to load inbox. Try refreshing.</span>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !isError && displayed.length === 0 && (
        <div
          className="flex flex-col items-center justify-center py-16 rounded-xl border"
          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}
        >
          <BadgeCheck className="w-10 h-10 mb-3" style={{ color: "var(--status-green)" }} />
          <p className="text-base font-medium mb-1" style={{ color: "var(--text-primary)" }}>All caught up!</p>
          <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
            No transactions waiting for review.
          </p>
          <button
            onClick={() => setShowImport(true)}
            className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg border"
            style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
          >
            <Upload size={14} /> Import CSV
          </button>
        </div>
      )}

      {/* Transaction list */}
      {!isLoading && displayed.length > 0 && (
        <div
          className="rounded-xl border overflow-hidden"
          style={{ borderColor: "var(--border-default)" }}
        >
          {/* Table header */}
          <div
            className="grid grid-cols-12 gap-2 px-4 py-2.5 text-[11px] font-medium border-b"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)", color: "var(--text-tertiary)" }}
          >
            <div className="col-span-1 flex items-center">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="w-3.5 h-3.5 rounded accent-blue-500"
              />
            </div>
            <div className="col-span-2">Date</div>
            <div className="col-span-4">Description</div>
            <div className="col-span-1 text-right">Amount</div>
            <div className="col-span-4 text-right">Budget Line</div>
          </div>

          {/* Rows */}
          {displayed.map((item, idx) => {
            const isSelected = selectedIds.has(item.id);
            const currentLineId = lineSelections[item.id] || String(item.suggested_budget_line_id || "");
            const isSuggested = !lineSelections[item.id] && !!item.suggested_budget_line_id;
            const isAssigning = assignMutation.isPending && assignMutation.variables?.inboxId === item.id;

            return (
              <div
                key={item.id}
                className="grid grid-cols-12 gap-2 px-4 py-3 border-b items-center"
                style={{
                  borderColor: "var(--border-default)",
                  backgroundColor: isSelected ? "rgba(59,130,246,0.05)" : idx % 2 === 0 ? "var(--bg-primary)" : "var(--bg-elevated)",
                }}
              >
                {/* Checkbox */}
                <div className="col-span-1">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleOne(item.id)}
                    className="w-3.5 h-3.5 rounded accent-blue-500"
                  />
                </div>

                {/* Date + account */}
                <div className="col-span-2 min-w-0">
                  <div className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                    {formatDate(item.date)}
                  </div>
                  {item.bucket_name && (
                    <div className="text-[10px] truncate" style={{ color: "var(--text-tertiary)" }}>
                      {item.bucket_name}
                    </div>
                  )}
                </div>

                {/* Description */}
                <div className="col-span-4 min-w-0">
                  <div className="text-sm truncate" style={{ color: "var(--text-primary)" }}>
                    {item.description}
                  </div>
                  {isSuggested && (
                    <div className="text-[10px] flex items-center gap-0.5 mt-0.5" style={{ color: "var(--accent-blue)" }}>
                      <BadgeCheck size={9} />
                      Suggested
                    </div>
                  )}
                </div>

                {/* Amount */}
                <div
                  className="col-span-1 text-right text-sm font-medium tabular-nums"
                  style={{ color: item.amount < 0 ? "var(--status-red)" : "var(--status-green)" }}
                >
                  {formatAmount(item.amount)}
                </div>

                {/* Line selector + assign */}
                <div className="col-span-4 flex items-center gap-1.5 justify-end">
                  <select
                    value={currentLineId}
                    onChange={(e) =>
                      setLineSelections((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="text-xs rounded px-2 py-1.5 border flex-1 min-w-0"
                    style={{
                      backgroundColor: "var(--bg-input)",
                      borderColor: isSuggested ? "rgba(59,130,246,0.4)" : "var(--border-default)",
                      color: "var(--text-primary)",
                      maxWidth: "160px",
                    }}
                  >
                    <option value="">Select line...</option>
                    {budgetLines.map((bl) => (
                      <option key={bl.id} value={bl.id}>{bl.name}</option>
                    ))}
                  </select>

                  <button
                    onClick={() => handleAssign(item)}
                    disabled={!currentLineId || isAssigning}
                    title="Assign to budget line"
                    className="flex items-center justify-center w-7 h-7 rounded shrink-0 disabled:opacity-40 transition-opacity"
                    style={{ backgroundColor: "var(--status-green)", color: "#fff" }}
                  >
                    {isAssigning ? <Loader2 size={12} className="animate-spin" /> : <Check size={13} />}
                  </button>

                  <button
                    onClick={() => ignoreMutation.mutate([item.id])}
                    disabled={ignoreMutation.isPending}
                    title="Ignore this transaction"
                    className="flex items-center justify-center w-7 h-7 rounded shrink-0 disabled:opacity-40"
                    style={{ backgroundColor: "var(--bg-hover)", color: "var(--text-tertiary)" }}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showImport && (
        <CsvImportModal
          onClose={() => setShowImport(false)}
          onImported={() => {
            qc.invalidateQueries({ queryKey: ["inbox"] });
            qc.invalidateQueries({ queryKey: ["inbox-count"] });
            setShowImport(false);
          }}
        />
      )}
    </div>
  );
}
