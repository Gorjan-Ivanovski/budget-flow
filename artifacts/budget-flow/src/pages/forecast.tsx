import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Link } from "wouter";
import { useGetActiveBudget } from "@workspace/api-client-react";
import { formatCurrency, cn } from "@/lib/utils";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  ComposedChart,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Plus,
  X,
  RotateCcw,
  Calendar,
  Sliders,
  Pencil,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

// ─── Types ───────────────────────────────────────────────────────────────────

type ViewPeriod = "weekly" | "fortnightly" | "monthly" | "quarterly" | "annual";

interface OneOffEvent {
  id: string;
  date: string;
  name: string;
  amount: number;
  type: "income" | "expense";
}

interface RawEvent {
  date: Date;
  name: string;
  type: "income" | "expense" | "one-off-income" | "one-off-expense";
  amount: number;
  bucketName?: string;
  eventId?: string;
}

interface ForecastEvent {
  date: string;
  dateLabel: string;
  monthKey: string;
  name: string;
  type: "income" | "expense" | "one-off-income" | "one-off-expense";
  amount: number;
  bucketName?: string;
  runningBalance: number;
  eventId?: string;
}

interface ChartPoint {
  date: string;
  fullDate: string;
  balance: number;
  income: number;
  expense: number;
}

interface DangerZone {
  startDate: string;
  endDate: string;
  days: number;
  lowestBalance: number;
  lowestDate: string;
}

interface ForecastSummary {
  projectedEndBalance: number;
  totalIncome: number;
  totalExpenses: number;
  netCashFlow: number;
  lowestBalance: number;
  lowestBalanceDate: string;
  negativeDays: number;
}

interface ForecastResult {
  events: ForecastEvent[];
  chartData: ChartPoint[];
  summary: ForecastSummary;
  dangerZones: DangerZone[];
}

