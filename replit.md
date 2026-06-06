# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Contains Budget Flow — a personal finance / budgeting SaaS for Australian households.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui + Recharts + Framer Motion

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server (port 8080, path /api)
│   └── budget-flow/        # React + Vite frontend (port 19731, path /)
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Budget Flow App

### Theme — Full Dark Mode
All pages use a CSS variable–based dark palette defined in `src/index.css`:
- `--bg-base:#0A0A0A` · `--bg-sidebar:#111111` · `--bg-primary:#161616` · `--bg-elevated:#1C1C1C` · `--bg-hover:#222222` · `--bg-active:#2A2A2A` · `--bg-input:#1A1A1A`
- Text: `--text-primary:#F5F5F5` · `--text-secondary:#A0A0A0` · `--text-tertiary:#666666` · `--text-inverse:#0A0A0A`
- Borders: `--border-default:#2A2A2A` · `--border-strong:#3A3A3A` · `--border-focus:#F5F5F5`
- Status: `--status-green:#22C55E` · `--status-amber:#F59E0B` · `--status-red:#EF4444`
- `--accent-blue:#3B82F6` · `--progress-track:#2A2A2A`
- All components use `style={{ color: "var(--text-*)", backgroundColor: "var(--bg-*)" }}` inline + Tailwind arbitrary values
- Recharts tooltips use dark `contentStyle`; progress bars use `var(--progress-track)` for the track
- Alert banners use left-border accent style with `var(--bg-elevated)` background

### Features
- Session-based authentication (register/login/logout)
- 5-step onboarding wizard for first-time users
- Dashboard with summary row (Income/Allocated/Spent/Remaining/Unallocated as horizontal figures), budget lock/close controls
- Budget lines page with inline add/edit/delete, filter chips, sort dropdown, inline "+" quick-add per row
- Accounts (buckets) page with allocated/spent/remaining stats, inline add/edit
- Income sources with per-source include-in-budget toggle, period-aware total, edit inline
- Budget management (create, roll-forward, lock, close)
- **Persistent Quick-Add Bar**: fixed bar at bottom of all screens — amount + recency-sorted line picker + Add button; optional description/date expand; undo toast with "Add another" shortcut
- **Period Reports**: Full per-period report for closed budgets (`/reports` list → `/reports/:id` detail). Includes 12 sections: Period Summary (6 metrics), Budget Health Score (SVG ring, 0–100), Variance Table (sortable, colour-coded), Planned vs Actual bar chart, Category donut, Account summary table, Top Overspent/Underspent lists, Zero-Activity lines, Income vs Outflow bar, Period-over-period trend charts (spend + health score), and Insights. Sticky section navigation at top of report page.
- **Cash Forecast** (`/forecast`): Forward-looking cash position forecast. Controls bar (cash on hand + view period 7–365 days + min safe balance), Recharts AreaChart with dynamic linearGradient fill (blue→red at $0), 7 summary metric cards (projected end balance, lowest point, total income/expenses, net cash flow, negative days), Danger Zones alert list, collapsible What-If Adjustments (income/expense multiplier sliders + one-off event add/remove), and chronological Cash Flow Timeline grouped by month. Opening balance persisted to `users.opening_balance` column (added via direct SQL migration). All calculation is client-side from `useGetActiveBudget` data.
- Settings (profile, pay cycle, currency)
- Subscription tier UI (Free vs Premium)
- Sample/demo data seeding

### Database Schema (lib/db/src/schema/)
- `users` — auth, profile, preferences (includes `opening_balance` numeric field for forecast)
- `budgets` — budget periods with status/lock
- `income_sources` — income with include_in_budget toggle
- `buckets` — budget allocation targets by category
- `transactions` — expense/transfer/refund entries

### API Routes (artifacts/api-server/src/routes/)
- `/api/auth/*` — register, login, logout, me, profile
- `/api/budgets/*` — CRUD + rollforward + close
- `/api/budgets/:id/income/*` — income sources CRUD
- `/api/budgets/:id/buckets/*` — buckets CRUD
- `/api/budgets/:id/buckets/:id/transactions/*` — transactions CRUD
- `/api/transactions/quick` — quick-add transaction
- `/api/reports/*` — budget overview + history
- `/api/onboarding/complete` — complete onboarding wizard
- `/api/seed/demo` — seed demo data

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

- **Always typecheck from the root** — run `pnpm run typecheck`
- **`emitDeclarationOnly`** — we only emit `.d.ts` files during typecheck
- **Project references** — when package A depends on package B, A's `tsconfig.json` must list B in its `references` array

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client + Zod schemas
- `pnpm --filter @workspace/db run push` — push schema changes to database
