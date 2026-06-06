import { Link, useLocation } from "wouter";
import { useGetMe, useLogout } from "@workspace/api-client-react";
import {
  LayoutDashboard,
  ListFilter,
  WalletCards,
  PieChart,
  Settings,
  LogOut,
  Loader2,
  DollarSign,
  TrendingUp,
  Inbox,
} from "lucide-react";
import { QuickAddBar } from "@/components/quick-add";
import { cn } from "@/lib/utils";
import { useQueryClient, useQuery } from "@tanstack/react-query";

const navItems = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Budget Lines", href: "/lines", icon: ListFilter },
  { name: "Accounts", href: "/accounts", icon: WalletCards },
  { name: "Inbox", href: "/inbox", icon: Inbox, badge: true },
  { name: "Income", href: "/income", icon: DollarSign },
  { name: "Reports", href: "/reports", icon: PieChart },
  { name: "Forecast", href: "/forecast", icon: TrendingUp },
  { name: "Settings", href: "/settings", icon: Settings },
];

const mobileNavItems = navItems.slice(0, 5);

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: user } = useGetMe();
  const { mutate: logout, isPending: isLoggingOut } = useLogout();
  const queryClient = useQueryClient();

  const { data: inboxCountData } = useQuery<{ count: number }>({
    queryKey: ["inbox-count"],
    queryFn: () => fetch("/api/inbox/count", { credentials: "include" }).then((r) => r.json()),
    refetchInterval: 60000,
  });
  const inboxCount = inboxCountData?.count ?? 0;

  const handleLogout = () => {
    logout(undefined, {
      onSuccess: () => {
        queryClient.clear();
        window.location.href = "/login";
      },
    });
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row" style={{ backgroundColor: "var(--bg-base)" }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex flex-col w-60 fixed inset-y-0 z-10 border-r"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-default)",
        }}
      >
        {/* Logo */}
        <div
          className="px-5 py-4 flex items-center gap-2.5 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="w-6 h-6 rounded flex items-center justify-center shrink-0 bg-[var(--text-primary)]">
            <span className="text-[10px] font-semibold" style={{ color: "var(--text-inverse)" }}>BF</span>
          </div>
          <span className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
            Budget Flow
          </span>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const isActive =
              location === item.href ||
              (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-3 px-3 py-2 rounded-md text-[13px] font-medium transition-colors duration-150"
                )}
                style={{
                  backgroundColor: isActive ? "var(--bg-active)" : "transparent",
                  color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)";
                }}
                onMouseLeave={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.backgroundColor = "transparent";
                }}
              >
                {isActive && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-full"
                    style={{ backgroundColor: "var(--accent-blue)" }}
                  />
                )}
                <item.icon
                  className="w-[18px] h-[18px] shrink-0"
                  style={{ color: isActive ? "var(--text-primary)" : "var(--text-tertiary)" }}
                />
                {item.name}
                {(item as any).badge && inboxCount > 0 && (
                  <span
                    className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                    style={{ backgroundColor: "var(--accent-blue)", color: "#fff" }}
                  >
                    {inboxCount > 99 ? "99+" : inboxCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="px-3 py-3 border-t" style={{ borderColor: "var(--border-default)" }}>
          <div className="flex items-center gap-2.5 px-3 py-2.5 mb-0.5">
            <div
              className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0"
              style={{ backgroundColor: "var(--bg-active)", color: "var(--text-secondary)" }}
            >
              {user?.name?.charAt(0).toUpperCase() || "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-medium truncate" style={{ color: "var(--text-secondary)" }}>
                {user?.name}
              </p>
              <p className="text-[11px] truncate" style={{ color: "var(--text-tertiary)" }}>
                {user?.email}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="flex items-center w-full gap-3 px-3 py-2 rounded-md text-[12px] font-medium transition-colors disabled:opacity-50"
            style={{ color: "var(--text-tertiary)" }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)";
              (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = "transparent";
              (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)";
            }}
          >
            {isLoggingOut ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin" />
            ) : (
              <LogOut className="w-[18px] h-[18px]" />
            )}
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main
        className="flex-1 md:pl-60 pb-[8.5rem] md:pb-16"
        style={{ backgroundColor: "var(--bg-primary)" }}
      >
        <div className="max-w-5xl mx-auto p-6 md:p-8">{children}</div>
      </main>

      {/* Persistent Quick-Add Bar */}
      <div className="fixed bottom-[3.75rem] md:bottom-0 md:left-60 left-0 right-0 z-[150]">
        <QuickAddBar />
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 flex items-center justify-around px-1 pb-safe z-50 border-t"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-default)",
        }}
      >
        {mobileNavItems.map((item) => {
          const isActive =
            location === item.href ||
            (item.href !== "/" && location.startsWith(item.href));
          return (
            <Link
              key={item.name}
              href={item.href}
              className="flex-1 flex flex-col items-center py-3 gap-0.5 relative"
            >
              <item.icon
                className="w-5 h-5"
                style={{ color: isActive ? "var(--accent-blue)" : "var(--text-tertiary)" }}
              />
              <span
                className="text-[10px] font-medium"
                style={{ color: isActive ? "var(--accent-blue)" : "var(--text-tertiary)" }}
              >
                {item.name}
              </span>
              {isActive && (
                <div
                  className="absolute top-0 inset-x-4 h-0.5 rounded-b-full"
                  style={{ backgroundColor: "var(--accent-blue)" }}
                />
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
