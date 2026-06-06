import { useState, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  X,
  Upload,
  FileText,
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle,
  ArrowLeft,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Bucket {
  id: number;
  name: string;
  accountType: string;
  colour: string;
}

interface ParseResult {
  headers: string[];
  preview: Record<string, string>[];
  detectedMapping: Record<string, string>;
  totalRows: number;
}

type Step = "upload" | "map" | "account" | "confirm" | "done";

const FIELD_OPTIONS = [
  { value: "", label: "— Skip —" },
  { value: "date", label: "Date" },
  { value: "description", label: "Description" },
  { value: "amount", label: "Amount (single column)" },
  { value: "debit", label: "Debit (expense)" },
  { value: "credit", label: "Credit (income)" },
];

async function fetchJson(url: string, opts?: RequestInit) {
  const res = await fetch(url, { credentials: "include", ...opts });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || "Request failed");
  }
  return res.json();
}

export function CsvImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: () => void;
}) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [selectedBucketId, setSelectedBucketId] = useState<string>("");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const { data: buckets = [] } = useQuery<Bucket[]>({
    queryKey: ["inbox-buckets"],
    queryFn: () => fetchJson("/api/inbox/buckets"),
  });

  const handleFile = useCallback(async (f: File) => {
    if (!f.name.endsWith(".csv")) {
      setParseError("Only CSV files are supported. Please export your transactions as a .csv file.");
      return;
    }
    setFile(f);
    setParsing(true);
    setParseError(null);
    try {
      const form = new FormData();
      form.append("file", f);
      const result: ParseResult = await fetchJson("/api/inbox/parse-csv", {
        method: "POST",
        body: form,
      });
      setParseResult(result);
      setColumnMapping(result.detectedMapping);
      setStep("map");
    } catch (e: any) {
      setParseError(e.message || "Failed to parse file");
    } finally {
      setParsing(false);
    }
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const handleImport = async () => {
    if (!file || !selectedBucketId) return;
    setImporting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("bucketId", selectedBucketId);
      form.append("columnMapping", JSON.stringify(columnMapping));
      form.append("skipDuplicates", skipDuplicates ? "true" : "false");
      const result = await fetchJson("/api/inbox/import-csv", {
        method: "POST",
        body: form,
      });
      setImportResult(result);
      setStep("done");
      onImported();
    } catch (e: any) {
      toast({ title: "Import failed", description: e.message, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  const requiredMapped = () => {
    const fields = Object.values(columnMapping);
    return fields.includes("date") && fields.includes("description") &&
      (fields.includes("amount") || (fields.includes("debit") && fields.includes("credit")));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.7)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl flex flex-col max-h-[90vh]"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-default)" }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-3">
            {step !== "upload" && step !== "done" && (
              <button
                onClick={() => {
                  if (step === "map") setStep("upload");
                  if (step === "account") setStep("map");
                  if (step === "confirm") setStep("account");
                }}
                className="p-1 rounded"
                style={{ color: "var(--text-tertiary)" }}
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <FileText size={18} style={{ color: "var(--accent-blue)" }} />
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Import CSV
            </h2>
          </div>
          <button onClick={onClose} style={{ color: "var(--text-tertiary)" }}>
            <X size={18} />
          </button>
        </div>

        {/* Step indicators */}
        <div className="flex items-center gap-1 px-6 py-3 border-b" style={{ borderColor: "var(--border-default)" }}>
          {(["upload", "map", "account", "confirm"] as Step[]).map((s, i) => {
            const labels: Record<Step, string> = { upload: "Upload", map: "Columns", account: "Account", confirm: "Review", done: "Done" };
            const steps: Step[] = ["upload", "map", "account", "confirm"];
            const current = steps.indexOf(step);
            const thisIdx = steps.indexOf(s);
            const isActive = s === step;
            const isDone = current > thisIdx;
            return (
              <div key={s} className="flex items-center gap-1">
                <div className="flex items-center gap-1.5">
                  <div
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-semibold"
                    style={{
                      backgroundColor: isActive ? "var(--accent-blue)" : isDone ? "var(--status-green)" : "var(--bg-hover)",
                      color: isActive || isDone ? "#fff" : "var(--text-tertiary)",
                    }}
                  >
                    {isDone ? "✓" : i + 1}
                  </div>
                  <span className="text-[11px]" style={{ color: isActive ? "var(--text-primary)" : "var(--text-tertiary)" }}>
                    {labels[s]}
                  </span>
                </div>
                {i < 3 && <ChevronRight size={10} style={{ color: "var(--text-tertiary)" }} className="mx-0.5" />}
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">

          {/* ---- STEP: UPLOAD ---- */}
          {step === "upload" && (
            <div className="space-y-4">
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                Export your transactions from your bank's online banking as a CSV file and upload it here. Most Australian banks support CSV export.
              </p>

              <div
                className="rounded-xl border-2 border-dashed flex flex-col items-center justify-center py-12 gap-3 cursor-pointer transition-colors"
                style={{
                  borderColor: dragOver ? "var(--accent-blue)" : "var(--border-default)",
                  backgroundColor: dragOver ? "rgba(59,130,246,0.05)" : "transparent",
                }}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileRef.current?.click()}
              >
                {parsing ? (
                  <Loader2 className="w-8 h-8 animate-spin" style={{ color: "var(--accent-blue)" }} />
                ) : (
                  <Upload className="w-8 h-8" style={{ color: dragOver ? "var(--accent-blue)" : "var(--text-tertiary)" }} />
                )}
                <div className="text-center">
                  <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                    {parsing ? "Parsing file..." : "Drop your CSV file here"}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                    or click to browse · CSV format · max 10MB
                  </p>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }}
                />
              </div>

              {parseError && (
                <div className="flex items-start gap-2 p-3 rounded-lg text-sm" style={{ backgroundColor: "rgba(239,68,68,0.08)", color: "var(--status-red)" }}>
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  {parseError}
                </div>
              )}

              <div className="text-xs space-y-1 pt-1" style={{ color: "var(--text-tertiary)" }}>
                <p className="font-medium" style={{ color: "var(--text-secondary)" }}>Supported banks:</p>
                <p>CommBank · Westpac · ANZ · NAB · Amex · Most other Australian banks</p>
              </div>
            </div>
          )}

          {/* ---- STEP: MAP COLUMNS ---- */}
          {step === "map" && parseResult && (
            <div className="space-y-5">
              <div>
                <p className="text-sm font-medium mb-1" style={{ color: "var(--text-primary)" }}>
                  Map your CSV columns
                </p>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  Found {parseResult.totalRows} rows · {parseResult.headers.length} columns.
                  {Object.keys(parseResult.detectedMapping).length > 0
                    ? " Auto-detected your bank format."
                    : " Please map each column manually."}
                </p>
              </div>

              <div className="space-y-2">
                {parseResult.headers.map((header) => (
                  <div key={header} className="flex items-center gap-3">
                    <div
                      className="text-xs px-2 py-1.5 rounded w-40 shrink-0 truncate"
                      style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)" }}
                      title={header}
                    >
                      {header}
                    </div>
                    <ChevronRight size={12} style={{ color: "var(--text-tertiary)" }} className="shrink-0" />
                    <select
                      value={columnMapping[header] || ""}
                      onChange={(e) =>
                        setColumnMapping((prev) => ({ ...prev, [header]: e.target.value }))
                      }
                      className="text-xs rounded px-2 py-1.5 border flex-1"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: columnMapping[header] ? "rgba(59,130,246,0.4)" : "var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {FIELD_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {/* Preview */}
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: "var(--text-secondary)" }}>Preview (first few rows)</p>
                <div className="overflow-x-auto rounded-lg border" style={{ borderColor: "var(--border-default)" }}>
                  <table className="w-full text-xs">
                    <thead>
                      <tr style={{ backgroundColor: "var(--bg-elevated)" }}>
                        {parseResult.headers.map((h) => (
                          <th key={h} className="text-left px-3 py-2 font-medium" style={{ color: "var(--text-tertiary)", whiteSpace: "nowrap" }}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parseResult.preview.slice(0, 4).map((row, i) => (
                        <tr key={i} style={{ borderTop: "1px solid var(--border-default)" }}>
                          {parseResult.headers.map((h) => (
                            <td key={h} className="px-3 py-2" style={{ color: "var(--text-secondary)", whiteSpace: "nowrap", maxWidth: "160px", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {row[h]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {!requiredMapped() && (
                <div className="flex items-center gap-2 text-xs p-2 rounded" style={{ backgroundColor: "rgba(245,158,11,0.1)", color: "var(--status-amber)" }}>
                  <AlertCircle size={13} />
                  Map at least: Date, Description, and Amount (or Debit + Credit).
                </div>
              )}

              <button
                onClick={() => setStep("account")}
                disabled={!requiredMapped()}
                className="w-full py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 transition-opacity"
                style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
              >
                Continue
              </button>
            </div>
          )}

          {/* ---- STEP: SELECT ACCOUNT ---- */}
          {step === "account" && (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium mb-1" style={{ color: "var(--text-primary)" }}>
                  Which account is this file from?
                </p>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  Select the payment account (bucket) that matches the bank account you exported from.
                </p>
              </div>

              <div className="space-y-2">
                {buckets.map((b) => (
                  <label
                    key={b.id}
                    className="flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors"
                    style={{
                      borderColor: selectedBucketId === String(b.id) ? "var(--accent-blue)" : "var(--border-default)",
                      backgroundColor: selectedBucketId === String(b.id) ? "rgba(59,130,246,0.06)" : "var(--bg-elevated)",
                    }}
                  >
                    <input
                      type="radio"
                      name="bucket"
                      value={b.id}
                      checked={selectedBucketId === String(b.id)}
                      onChange={() => setSelectedBucketId(String(b.id))}
                      className="accent-blue-500"
                    />
                    <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: b.colour }} />
                    <div>
                      <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{b.name}</div>
                      <div className="text-xs capitalize" style={{ color: "var(--text-tertiary)" }}>
                        {b.accountType.replace("_", " ")}
                      </div>
                    </div>
                  </label>
                ))}
                {buckets.length === 0 && (
                  <p className="text-sm text-center py-4" style={{ color: "var(--text-tertiary)" }}>
                    No accounts found. Create a bucket first.
                  </p>
                )}
              </div>

              <button
                onClick={() => setStep("confirm")}
                disabled={!selectedBucketId}
                className="w-full py-2.5 rounded-lg text-sm font-medium disabled:opacity-50"
                style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
              >
                Continue
              </button>
            </div>
          )}

          {/* ---- STEP: CONFIRM ---- */}
          {step === "confirm" && parseResult && (
            <div className="space-y-5">
              <div>
                <p className="text-sm font-medium mb-1" style={{ color: "var(--text-primary)" }}>
                  Ready to import
                </p>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  Review the details below, then click Import.
                </p>
              </div>

              <div
                className="rounded-lg p-4 space-y-2.5 border"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
              >
                <Row label="File" value={file?.name || ""} />
                <Row label="Rows" value={`${parseResult.totalRows} transactions`} />
                <Row
                  label="Account"
                  value={buckets.find((b) => String(b.id) === selectedBucketId)?.name || ""}
                />
                <Row
                  label="Mapped columns"
                  value={Object.entries(columnMapping)
                    .filter(([, v]) => v)
                    .map(([k, v]) => `${k} → ${v}`)
                    .join(", ")}
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-500"
                />
                <span style={{ color: "var(--text-secondary)" }}>
                  Skip duplicate transactions (recommended)
                </span>
              </label>

              <div
                className="text-xs p-3 rounded-lg"
                style={{ backgroundColor: "rgba(59,130,246,0.08)", color: "var(--text-secondary)" }}
              >
                Transactions will be added to your <strong>Inbox</strong> for review — not directly to your budget. You'll assign each one to a budget line from the Inbox page.
              </div>

              <button
                onClick={handleImport}
                disabled={importing}
                className="w-full py-2.5 rounded-lg text-sm font-medium disabled:opacity-60 flex items-center justify-center gap-2"
                style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
              >
                {importing ? (
                  <><Loader2 size={14} className="animate-spin" /> Importing...</>
                ) : (
                  "Import transactions"
                )}
              </button>
            </div>
          )}

          {/* ---- STEP: DONE ---- */}
          {step === "done" && importResult && (
            <div className="flex flex-col items-center justify-center py-8 gap-4">
              <CheckCircle className="w-12 h-12" style={{ color: "var(--status-green)" }} />
              <div className="text-center">
                <p className="text-base font-semibold mb-1" style={{ color: "var(--text-primary)" }}>
                  Import complete!
                </p>
                <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                  {importResult.imported} transaction{importResult.imported !== 1 ? "s" : ""} added to your Inbox.
                  {importResult.skipped > 0 ? ` ${importResult.skipped} duplicate${importResult.skipped !== 1 ? "s" : ""} skipped.` : ""}
                </p>
              </div>
              <button
                onClick={onClose}
                className="px-6 py-2.5 rounded-lg text-sm font-medium"
                style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
              >
                Go to Inbox
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="text-xs w-32 shrink-0" style={{ color: "var(--text-tertiary)" }}>{label}</span>
      <span className="text-xs font-medium break-all" style={{ color: "var(--text-primary)" }}>{value}</span>
    </div>
  );
}
