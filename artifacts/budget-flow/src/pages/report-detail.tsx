import { useParams, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { formatCurrency } from "@/lib/utils";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line, Legend,
} from "recharts";
import {
  ArrowLeft, CheckCircle2, AlertTriangle, AlertCircle, TrendingUp, TrendingDown,
  Minus, ChevronUp, ChevronDown, ChevronsUpDown,
} from "lucide-react";

const CATEGORY_COLORS = [
  "#14b8a6", "#f59e0b", "#6366f1", "#3b82f6", "#10b981",
  "#ef4444", "#ec4899", "#8b5cf6", "#f97316", "#06b6d4", "#94a3b8",
];

const NAV_SECTIONS = [
  { id: "s-summary", label: "Summary" },
  { id: "s-health", label: "Health" },
  { id: "s-variance", label: "Variance" },
  { id: "s-chart", label: "Chart" },
  { id: "s-category", label: "By Category" },
  { id: "s-accounts", label: "By Account" },
  { id: "s-over", label: "Over" },
  { id: "s-under", label: "Under" },
  { id: "s-unspent", label: "Unspent" },
  { id: "s-income", label: "Income" },
  { id: "s-trends", label: "Trends" },
  { id: "s-insights", label: "Insights" },
];

const TOOLTIP_STYLE = {
  backgroundColor: "var(--bg-elevated)",
  border: "1px solid var(--border-strong)",
  borderRadius: "6px",
  fontSize: "12px",
  color: "var(--text-primary)",
};

function periodLabel(p: string) {
  const map: Record<string, string> = { fortnightly: "FORTNIGHTLY", weekly: "WEEKLY", monthly: "MONTHLY" };
  return map[p] ?? p.toUpperCase();
}

function formatDateRange(start: string, end: string) {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
  return `${new Date(start).toLocaleDateString("en-AU", opts)} — ${new Date(end).toLocaleDateString("en-AU", opts)}`;
}

function periodDays(start: string, end: string) {
  const diff = (new Date(end).getTime() - new Date(start).getTime()) / (1000 * 60 * 60 * 24);
  return Math.round(diff) + 1;
}

function HealthRing({ score }: { score: number }) {
  const r = 48;
  const circ = 2 * Math.PI * r;
  const color = score >= 80 ? "var(--status-green)" : score >= 60 ? "var(--status-amber)" : "var(--status-red)";
  const interpretation =
    score >= 80 ? "Your spending closely matched your plan this period." :
    score >= 60 ? "Some budget lines diverged significantly from the plan." :
    "Several budget lines were significantly over or under plan.";
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-36 h-36">
        <svg className="w-full h-full" viewBox="0 0 120 120" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" stroke="var(--progress-track)" />
          <circle
            cx="60" cy="60" r={r} fill="none" strokeWidth="10" stroke={color}
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - score / 100)}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 0.8s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>Budget Health</span>
          <span className="text-4xl font-semibold tabular-nums" style={{ color }}>{Math.round(score)}</span>
          <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>/ 100</span>
        </div>
      </div>
      <p className="text-sm text-center max-w-xs" style={{ color: "var(--text-secondary)" }}>{interpretation}</p>
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  const map: Record<string, string> = {
    over: "var(--status-red)",
    on_target: "var(--status-green)",
    under: "var(--status-amber)",
    unspent: "var(--text-tertiary)",
  };
  const labels: Record<string, string> = { over: "Over", on_target: "On target", under: "Under", unspent: "Unspent" };
  return (
    <div className="flex items-center justify-center gap-1.5">
      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: map[status] ?? "var(--text-tertiary)" }} />
      <span className="text-xs" style={{ color: map[status] ?? "var(--text-tertiary)" }}>{labels[status] ?? status}</span>
    </div>
  );
}

function varianceColor(status: string) {
  if (status === "over") return "var(--status-red)";
  if (status === "under") return "var(--status-amber)";
  if (status === "on_target") return "var(--status-green)";
  return "var(--text-tertiary)";
}

type SortCol = "name" | "planned" | "actual" | "variance" | "variancePct";