// ─── Date utilities ──────────────────────────────────────────────────────────

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function addMonths(d: Date, n: number): Date {
  const r = new Date(d);
  r.setMonth(r.getMonth() + n);
  return r;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toDateLabel(d: Date): string {
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function toMonthLabel(d: Date): string {
  return d.toLocaleDateString("en-AU", { month: "long", year: "numeric" });
}

function toChartLabel(d: Date, viewDays: number): string {
  if (viewDays <= 31) return d.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
}

function getViewDays(view: ViewPeriod): number {
  switch (view) {
    case "weekly": return 7;
    case "fortnightly": return 14;
    case "monthly": return 31;
    case "quarterly": return 91;
    case "annual": return 365;
  }
}

function getPeriodCycleDays(periodType: string): number {
  if (periodType === "weekly") return 7;
  if (periodType === "monthly") return 30;
  return 14;
}

function advanceCursor(d: Date, frequency: string): Date {
  switch (frequency) {
    case "weekly": return addDays(d, 7);
    case "fortnightly": return addDays(d, 14);
    case "monthly": return addMonths(d, 1);
    default: return addDays(d, 3650);
  }
}

// ─── Core forecast calculation ────────────────────────────────────────────────

function buildForecast(
  budget: any,
  openingBalance: number,
  viewDays: number,
  incomeMult: number,
  expenseMult: number,
  oneOffEvents: OneOffEvent[],
  dateOverrides: Record<string, string>
): ForecastResult {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const viewEnd = addDays(today, viewDays);

  const periodStart = new Date(budget.startDate + "T00:00:00");
  const periodEnd = new Date(budget.endDate + "T00:00:00");
  const cycleDays = getPeriodCycleDays(budget.periodType);

  const rawEvents: RawEvent[] = [];

  // Generate income events
  for (const src of (budget.incomeSources ?? [])) {
    if (!src.includeInBudget) continue;
    const amount = src.amount * incomeMult;

    let cursor = new Date(periodStart);
    // Advance to the first occurrence on or after today
    while (cursor < today) {
      cursor = advanceCursor(cursor, src.frequency);
    }
    while (cursor <= viewEnd) {
      rawEvents.push({ date: new Date(cursor), name: src.name, type: "income", amount });
      if (src.frequency === "one-off") break;
      cursor = advanceCursor(cursor, src.frequency);
    }
  }

  // Generate expense events from budget lines
  for (const line of (budget.budgetLines ?? [])) {
    const planned = (line.plannedAmount as number) * expenseMult;
    if (planned <= 0) continue;

    const actual = line.actualAmount as number;
    const sortOffset = Math.max(1, ((line.sortOrder ?? 0) % Math.max(1, cycleDays - 2)) + 1);
    // Stable slug for this line (used as eventId prefix, safe key)
    const lineSlug = line.name.replace(/[^a-z0-9]/gi, "_").toLowerCase();

    // Current period: use remaining (avoid double-counting already-spent money)
    const remaining = Math.max(0, planned - actual);
    if (remaining > 0) {
      const eventId = `exp_${lineSlug}_0`;
      const defaultDate = addDays(periodStart, sortOffset);
      const defaultExpDate = defaultDate >= today ? defaultDate : addDays(today, sortOffset % 3 + 1);
      const expDate = dateOverrides[eventId]
        ? new Date(dateOverrides[eventId] + "T00:00:00")
        : defaultExpDate;
      if (expDate <= viewEnd) {
        rawEvents.push({ date: expDate, name: line.name, type: "expense", amount: remaining, bucketName: line.bucketName, eventId });
      }
    }

    // Future periods
    let nextStart = addDays(periodEnd, 1);
    let cycleIdx = 1;
    while (nextStart <= viewEnd) {
      const eventId = `exp_${lineSlug}_${cycleIdx}`;
      const defaultExpDate = addDays(nextStart, sortOffset - 1);
      const expDate = dateOverrides[eventId]
        ? new Date(dateOverrides[eventId] + "T00:00:00")
        : defaultExpDate;
      if (expDate <= viewEnd) {
        rawEvents.push({ date: expDate, name: line.name, type: "expense", amount: planned, bucketName: line.bucketName, eventId });
      }
      nextStart = addDays(nextStart, cycleDays);
      cycleIdx++;
    }
  }

  // One-off what-if events
  for (const e of oneOffEvents) {
    const d = new Date(e.date + "T00:00:00");
    if (d >= today && d <= viewEnd) {
      rawEvents.push({
        date: d,
        name: e.name,
        type: e.type === "income" ? "one-off-income" : "one-off-expense",
        amount: e.amount,
      });
    }
  }

  // Sort: by date, income before expense on same day
  rawEvents.sort((a, b) => {
    const diff = a.date.getTime() - b.date.getTime();
    if (diff !== 0) return diff;
    const aIncome = a.type.includes("income");
    const bIncome = b.type.includes("income");
    if (aIncome && !bIncome) return -1;
    if (!aIncome && bIncome) return 1;
    return 0;
  });

  // Compute running balance for events
  let balance = openingBalance;
  const events: ForecastEvent[] = rawEvents.map((e) => {
    if (e.type.includes("income")) balance += e.amount;
    else balance -= e.amount;
    return {
      date: toISO(e.date),
      dateLabel: toDateLabel(e.date),
      monthKey: toMonthKey(e.date),
      name: e.name,
      type: e.type,
      amount: e.amount,
      bucketName: e.bucketName,
      runningBalance: Math.round(balance * 100) / 100,
      eventId: e.eventId,
    };
  });

  // Generate daily chart data
  const chartData: ChartPoint[] = [];
  let runBal = openingBalance;
  let eIdx = 0;

  for (let d = 0; d <= viewDays; d++) {
    const date = addDays(today, d);
    let dayIncome = 0;
    let dayExpense = 0;
    while (eIdx < rawEvents.length && isSameDay(rawEvents[eIdx].date, date)) {
      const e = rawEvents[eIdx];
      if (e.type.includes("income")) { runBal += e.amount; dayIncome += e.amount; }
      else { runBal -= e.amount; dayExpense += e.amount; }
      eIdx++;
    }
    chartData.push({
      date: toChartLabel(date, viewDays),
      fullDate: toISO(date),
      balance: Math.round(runBal * 100) / 100,
      income: Math.round(dayIncome * 100) / 100,
      expense: Math.round(dayExpense * 100) / 100,
    });
  }

  // Summary
  const totalIncome = events.filter((e) => e.type.includes("income")).reduce((s, e) => s + e.amount, 0);
  const totalExpenses = events.filter((e) => !e.type.includes("income")).reduce((s, e) => s + e.amount, 0);
  const allBalances = chartData.map((d) => d.balance);
  const lowestBalance = allBalances.length ? Math.min(...allBalances) : openingBalance;
  const lowestIdx = allBalances.indexOf(lowestBalance);
  const lowestBalanceDate = lowestIdx >= 0 ? chartData[lowestIdx].date : "";
  const negativeDays = allBalances.filter((b) => b < 0).length;
  const endBalance = chartData[chartData.length - 1]?.balance ?? openingBalance;

  // Danger zones: contiguous runs where balance < 0
  const dangerZones: DangerZone[] = [];
  let inDanger = false;
  let dzStart = 0;
  for (let i = 0; i <= chartData.length; i++) {
    const neg = i < chartData.length && chartData[i].balance < 0;
    if (neg && !inDanger) { inDanger = true; dzStart = i; }
    else if (!neg && inDanger) {
      const zone = chartData.slice(dzStart, i);
      const bals = zone.map((d) => d.balance);
      const low = Math.min(...bals);
      const lowIdx = bals.indexOf(low);
      dangerZones.push({
        startDate: zone[0].date,
        endDate: zone[zone.length - 1].date,
        days: zone.length,
        lowestBalance: low,
        lowestDate: zone[lowIdx].date,
      });
      inDanger = false;
    }
  }

  return {
    events,
    chartData,
    summary: { projectedEndBalance: endBalance, totalIncome, totalExpenses, netCashFlow: totalIncome - totalExpenses, lowestBalance, lowestBalanceDate, negativeDays },
    dangerZones,
  };
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────

function ForecastTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload as ChartPoint;
  if (!data) return null;
  return (
    <div className="rounded-lg border px-3 py-2 text-xs shadow-xl" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)", minWidth: "160px" }}>
      <div className="font-semibold mb-1.5" style={{ color: "var(--text-primary)" }}>{data.date}</div>
      <div className="flex justify-between gap-4">
        <span style={{ color: "var(--text-tertiary)" }}>Balance</span>
        <span className="font-semibold tabular-nums" style={{ color: data.balance < 0 ? "var(--status-red)" : "var(--text-primary)" }}>
          {formatCurrency(data.balance)}
        </span>
      </div>
      {data.income > 0 && (
        <div className="flex justify-between gap-4 mt-0.5">
          <span style={{ color: "var(--text-tertiary)" }}>Income</span>
          <span className="tabular-nums" style={{ color: "var(--status-green)" }}>+{formatCurrency(data.income)}</span>
        </div>
      )}
      {data.expense > 0 && (
        <div className="flex justify-between gap-4 mt-0.5">
          <span style={{ color: "var(--text-tertiary)" }}>Expenses</span>
          <span className="tabular-nums" style={{ color: "var(--text-secondary)" }}>-{formatCurrency(data.expense)}</span>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

const VIEW_OPTIONS: { value: ViewPeriod; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "fortnightly", label: "Fortnightly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "annual", label: "Annual" },
];

export default function Forecast() {
  const { data: budget, isLoading } = useGetActiveBudget();
  const { toast } = useToast();

  const [viewPeriod, setViewPeriod] = useState<ViewPeriod>("annual");
  const [openingBalance, setOpeningBalance] = useState(0);
  const [openingInput, setOpeningInput] = useState("0");
  const [minSafe, setMinSafe] = useState(0);
  const [minSafeInput, setMinSafeInput] = useState("0");
  const [incomeMult, setIncomeMult] = useState(100);
  const [expenseMult, setExpenseMult] = useState(100);
  const [oneOffEvents, setOneOffEvents] = useState<OneOffEvent[]>([]);
  const [showWhatIf, setShowWhatIf] = useState(false);
  const [showWhatIfForm, setShowWhatIfForm] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newType, setNewType] = useState<"income" | "expense">("expense");
  const [savingBalance, setSavingBalance] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [dateOverrides, setDateOverrides] = useState<Record<string, string>>({});
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load opening balance from server on mount
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => r.json())
      .then((u) => {
        const bal = u.openingBalance ?? 0;
        setOpeningBalance(bal);
        setOpeningInput(bal === 0 ? "" : String(bal));
      })
      .catch(() => {});
  }, []);

  // Debounced save of opening balance
  const saveOpeningBalance = useCallback((val: number) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSavingBalance(true);
      try {
        await fetch("/api/auth/profile", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ openingBalance: val }),
        });
      } catch {
        toast({ title: "Couldn't save balance", variant: "destructive" });
      } finally {
        setSavingBalance(false);
      }
    }, 1200);
  }, [toast]);

  const handleOpeningBlur = () => {
    const parsed = parseFloat(openingInput.replace(/,/g, "")) || 0;
    setOpeningBalance(parsed);
    setOpeningInput(parsed === 0 ? "" : String(parsed));
    saveOpeningBalance(parsed);
  };

  const handleMinSafeBlur = () => {
    const parsed = parseFloat(minSafeInput.replace(/,/g, "")) || 0;
    setMinSafe(parsed);
    setMinSafeInput(parsed === 0 ? "" : String(parsed));
  };

  const viewDays = getViewDays(viewPeriod);

  const forecast = useMemo((): ForecastResult | null => {
    if (!budget) return null;
    return buildForecast(budget, openingBalance, viewDays, incomeMult / 100, expenseMult / 100, oneOffEvents, dateOverrides);
  }, [budget, openingBalance, viewDays, incomeMult, expenseMult, oneOffEvents, dateOverrides]);

  // Decimate chart data for long views to keep rendering fast
  const chartData = useMemo(() => {
    if (!forecast) return [];
    const step = viewDays <= 31 ? 1 : viewDays <= 91 ? 3 : 7;
    return forecast.chartData.filter((_, i) => i % step === 0 || i === forecast.chartData.length - 1);
  }, [forecast, viewDays]);

  // Determine X-axis tick frequency
  const xTickCount = viewDays <= 14 ? chartData.length : viewDays <= 31 ? 8 : viewDays <= 91 ? 10 : 13;

  // Chart domain and gradient stops
  const { chartDomain, zeroPct, hasNegative } = useMemo(() => {
    if (!chartData.length) return { chartDomain: [0, 1000] as [number, number], zeroPct: 0, hasNegative: false };
    const bals = chartData.map((d) => d.balance);
    const minBal = Math.min(...bals);
    const maxBal = Math.max(...bals);
    const hasNeg = minBal < 0;
    const domainMin = hasNeg ? minBal * 1.2 : Math.min(minBal * 0.85, 0);
    const domainMax = Math.max(maxBal * 1.15, 100);
    const totalRange = domainMax - domainMin;
    const pct = totalRange > 0 ? ((domainMax - 0) / totalRange) * 100 : 100;
    return { chartDomain: [domainMin, domainMax] as [number, number], zeroPct: Math.max(0, Math.min(100, pct)), hasNegative: hasNeg };
  }, [chartData]);

  // Group timeline events by month
  const groupedEvents = useMemo(() => {
    if (!forecast) return [];
    const groups: { key: string; label: string; events: ForecastEvent[]; totalIncome: number; totalExpenses: number; endBalance: number }[] = [];
    const byKey: Record<string, ForecastEvent[]> = {};
    for (const e of forecast.events) {
      (byKey[e.monthKey] ??= []).push(e);
    }
    for (const [key, evs] of Object.entries(byKey)) {
      const firstDate = new Date(evs[0].date + "T00:00:00");
      const totalIncome = evs.filter((e) => e.type.includes("income")).reduce((s, e) => s + e.amount, 0);
      const totalExpenses = evs.filter((e) => !e.type.includes("income")).reduce((s, e) => s + e.amount, 0);
      const endBalance = evs[evs.length - 1].runningBalance;
      groups.push({ key, label: toMonthLabel(firstDate), events: evs, totalIncome, totalExpenses, endBalance });
    }
    groups.sort((a, b) => a.key.localeCompare(b.key));
    return groups;
  }, [forecast]);

  const hasWhatIf = incomeMult !== 100 || expenseMult !== 100 || oneOffEvents.length > 0;

  const addOneOff = () => {
    const amt = parseFloat(newAmount.replace(/,/g, ""));
    if (!newDate || !newName || isNaN(amt) || amt <= 0) {
      toast({ title: "Please fill in all fields with valid values", variant: "destructive" });
      return;
    }
    setOneOffEvents((prev) => [...prev, { id: crypto.randomUUID(), date: newDate, name: newName, amount: amt, type: newType }]);
    setNewDate(""); setNewName(""); setNewAmount(""); setNewType("expense");
  };

  const resetWhatIf = () => {
    setIncomeMult(100);
    setExpenseMult(100);
    setOneOffEvents([]);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <span className="text-sm" style={{ color: "var(--text-tertiary)" }}>Loading forecast...</span>
      </div>
    );
  }

  if (!budget) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <span className="text-sm" style={{ color: "var(--text-tertiary)" }}>No active budget found.</span>
        <Link href="/settings"><Button variant="outline" size="sm">Go to Settings</Button></Link>
      </div>
    );
  }

  const noIncome = !budget.incomeSources?.some((s: any) => s.includeInBudget);
  const noLines = !budget.budgetLines?.some((l: any) => l.plannedAmount > 0);
  const { summary, dangerZones } = forecast ?? { summary: null, dangerZones: [] };

  return (
    <div className="space-y-5">
      {/* ── Page Header ── */}
      <div>
        <h1 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>Cash Forecast</h1>
        <p className="text-sm mt-0.5" style={{ color: "var(--text-tertiary)" }}>
          Forward-looking projection of your cash position — will you have enough when your bills are due?
        </p>
      </div>

      {/* ── What-if banner ── */}
      {hasWhatIf && (
        <div className="flex items-center gap-3 rounded-lg px-4 py-2.5 border text-sm" style={{ backgroundColor: "rgba(59,130,246,0.08)", borderColor: "rgba(59,130,246,0.3)" }}>
          <Sliders size={14} style={{ color: "var(--accent-blue)" }} className="shrink-0" />
          <span style={{ color: "var(--text-secondary)" }}>
            Showing adjusted forecast
            {incomeMult !== 100 && <> · Income {incomeMult > 100 ? "+" : ""}{incomeMult - 100}%</>}
            {expenseMult !== 100 && <> · Expenses {expenseMult > 100 ? "+" : ""}{expenseMult - 100}%</>}
            {oneOffEvents.length > 0 && <> · {oneOffEvents.length} one-off event{oneOffEvents.length !== 1 ? "s" : ""}</>}
          </span>
          <button
            className="ml-auto flex items-center gap-1 text-xs hover:opacity-80 transition-opacity"
            style={{ color: "var(--accent-blue)" }}
            onClick={resetWhatIf}
          >
            <RotateCcw size={12} /> Reset
          </button>
        </div>
      )}

      {/* ── Controls ── */}
      <Card className="p-4">
        <div className="flex flex-wrap gap-6 items-end">
          {/* Opening Balance */}
          <div>
            <div className="text-[11px] font-medium mb-1.5 uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>Cash on hand</div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>$</span>
              <Input
                type="text"
                inputMode="decimal"
                className="h-9 w-36 tabular-nums text-base font-semibold"
                placeholder="0.00"
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                onBlur={handleOpeningBlur}
                style={{ color: "var(--text-primary)", backgroundColor: "var(--bg-input)", borderColor: "var(--border-default)" }}
              />
              {savingBalance && <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>Saving...</span>}
            </div>
            {openingBalance === 0 && (
              <p className="text-[11px] mt-1" style={{ color: "var(--status-amber)" }}>Set your cash on hand for an accurate forecast</p>
            )}
          </div>

          {/* View Period */}
          <div>
            <div className="text-[11px] font-medium mb-1.5 uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>View period</div>
            <div className="flex gap-1 flex-wrap">
              {VIEW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  className="px-3 py-1.5 rounded text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: viewPeriod === opt.value ? "var(--accent-blue)" : "var(--bg-hover)",
                    color: viewPeriod === opt.value ? "#fff" : "var(--text-secondary)",
                  }}
                  onClick={() => setViewPeriod(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Min Safe Balance */}
          <div>
            <div className="text-[11px] font-medium mb-1.5 uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>Min safe balance</div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>$</span>
              <Input
                type="text"
                inputMode="decimal"
                className="h-9 w-28 tabular-nums"
                placeholder="0"
                value={minSafeInput}
                onChange={(e) => setMinSafeInput(e.target.value)}
                onBlur={handleMinSafeBlur}
                style={{ color: "var(--text-primary)", backgroundColor: "var(--bg-input)", borderColor: "var(--border-default)" }}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* ── Empty states ── */}
      {noIncome && (
        <div className="rounded-lg border px-5 py-4 text-sm" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
          <span style={{ color: "var(--text-secondary)" }}>No income sources set up. </span>
          <Link href="/income"><span className="underline cursor-pointer" style={{ color: "var(--accent-blue)" }}>Add your income</span></Link>
          <span style={{ color: "var(--text-secondary)" }}> to generate a forecast.</span>
        </div>
      )}
      {noLines && (
        <div className="rounded-lg border px-5 py-4 text-sm" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
          <span style={{ color: "var(--text-secondary)" }}>No budget lines set up. </span>
          <Link href="/budget-lines"><span className="underline cursor-pointer" style={{ color: "var(--accent-blue)" }}>Add budget lines</span></Link>
          <span style={{ color: "var(--text-secondary)" }}> to project your expenses.</span>
        </div>
      )}

      {summary && (
        <>
          {/* ── Summary Cards ── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {/* Projected End Balance */}
            <Card className="p-4 col-span-2 sm:col-span-1 xl:col-span-2">
              <div className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Projected End Balance</div>
              <div className="text-2xl font-bold tabular-nums" style={{ color: summary.projectedEndBalance >= 0 ? "var(--status-green)" : "var(--status-red)" }}>
                {formatCurrency(summary.projectedEndBalance)}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>in {viewDays} days</div>
            </Card>

            {/* Lowest Point — most critical */}
            <Card className={cn("p-4", summary.lowestBalance < 0 && "border-red-500/30")} style={summary.lowestBalance < 0 ? { borderColor: "rgba(239,68,68,0.35)", backgroundColor: "rgba(239,68,68,0.04)" } : {}}>
              <div className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Lowest Point</div>
              <div className="text-lg font-bold tabular-nums" style={{ color: summary.lowestBalance < 0 ? "var(--status-red)" : summary.lowestBalance < minSafe ? "var(--status-amber)" : "var(--status-green)" }}>
                {formatCurrency(summary.lowestBalance)}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>{summary.lowestBalanceDate}</div>
            </Card>

            {/* Total Income */}
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Total Income</div>
              <div className="text-lg font-bold tabular-nums" style={{ color: "var(--status-green)" }}>+{formatCurrency(summary.totalIncome)}</div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>forecast</div>
            </Card>

            {/* Total Expenses */}
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Total Expenses</div>
              <div className="text-lg font-bold tabular-nums" style={{ color: "var(--text-primary)" }}>-{formatCurrency(summary.totalExpenses)}</div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>forecast</div>
            </Card>

            {/* Net Cash Flow */}
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Net Cash Flow</div>
              <div className="text-lg font-bold tabular-nums" style={{ color: summary.netCashFlow >= 0 ? "var(--status-green)" : "var(--status-red)" }}>
                {summary.netCashFlow >= 0 ? "+" : ""}{formatCurrency(summary.netCashFlow)}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>income − expenses</div>
            </Card>

            {/* Cash Negative Days */}
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Negative Days</div>
              <div className="text-lg font-bold tabular-nums" style={{ color: summary.negativeDays > 0 ? "var(--status-red)" : "var(--status-green)" }}>
                {summary.negativeDays}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>days below $0</div>
            </Card>
          </div>

          {/* ── Chart ── */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Cash Balance Over Time</h2>
              <div className="flex items-center gap-4 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 rounded" style={{ backgroundColor: "var(--accent-blue)" }} /> Balance</span>
                {hasNegative && <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 rounded" style={{ backgroundColor: "var(--status-red)" }} /> Below $0</span>}
                {minSafe > 0 && <span className="flex items-center gap-1"><span className="inline-block w-4" style={{ borderTop: "1.5px dashed var(--status-amber)" }} /> Min safe</span>}
              </div>
            </div>
            <div className="w-full overflow-x-auto">
              <div style={{ minWidth: viewDays <= 14 ? 300 : viewDays <= 31 ? 400 : 500, height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
                    <defs>
                      <linearGradient id="fcFill" x1="0" y1="0" x2="0" y2="1">
                        {hasNegative ? (
                          <>
                            <stop offset={`${Math.max(0, zeroPct - 1)}%`} stopColor="#3B82F6" stopOpacity={0.18} />
                            <stop offset={`${zeroPct}%`} stopColor="#EF4444" stopOpacity={0.18} />
                            <stop offset="100%" stopColor="#EF4444" stopOpacity={0.04} />
                          </>
                        ) : (
                          <>
                            <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.2} />
                            <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.02} />
                          </>
                        )}
                      </linearGradient>
                      <linearGradient id="fcStroke" x1="0" y1="0" x2="0" y2="1">
                        {hasNegative ? (
                          <>
                            <stop offset={`${Math.max(0, zeroPct - 0.5)}%`} stopColor="#3B82F6" />
                            <stop offset={`${zeroPct}%`} stopColor="#EF4444" />
                          </>
                        ) : (
                          <stop offset="0%" stopColor="#3B82F6" />
                        )}
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(42,42,42,0.6)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                      axisLine={false}
                      tickLine={false}
                      interval={Math.max(0, Math.floor(chartData.length / xTickCount) - 1)}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                      domain={chartDomain}
                      width={52}
                    />
                    <Tooltip content={<ForecastTooltip />} cursor={{ stroke: "var(--text-tertiary)", strokeWidth: 1, strokeDasharray: "4 4" }} />
                    <ReferenceLine y={0} stroke="rgba(245,245,245,0.15)" strokeDasharray="6 3" />
                    {minSafe > 0 && (
                      <ReferenceLine y={minSafe} stroke="#F59E0B" strokeDasharray="6 3" strokeWidth={1.5} />
                    )}
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="url(#fcStroke)"
                      strokeWidth={2}
                      fill="url(#fcFill)"
                      dot={false}
                      activeDot={{ r: 4, fill: hasNegative ? "var(--status-red)" : "var(--accent-blue)", stroke: "var(--bg-primary)", strokeWidth: 2 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Card>

          {/* ── Danger Zones ── */}
          <section>
            <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--text-primary)" }}>Danger Zones</h2>
            {dangerZones.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-lg border px-4 py-3" style={{ borderColor: "rgba(34,197,94,0.3)", backgroundColor: "rgba(34,197,94,0.06)" }}>
                <CheckCircle size={16} style={{ color: "var(--status-green)" }} className="shrink-0" />
                <span className="text-sm font-medium" style={{ color: "var(--status-green)" }}>No cash shortfalls projected in this period.</span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle size={15} style={{ color: "var(--status-red)" }} />
                  <span className="text-sm font-semibold" style={{ color: "var(--status-red)" }}>Cash shortfall projected</span>
                </div>
                {dangerZones.map((dz, i) => (
                  <div key={i} className="rounded-lg border px-4 py-3" style={{ borderColor: "rgba(239,68,68,0.3)", backgroundColor: "rgba(239,68,68,0.05)", borderLeftWidth: "3px", borderLeftColor: "var(--status-red)" }}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                          {dz.startDate} — {dz.endDate}
                          <span className="ml-2 text-xs font-normal" style={{ color: "var(--text-tertiary)" }}>({dz.days} day{dz.days !== 1 ? "s" : ""})</span>
                        </div>
                        <div className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                          Balance drops to <span style={{ color: "var(--status-red)" }}>{formatCurrency(dz.lowestBalance)}</span> on {dz.lowestDate}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── What-If Adjustments ── */}
          <section>
            <button
              className="flex items-center gap-2 w-full text-left mb-3"
              onClick={() => setShowWhatIf(!showWhatIf)}
            >
              <ChevronRight size={16} className={cn("transition-transform", showWhatIf && "rotate-90")} style={{ color: "var(--text-tertiary)" }} />
              <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>What-If Adjustments</h2>
              {hasWhatIf && (
                <span className="ml-2 text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: "rgba(59,130,246,0.15)", color: "var(--accent-blue)" }}>Active</span>
              )}
            </button>
            {showWhatIf && (
              <Card className="p-5 space-y-6">
                {/* Income slider */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Income adjustment</span>
                    <span className="text-sm tabular-nums font-semibold" style={{ color: incomeMult > 100 ? "var(--status-green)" : incomeMult < 100 ? "var(--status-red)" : "var(--text-secondary)" }}>
                      {incomeMult > 100 ? "+" : ""}{incomeMult - 100}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={incomeMult}
                    onChange={(e) => setIncomeMult(Number(e.target.value))}
                    className="w-full accent-blue-500"
                    style={{ accentColor: "var(--accent-blue)" }}
                  />
                  <div className="flex justify-between text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                    <span>−50%</span><span>No change</span><span>+50%</span>
                  </div>
                  <p className="text-xs mt-1.5" style={{ color: "var(--text-tertiary)" }}>
                    {incomeMult < 100 ? `What if I lose ${100 - incomeMult}% of my income?` : incomeMult > 100 ? `What if my income increases by ${incomeMult - 100}%?` : "Drag to simulate income changes"}
                  </p>
                </div>

                {/* Expense slider */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Expense adjustment</span>
                    <span className="text-sm tabular-nums font-semibold" style={{ color: expenseMult > 100 ? "var(--status-red)" : expenseMult < 100 ? "var(--status-green)" : "var(--text-secondary)" }}>
                      {expenseMult > 100 ? "+" : ""}{expenseMult - 100}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={130}
                    step={5}
                    value={expenseMult}
                    onChange={(e) => setExpenseMult(Number(e.target.value))}
                    className="w-full"
                    style={{ accentColor: "var(--accent-blue)" }}
                  />
                  <div className="flex justify-between text-[11px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                    <span>−30%</span><span>No change</span><span>+30%</span>
                  </div>
                  <p className="text-xs mt-1.5" style={{ color: "var(--text-tertiary)" }}>
                    {expenseMult < 100 ? `What if I cut expenses by ${100 - expenseMult}%?` : expenseMult > 100 ? `What if expenses increase by ${expenseMult - 100}%?` : "Drag to simulate expense changes"}
                  </p>
                </div>

                {/* One-off events */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>One-off events</span>
                    <button
                      className="flex items-center gap-1 text-xs"
                      style={{ color: "var(--accent-blue)" }}
                      onClick={() => setShowWhatIfForm(!showWhatIfForm)}
                    >
                      <Plus size={13} /> Add event
                    </button>
                  </div>

                  {showWhatIfForm && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 p-3 rounded-lg" style={{ backgroundColor: "var(--bg-hover)" }}>
                      <Input
                        type="date"
                        value={newDate}
                        onChange={(e) => setNewDate(e.target.value)}
                        className="h-8 text-xs col-span-1"
                        style={{ color: "var(--text-primary)", backgroundColor: "var(--bg-input)", borderColor: "var(--border-default)" }}
                      />
                      <Input
                        type="text"
                        placeholder="Description"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="h-8 text-xs col-span-1"
                        style={{ color: "var(--text-primary)", backgroundColor: "var(--bg-input)", borderColor: "var(--border-default)" }}
                      />
                      <div className="flex gap-1.5 items-center">
                        <Input
                          type="text"
                          inputMode="decimal"
                          placeholder="Amount"
                          value={newAmount}
                          onChange={(e) => setNewAmount(e.target.value)}
                          className="h-8 text-xs flex-1"
                          style={{ color: "var(--text-primary)", backgroundColor: "var(--bg-input)", borderColor: "var(--border-default)" }}
                        />
                        <button
                          className="h-8 px-2 rounded text-xs font-medium border flex-shrink-0"
                          style={{ backgroundColor: newType === "income" ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)", color: newType === "income" ? "var(--status-green)" : "var(--status-red)", borderColor: newType === "income" ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)" }}
                          onClick={() => setNewType(newType === "income" ? "expense" : "income")}
                        >
                          {newType === "income" ? "Inc" : "Exp"}
                        </button>
                      </div>
                      <Button size="sm" className="h-8 text-xs" onClick={addOneOff}>
                        <Plus size={13} className="mr-1" /> Add
                      </Button>
                    </div>
                  )}

                  {oneOffEvents.length === 0 ? (
                    <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>No one-off events added. Examples: tax refund, car repair, bonus.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {oneOffEvents.map((e) => (
                        <div key={e.id} className="flex items-center gap-3 px-3 py-2 rounded-md" style={{ backgroundColor: "var(--bg-hover)" }}>
                          <span className="text-xs w-20 shrink-0 tabular-nums" style={{ color: "var(--text-tertiary)" }}>{e.date}</span>
                          <span className="text-xs flex-1" style={{ color: "var(--text-primary)" }}>{e.name}</span>
                          <span className="text-xs tabular-nums font-medium" style={{ color: e.type === "income" ? "var(--status-green)" : "var(--status-red)" }}>
                            {e.type === "income" ? "+" : "-"}{formatCurrency(e.amount)}
                          </span>
                          <button onClick={() => setOneOffEvents((prev) => prev.filter((x) => x.id !== e.id))}>
                            <X size={13} style={{ color: "var(--text-tertiary)" }} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {hasWhatIf && (
                  <Button variant="outline" size="sm" onClick={resetWhatIf} className="flex items-center gap-1.5">
                    <RotateCcw size={13} /> Reset to actuals
                  </Button>
                )}
              </Card>
            )}
          </section>

          {/* ── Cash Flow Timeline ── */}
          <section>
            <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--text-primary)" }}>Cash Flow Timeline</h2>
            {groupedEvents.length === 0 ? (
              <div className="text-sm px-4 py-8 text-center" style={{ color: "var(--text-tertiary)" }}>No events in this period.</div>
            ) : (
              <div className="rounded-xl border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
                {/* Desktop header */}
                <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide border-b" style={{ color: "var(--text-tertiary)", borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
                  <div className="col-span-2">Date</div>
                  <div className="col-span-3">Event</div>
                  <div className="col-span-1">Type</div>
                  <div className="col-span-2">Account</div>
                  <div className="col-span-2 text-right">Amount</div>
                  <div className="col-span-2 text-right">Running Balance</div>
                </div>

                {groupedEvents.map((group) => {
                  const netFlow = group.totalIncome - group.totalExpenses;
                  return (
                    <div key={group.key}>
                      {/* Month header */}
                      <div className="px-4 py-2 border-b" style={{ backgroundColor: "var(--bg-active)", borderColor: "var(--border-default)" }}>
                        <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{group.label}</span>
                      </div>

                      {/* Events */}
                      {group.events.map((ev, evIdx) => {
                        const isIncome = ev.type.includes("income");
                        const isNegBal = ev.runningBalance < 0;
                        const isAmberBal = !isNegBal && minSafe > 0 && ev.runningBalance < minSafe;
                        const isOneOff = ev.type.startsWith("one-off");
                        return (
                          <div
                            key={evIdx}
                            className="grid grid-cols-12 gap-3 px-4 py-2.5 border-b items-center"
                            style={{
                              borderColor: "var(--border-default)",
                              backgroundColor: isNegBal ? "rgba(239,68,68,0.05)" : "transparent",
                            }}
                          >
                            {/* Date — editable for expense events */}
                            <div className="col-span-5 md:col-span-2 min-w-0">
                              {editingEventId === ev.eventId ? (
                                <input
                                  type="date"
                                  autoFocus
                                  defaultValue={ev.date}
                                  className="text-xs h-6 px-1.5 rounded border w-full max-w-[140px]"
                                  style={{ backgroundColor: "var(--bg-input)", borderColor: "var(--accent-blue)", color: "var(--text-primary)", outline: "none" }}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val && ev.eventId) {
                                      setDateOverrides((prev) => ({ ...prev, [ev.eventId!]: val }));
                                    }
                                  }}
                                  onBlur={() => setEditingEventId(null)}
                                  onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setEditingEventId(null); }}
                                />
                              ) : ev.eventId && !isIncome ? (
                                <button
                                  className="flex items-center gap-1 text-left"
                                  title="Click to edit date"
                                  onClick={() => setEditingEventId(ev.eventId!)}
                                >
                                  <span className="text-xs" style={{ color: dateOverrides[ev.eventId] ? "var(--accent-blue)" : "var(--text-tertiary)", textDecoration: "underline", textDecorationStyle: "dashed", textUnderlineOffset: "2px" }}>
                                    {ev.dateLabel}
                                  </span>
                                  <Pencil size={9} style={{ color: dateOverrides[ev.eventId] ? "var(--accent-blue)" : "var(--text-tertiary)", flexShrink: 0 }} />
                                </button>
                              ) : (
                                <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>{ev.dateLabel}</span>
                              )}
                            </div>

                            {/* Event name */}
                            <div className="col-span-7 md:col-span-3 flex items-center gap-1.5">
                              {isOneOff && <span className="text-[10px] px-1 rounded" style={{ backgroundColor: "rgba(59,130,246,0.15)", color: "var(--accent-blue)" }}>What-if</span>}
                              <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>{ev.name}</span>
                            </div>

                            {/* Type badge */}
                            <div className="hidden md:block col-span-1">
                              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium" style={{
                                backgroundColor: isIncome ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.06)",
                                color: isIncome ? "var(--status-green)" : "var(--text-tertiary)",
                              }}>
                                {isIncome ? "Income" : "Expense"}
                              </span>
                            </div>

                            {/* Account */}
                            <div className="hidden md:block col-span-2 text-xs truncate" style={{ color: "var(--text-tertiary)" }}>
                              {ev.bucketName || "—"}
                            </div>

                            {/* Amount */}
                            <div className="col-span-6 md:col-span-2 text-right text-xs font-semibold tabular-nums" style={{ color: isIncome ? "var(--status-green)" : "var(--text-primary)" }}>
                              {isIncome ? "+" : "-"}{formatCurrency(ev.amount)}
                            </div>

                            {/* Running balance */}
                            <div className="col-span-6 md:col-span-2 text-right text-xs font-semibold tabular-nums" style={{ color: isNegBal ? "var(--status-red)" : isAmberBal ? "var(--status-amber)" : "var(--status-green)" }}>
                              {formatCurrency(ev.runningBalance)}
                            </div>
                          </div>
                        );
                      })}

                      {/* Month summary */}
                      <div
                        className="px-4 py-2.5 border-b grid grid-cols-12 gap-3 items-center"
                        style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}
                      >
                        <div className="col-span-6 md:col-span-8 flex flex-wrap gap-3 text-[11px]">
                          <span style={{ color: "var(--status-green)" }}>Income +{formatCurrency(group.totalIncome)}</span>
                          <span style={{ color: "var(--text-secondary)" }}>Expenses −{formatCurrency(group.totalExpenses)}</span>
                          <span style={{ color: netFlow >= 0 ? "var(--status-green)" : "var(--status-red)" }}>Net {netFlow >= 0 ? "+" : ""}{formatCurrency(netFlow)}</span>
                        </div>
                        <div className="col-span-6 md:col-span-4 text-right text-[11px] font-semibold tabular-nums" style={{ color: group.endBalance < 0 ? "var(--status-red)" : "var(--text-secondary)" }}>
                          Closing {formatCurrency(group.endBalance)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