function SortIcon({ col, current, dir }: { col: SortCol; current: SortCol; dir: "asc" | "desc" }) {
  if (col !== current) return <ChevronsUpDown className="w-3 h-3 opacity-30" />;
  return dir === "asc" ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />;
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4" id={id}>
      <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>{children}</h2>
      <div className="flex-1 h-px" style={{ backgroundColor: "var(--border-default)" }} />
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-md border p-5 ${className}`}
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}
    >
      {children}
    </div>
  );
}

export default function ReportDetail() {
  const { budgetId } = useParams<{ budgetId: string }>();
  const [activeSection, setActiveSection] = useState("s-summary");
  const [sortCol, setSortCol] = useState<SortCol>("variancePct");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const navRef = useRef<HTMLDivElement>(null);

  const { data: report, isLoading, error } = useQuery({
    queryKey: ["period-report", budgetId],
    queryFn: async () => {
      const base = (import.meta.env.BASE_URL ?? "").replace(/\/$/, "");
      const r = await fetch(`${base}/api/reports/${budgetId}/period`, { credentials: "include" });
      if (!r.ok) throw new Error("Failed to load report");
      return r.json();
    },
    enabled: !!budgetId,
  });

  useEffect(() => {
    const handler = () => {
      for (const s of [...NAV_SECTIONS].reverse()) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= 120) {
          setActiveSection(s.id);
          return;
        }
      }
      setActiveSection("s-summary");
    };
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center animate-pulse text-sm" style={{ color: "var(--text-tertiary)" }}>
        Building your report…
      </div>
    );
  }
  if (error || !report) {
    return (
      <div className="p-8 text-center text-sm" style={{ color: "var(--status-red)" }}>
        Failed to load report. <Link href="/reports"><span className="underline cursor-pointer">Go back</span></Link>
      </div>
    );
  }

  const { budget, summary, healthScore, lines, linesForChart, categoryBreakdown, buckets,
    incomeSources, topOverspent, topUnderspent, zeroActivityLines, insights, history } = report;

  const sortedLines = [...lines].sort((a: any, b: any) => {
    const av = a[sortCol], bv = b[sortCol];
    if (typeof av === "string") return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
    const aAbs = sortCol === "variancePct" ? Math.abs(av) : av;
    const bAbs = sortCol === "variancePct" ? Math.abs(bv) : bv;
    return sortDir === "asc" ? aAbs - bAbs : bAbs - aAbs;
  });

  const handleSort = (col: SortCol) => {
    if (col === sortCol) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortCol(col); setSortDir("desc"); }
  };

  const utilisationColor =
    summary.utilisationRate >= 90 && summary.utilisationRate <= 100 ? "var(--status-green)" :
    summary.utilisationRate > 110 ? "var(--status-red)" : "var(--status-amber)";

  return (
    <div className="pb-16">
      {/* Section 0: Header */}
      <div className="mb-6">
        <Link href="/reports">
          <div className="inline-flex items-center gap-1.5 mb-4 cursor-pointer text-sm" style={{ color: "var(--text-tertiary)" }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"}
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Reports
          </div>
        </Link>
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>{budget.name}</h1>
              <span
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                style={{ color: "var(--text-tertiary)", borderColor: "var(--border-default)", backgroundColor: "var(--bg-base)" }}
              >
                {periodLabel(budget.periodType)}
              </span>
              <span
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                style={{ color: "var(--text-tertiary)", borderColor: "var(--border-default)", backgroundColor: "var(--bg-base)" }}
              >
                CLOSED
              </span>
            </div>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {formatDateRange(budget.startDate, budget.endDate)}
              <span className="ml-2" style={{ color: "var(--text-tertiary)" }}>
                · {periodDays(budget.startDate, budget.endDate)} days
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Sticky Section Nav */}
      <div
        ref={navRef}
        className="sticky top-0 z-20 mb-6 -mx-6 md:-mx-8 px-6 md:px-8 overflow-x-auto border-b"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-default)" }}
      >
        <div className="flex gap-0 min-w-max">
          {NAV_SECTIONS.map(s => {
            const isActive = activeSection === s.id;
            return (
              <button
                key={s.id}
                onClick={() => scrollTo(s.id)}
                className="px-3 py-3 text-[12px] font-medium whitespace-nowrap border-b-2 transition-colors"
                style={{
                  color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                  borderColor: isActive ? "var(--accent-blue)" : "transparent",
                }}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-10">
        {/* Section 1: Period Summary */}
        <section>
          <SectionTitle id="s-summary">Period Summary</SectionTitle>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Total Income", value: formatCurrency(summary.totalIncome), color: "var(--text-primary)" },
              { label: "Total Allocated", value: formatCurrency(summary.totalAllocated), color: "var(--text-primary)" },
              { label: "Total Spent", value: formatCurrency(summary.totalSpent), color: "var(--text-primary)" },
              { label: "Remaining", value: formatCurrency(summary.remaining), color: summary.remaining >= 0 ? "var(--status-green)" : "var(--status-red)" },
              { label: "Unallocated", value: formatCurrency(Math.max(0, summary.unallocated)), color: "var(--text-primary)" },
              { label: "Utilisation", value: `${summary.utilisationRate.toFixed(1)}%`, color: utilisationColor },
            ].map(item => (
              <Card key={item.label} className="text-center">
                <p className="text-[10px] uppercase tracking-wide mb-2" style={{ color: "var(--text-tertiary)" }}>{item.label}</p>
                <p className="text-[18px] font-semibold tabular-nums" style={{ color: item.color }}>{item.value}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Section 2: Budget Health Score */}
        <section>
          <SectionTitle id="s-health">Budget Health Score</SectionTitle>
          <Card className="flex justify-center py-6">
            <HealthRing score={healthScore} />
          </Card>
        </section>

        {/* Section 3: Variance Table */}
        <section>
          <SectionTitle id="s-variance">Planned vs Actual — Variance</SectionTitle>
          <Card className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr style={{ borderBottom: `1px solid var(--border-default)` }}>
                    {([
                      { col: "name" as SortCol, label: "Budget Line", align: "left" },
                      { col: null, label: "Account", align: "left" },
                      { col: "planned" as SortCol, label: "Planned", align: "right" },
                      { col: "actual" as SortCol, label: "Actual", align: "right" },
                      { col: "variance" as SortCol, label: "Variance $", align: "right" },
                      { col: "variancePct" as SortCol, label: "Variance %", align: "right" },
                      { col: null, label: "Status", align: "center" },
                    ] as const).map((h, i) => (
                      <th
                        key={i}
                        className={`px-4 py-3 font-medium ${h.align === "right" ? "text-right" : h.align === "center" ? "text-center" : "text-left"}`}
                        style={{ color: "var(--text-tertiary)", whiteSpace: "nowrap" }}
                      >
                        {h.col ? (
                          <button
                            className="inline-flex items-center gap-1"
                            onClick={() => h.col && handleSort(h.col)}
                          >
                            {h.label}
                            <SortIcon col={h.col} current={sortCol} dir={sortDir} />
                          </button>
                        ) : h.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedLines.map((line: any, i: number) => {
                    const isOver = line.status === "over";
                    const isUnspent = line.status === "unspent";
                    const vColor = varianceColor(line.status);
                    return (
                      <tr
                        key={line.id}
                        style={{
                          borderBottom: `1px solid var(--border-default)`,
                          borderLeft: isOver ? `2px solid var(--status-red)` : isUnspent ? `2px solid var(--text-tertiary)` : "2px solid transparent",
                        }}
                      >
                        <td className="px-4 py-3 font-medium" style={{ color: "var(--text-primary)", whiteSpace: "nowrap" }}>{line.name}</td>
                        <td className="px-4 py-3 whitespace-nowrap" style={{ color: "var(--text-tertiary)" }}>via {line.bucketName}</td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>{formatCurrency(line.planned)}</td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>{formatCurrency(line.actual)}</td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap font-medium" style={{ color: vColor }}>
                          {line.variance > 0 ? "+" : ""}{formatCurrency(line.variance)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap font-medium" style={{ color: vColor }}>
                          {line.variancePct > 0 ? "+" : ""}{line.variancePct.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <StatusDot status={line.status} />
                        </td>
                      </tr>
                    );
                  })}
                  {/* Totals row */}
                  <tr style={{ backgroundColor: "var(--bg-active)" }}>
                    <td className="px-4 py-3 font-semibold" style={{ color: "var(--text-primary)" }} colSpan={2}>Total</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold" style={{ color: "var(--text-primary)" }}>{formatCurrency(summary.totalAllocated)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold" style={{ color: "var(--text-primary)" }}>{formatCurrency(summary.totalSpent)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold" style={{ color: (summary.totalSpent - summary.totalAllocated) > 0 ? "var(--status-red)" : "var(--status-green)" }}>
                      {(summary.totalSpent - summary.totalAllocated) > 0 ? "+" : ""}{formatCurrency(summary.totalSpent - summary.totalAllocated)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold" style={{ color: (summary.utilisationRate - 100) > 0 ? "var(--status-red)" : "var(--status-green)" }}>
                      {(summary.utilisationRate - 100) > 0 ? "+" : ""}{(summary.utilisationRate - 100).toFixed(1)}%
                    </td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </section>

        {/* Section 4: Variance Bar Chart */}
        <section>
          <SectionTitle id="s-chart">Planned vs Actual — Chart</SectionTitle>
          <Card>
            <div style={{ height: Math.max(200, linesForChart.length * 44) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={linesForChart}
                  layout="vertical"
                  margin={{ top: 0, right: 80, bottom: 0, left: 0 }}
                  barCategoryGap="30%"
                  barGap={3}
                >
                  <XAxis
                    type="number"
                    tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                    tick={{ fill: "var(--text-tertiary)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border-default)" />
                  <RechartsTooltip
                    formatter={(val: number, name: string) => [formatCurrency(val), name]}
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={{ color: "var(--text-primary)", fontWeight: 600, marginBottom: 4 }}
                    itemStyle={{ color: "var(--text-secondary)" }}
                    cursor={{ fill: "var(--bg-hover)" }}
                  />
                  <Legend
                    verticalAlign="top"
                    height={32}
                    iconType="circle"
                    wrapperStyle={{ fontSize: "12px", color: "var(--text-secondary)" }}
                  />
                  <Bar dataKey="planned" name="Planned" fill="var(--bg-active)" radius={[0, 3, 3, 0]}>
                    {linesForChart.map((_: any, i: number) => (
                      <Cell key={i} fill="var(--bg-active)" strokeWidth={0} stroke="transparent" />
                    ))}
                  </Bar>
                  <Bar dataKey="actual" name="Actual" radius={[0, 3, 3, 0]}>
                    {linesForChart.map((l: any, i: number) => {
                      const color = l.status === "over" ? "var(--status-red)" : l.status === "under" ? "var(--status-amber)" : "var(--status-green)";
                      return <Cell key={i} fill={color} strokeWidth={0} stroke="transparent" />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </section>

        {/* Section 5: Spending by Category */}
        <section>
          <SectionTitle id="s-category">Spending by Category</SectionTitle>
          <Card>
            <div className="flex flex-col lg:flex-row gap-6">
              <div className="w-full lg:w-52 shrink-0 h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      cx="50%" cy="50%"
                      innerRadius={55} outerRadius={80}
                      paddingAngle={2}
                      dataKey="actual"
                      nameKey="category"
                    >
                      {categoryBreakdown.map((_: any, i: number) => (
                        <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} strokeWidth={0} stroke="transparent" />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      formatter={(val: number) => formatCurrency(val)}
                      contentStyle={TOOLTIP_STYLE}
                      labelStyle={{ color: "var(--text-primary)", fontWeight: 600 }}
                      itemStyle={{ color: "var(--text-secondary)" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 min-w-[240px]">
                {categoryBreakdown.map((cat: any, i: number) => {
                  const isOver = cat.actual > cat.planned;
                  const isZero = cat.actual === 0;
                  return (
                    <div
                      key={cat.category}
                      className="py-3 border-b"
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} />
                        <span
                          className="capitalize font-medium flex-1"
                          style={{ fontSize: "13px", color: isZero ? "var(--text-tertiary)" : isOver ? "var(--status-red)" : "var(--text-primary)" }}
                        >
                          {cat.category}
                        </span>
                        <span
                          className="font-medium tabular-nums shrink-0 text-right"
                          style={{ fontSize: "13px", color: "var(--text-secondary)", minWidth: "44px" }}
                        >
                          {cat.percentage.toFixed(1)}%
                        </span>
                      </div>
                      <div className="text-xs pl-4" style={{ color: "var(--text-tertiary)" }}>
                        {formatCurrency(cat.actual)} spent of {formatCurrency(cat.planned)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>
        </section>

        {/* Section 6: Spending by Account */}
        <section>
          <SectionTitle id="s-accounts">Spending by Account</SectionTitle>
          <Card className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr style={{ borderBottom: `1px solid var(--border-default)` }}>
                    {["Account", "Type", "# Lines", "Allocated", "Spent", "Remaining", "Utilisation"].map((h, i) => (
                      <th
                        key={i}
                        className={`px-4 py-3 font-medium ${i === 0 || i === 1 ? "text-left" : i === 2 ? "text-center" : "text-right"}`}
                        style={{ color: "var(--text-tertiary)", whiteSpace: "nowrap" }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {buckets.map((bkt: any, i: number) => {
                    const pct = Math.min(100, bkt.utilisationPct);
                    const barColor = bkt.utilisationPct > 100 ? "var(--status-red)" : "var(--status-green)";
                    return (
                      <tr key={bkt.id} style={{ borderBottom: `1px solid var(--border-default)` }}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {bkt.colour && (
                              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: bkt.colour }} />
                            )}
                            <span className="font-medium whitespace-nowrap" style={{ color: "var(--text-primary)" }}>{bkt.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 capitalize whitespace-nowrap" style={{ color: "var(--text-tertiary)" }}>
                          {bkt.accountType?.replace("_", " ")}
                        </td>
                        <td className="px-4 py-3 text-center" style={{ color: "var(--text-secondary)" }}>{bkt.lineCount}</td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>{formatCurrency(bkt.totalAllocated)}</td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap" style={{ color: "var(--text-primary)" }}>{formatCurrency(bkt.totalSpent)}</td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap" style={{ color: bkt.remaining >= 0 ? "var(--status-green)" : "var(--status-red)" }}>
                          {formatCurrency(bkt.remaining)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 justify-end">
                            <div className="w-16 h-1 rounded-full overflow-hidden" style={{ backgroundColor: "var(--progress-track)" }}>
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: barColor }} />
                            </div>
                            <span className="tabular-nums w-9 text-right text-[11px]" style={{ color: bkt.utilisationPct > 100 ? "var(--status-red)" : "var(--text-secondary)" }}>
                              {bkt.utilisationPct.toFixed(0)}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {buckets.length === 0 && (
                <p className="p-6 text-center text-sm" style={{ color: "var(--text-tertiary)" }}>No accounts recorded.</p>
              )}
            </div>
          </Card>
        </section>

        {/* Sections 7 & 8: Over / Under in two columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Section 7: Top Overspent */}
          <section>
            <SectionTitle id="s-over">Top Overspent Lines</SectionTitle>
            <Card>
              {topOverspent.length === 0 ? (
                <div className="flex items-center gap-3 py-2">
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: "var(--status-green)" }} />
                  <p className="text-sm" style={{ color: "var(--status-green)" }}>No budget lines were overspent this period.</p>
                </div>
              ) : (
                <ol className="space-y-4">
                  {topOverspent.map((l: any, i: number) => (
                    <li key={l.id} className="flex gap-3">
                      <span className="text-xs font-semibold mt-0.5 w-4 shrink-0" style={{ color: "var(--text-tertiary)" }}>{i + 1}.</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{l.name}</span>
                          <span className="text-sm font-medium" style={{ color: "var(--status-red)" }}>
                            Over by {formatCurrency(l.variance)} ({l.variancePct.toFixed(1)}%)
                          </span>
                        </div>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                          Planned {formatCurrency(l.planned)} → Actual {formatCurrency(l.actual)}
                          <span className="ml-1" style={{ color: "var(--text-tertiary)" }}>· via {l.bucketName}</span>
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </section>

          {/* Section 8: Top Underspent */}
          <section>
            <SectionTitle id="s-under">Top Underspent Lines</SectionTitle>
            <Card>
              {topUnderspent.length === 0 ? (
                <div className="flex items-center gap-3 py-2">
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: "var(--status-green)" }} />
                  <p className="text-sm" style={{ color: "var(--status-green)" }}>All budget lines were well-utilised this period.</p>
                </div>
              ) : (
                <ol className="space-y-4">
                  {topUnderspent.map((l: any, i: number) => (
                    <li key={l.id} className="flex gap-3">
                      <span className="text-xs font-semibold mt-0.5 w-4 shrink-0" style={{ color: "var(--text-tertiary)" }}>{i + 1}.</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{l.name}</span>
                          <span className="text-sm font-medium" style={{ color: "var(--status-amber)" }}>
                            Under by {formatCurrency(Math.abs(l.variance))} ({Math.abs(l.variancePct).toFixed(1)}%)
                          </span>
                        </div>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                          Planned {formatCurrency(l.planned)} → Actual {formatCurrency(l.actual)}
                          <span className="ml-1" style={{ color: "var(--text-tertiary)" }}>· via {l.bucketName}</span>
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </section>
        </div>

        {/* Section 9: Zero Activity */}
        <section>
          <SectionTitle id="s-unspent">Unspent / Zero-Activity Lines</SectionTitle>
          <Card>
            {zeroActivityLines.length === 0 ? (
              <div className="flex items-center gap-3 py-2">
                <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: "var(--status-green)" }} />
                <p className="text-sm" style={{ color: "var(--status-green)" }}>All budget lines had at least one transaction recorded.</p>
              </div>
            ) : (
              <>
                <ul className="space-y-2 mb-4">
                  {zeroActivityLines.map((l: any) => (
                    <li key={l.id} className="flex items-center gap-2.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--status-amber)" }} />
                      <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{l.name}</span>
                      <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                        — {formatCurrency(l.planned)} planned, $0.00 spent
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs p-3 rounded-md" style={{ backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}>
                  These lines had no transactions recorded. If spending occurred, consider logging it for a more accurate picture.
                </p>
              </>
            )}
          </Card>
        </section>

        {/* Section 10: Income vs Outflow */}
        <section>
          <SectionTitle id="s-income">Income vs Outflow</SectionTitle>
          <Card>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-6">
              {[
                { label: "Total Income", value: summary.totalIncome, color: "var(--status-green)" },
                { label: "Total Outflow", value: summary.totalSpent, color: "var(--text-primary)" },
                {
                  label: "Net Position",
                  value: summary.totalIncome - summary.totalSpent,
                  color: (summary.totalIncome - summary.totalSpent) >= 0 ? "var(--status-green)" : "var(--status-red)",
                  suffix: summary.totalIncome > 0 ? ` (${(((summary.totalIncome - summary.totalSpent) / summary.totalIncome) * 100).toFixed(1)}% of income)` : "",
                },
              ].map(item => (
                <div key={item.label} className="text-center">
                  <p className="text-[10px] uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>{item.label}</p>
                  <p className="text-2xl font-semibold tabular-nums" style={{ color: item.color }}>
                    {formatCurrency(item.value)}
                  </p>
                  {"suffix" in item && item.suffix && (
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>{item.suffix}</p>
                  )}
                </div>
              ))}
            </div>
            {/* Visual bar */}
            {summary.totalIncome > 0 && (
              <div>
                <div className="flex gap-1 h-5 rounded-full overflow-hidden mb-2">
                  <div
                    className="rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, (summary.totalSpent / summary.totalIncome) * 100).toFixed(1)}%`,
                      backgroundColor: summary.totalSpent > summary.totalIncome ? "var(--status-red)" : "var(--accent-blue)",
                    }}
                  />
                  {summary.totalSpent < summary.totalIncome && (
                    <div className="flex-1 rounded-full" style={{ backgroundColor: "var(--progress-track)" }} />
                  )}
                </div>
                <div className="flex justify-between text-xs" style={{ color: "var(--text-tertiary)" }}>
                  <span>Spent: {summary.totalIncome > 0 ? ((summary.totalSpent / summary.totalIncome) * 100).toFixed(1) : 0}% of income</span>
                  <span>Remaining: {formatCurrency(Math.max(0, summary.totalIncome - summary.totalSpent))}</span>
                </div>
              </div>
            )}
            {/* Income sources breakdown */}
            {incomeSources.filter((s: any) => s.includeInBudget).length > 0 && (
              <div className="mt-5 pt-4" style={{ borderTop: `1px solid var(--border-default)` }}>
                <p className="text-xs font-medium mb-3" style={{ color: "var(--text-tertiary)" }}>Income Sources</p>
                <div className="space-y-2">
                  {incomeSources.filter((s: any) => s.includeInBudget).map((src: any) => (
                    <div key={src.id} className="flex justify-between items-center">
                      <span className="text-sm" style={{ color: "var(--text-secondary)" }}>{src.name}</span>
                      <span className="text-sm font-medium tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(src.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </section>

        {/* Section 11: Period Trends */}
        <section>
          <SectionTitle id="s-trends">Period-over-Period Trends</SectionTitle>
          {history.length < 1 ? (
            <Card>
              <p className="text-sm text-center py-4" style={{ color: "var(--text-tertiary)" }}>
                Complete another budget period to see trends.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <p className="text-xs font-medium mb-4" style={{ color: "var(--text-secondary)" }}>Spent vs Allocated over time</p>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={[...history].reverse().concat([{
                        budgetId: budget.id,
                        name: budget.name,
                        startDate: budget.startDate,
                        endDate: budget.endDate,
                        totalAllocated: summary.totalAllocated,
                        totalSpent: summary.totalSpent,
                        healthScore,
                      }])}
                      margin={{ top: 5, right: 10, bottom: 5, left: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10, fill: "var(--text-tertiary)" }}
                        tickFormatter={(v: string) => v.length > 10 ? v.slice(0, 10) + "…" : v}
                      />
                      <YAxis
                        tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                        tick={{ fontSize: 10, fill: "var(--text-tertiary)" }}
                        width={48}
                      />
                      <RechartsTooltip
                        formatter={(val: number, name: string) => [formatCurrency(val), name]}
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "var(--text-primary)", fontWeight: 600 }}
                        itemStyle={{ color: "var(--text-secondary)" }}
                      />
                      <Legend verticalAlign="top" height={28} iconType="circle" wrapperStyle={{ fontSize: "11px", color: "var(--text-secondary)" }} />
                      <Line type="monotone" dataKey="totalAllocated" name="Planned" stroke="var(--text-tertiary)" strokeDasharray="4 2" strokeWidth={1.5} dot={false} />
                      <Line type="monotone" dataKey="totalSpent" name="Actual" stroke="var(--accent-blue)" strokeWidth={2} dot={{ r: 3, fill: "var(--accent-blue)" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card>
                <p className="text-xs font-medium mb-4" style={{ color: "var(--text-secondary)" }}>Budget Health Score over time</p>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[...history].reverse().concat([{ budgetId: budget.id, name: budget.name, healthScore }])}
                      margin={{ top: 5, right: 10, bottom: 5, left: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-default)" />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10, fill: "var(--text-tertiary)" }}
                        tickFormatter={(v: string) => v.length > 10 ? v.slice(0, 10) + "…" : v}
                      />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} width={32} />
                      <RechartsTooltip
                        formatter={(val: number) => [`${Math.round(val)} / 100`, "Health Score"]}
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "var(--text-primary)", fontWeight: 600 }}
                        itemStyle={{ color: "var(--text-secondary)" }}
                        cursor={{ fill: "var(--bg-hover)" }}
                      />
                      <Bar dataKey="healthScore" name="Health Score" radius={[3, 3, 0, 0]}>
                        {[...history, { healthScore }].map((h: any, i: number) => {
                          const c = h.healthScore >= 80 ? "var(--status-green)" : h.healthScore >= 60 ? "var(--status-amber)" : "var(--status-red)";
                          return <Cell key={i} fill={c} strokeWidth={0} stroke="transparent" />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          )}
        </section>

        {/* Section 12: Insights */}
        <section>
          <SectionTitle id="s-insights">Insights & Suggestions</SectionTitle>
          {insights.length === 0 ? (
            <Card>
              <p className="text-sm text-center py-2" style={{ color: "var(--text-tertiary)" }}>No insights generated for this period.</p>
            </Card>
          ) : (
            <div className="space-y-2">
              {insights.map((insight: any, i: number) => {
                const borderColor = insight.type === "alert" ? "var(--status-red)" : insight.type === "warning" ? "var(--status-amber)" : "var(--status-green)";
                const Icon = insight.type === "alert" ? AlertCircle : insight.type === "warning" ? AlertTriangle : CheckCircle2;
                return (
                  <div
                    key={i}
                    className="flex items-start gap-3 p-4 rounded-md border-l-[3px]"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor, borderLeftColor: borderColor, borderTopColor: "var(--border-default)", borderRightColor: "var(--border-default)", borderBottomColor: "var(--border-default)" }}
                  >
                    <Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: borderColor }} />
                    <p className="text-sm" style={{ color: "var(--text-primary)" }}>{insight.text}</p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
