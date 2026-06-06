import { useGetMe } from "@workspace/api-client-react";
import { Download, Shield } from "lucide-react";

function CheckIcon(props: any) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" {...props}><polyline points="20 6 9 17 4 12" /></svg>;
}

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};

export default function Settings() {
  const { data: user } = useGetMe();

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="text-[22px] font-semibold" style={{ color: "var(--text-primary)" }}>Settings</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>Manage your account preferences and subscription.</p>
      </div>

      {/* Profile */}
      <div className="rounded-md border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
        <div className="p-5 border-b flex items-center gap-4" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-elevated)" }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center font-bold text-xl" style={{ backgroundColor: "var(--bg-active)", color: "var(--text-secondary)" }}>
            {user?.name?.charAt(0).toUpperCase() || "U"}
          </div>
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>{user?.name}</h2>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{user?.email}</p>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>Display Currency</label>
              <select className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt}>
                <option value="AUD">AUD ($)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>Default Pay Cycle</label>
              <select className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} defaultValue={user?.defaultPayCycle}>
                <option value="weekly">Weekly</option>
                <option value="fortnightly">Fortnightly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>
          <button className="px-4 py-2 rounded-md text-sm font-medium transition-colors border" style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
          >
            Save Preferences
          </button>
        </div>
      </div>

      {/* Plan */}
      <div className="rounded-md p-6 border relative overflow-hidden" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-strong)" }}>
        <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-5">
          <Shield className="w-40 h-40" style={{ color: "var(--text-primary)" }} />
        </div>
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider mb-4 border" style={{ borderColor: "var(--border-strong)", color: "var(--text-tertiary)" }}>
            Current Plan
          </div>
          <h2 className="text-2xl font-semibold mb-2" style={{ color: "var(--text-primary)" }}>Free Tier</h2>
          <p className="mb-6 text-sm max-w-md" style={{ color: "var(--text-secondary)" }}>
            You are currently using the free version of Budget Flow. Upgrade to unlock the full potential of your financial data.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mb-6">
            {["1 Active Budget", "6 Budget Lines", "2 Payment Accounts"].map((item) => (
              <div key={item} className="flex items-center gap-3 text-sm" style={{ color: "var(--text-secondary)" }}>
                <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-active)" }}>
                  <CheckIcon className="w-3.5 h-3.5" style={{ color: "var(--status-green)" }} />
                </div>
                <span>{item}</span>
              </div>
            ))}
          </div>
          <button className="px-5 py-2.5 rounded-md font-semibold text-sm transition-colors" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "#ffffff"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--text-primary)"; }}
          >
            Upgrade to Premium
          </button>
        </div>
      </div>

      {/* Data export */}
      <div className="rounded-md border p-5" style={{ borderColor: "var(--border-default)" }}>
        <h3 className="font-semibold text-base mb-3 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <Download className="w-4 h-4" style={{ color: "var(--text-tertiary)" }} /> Data Export
        </h3>
        <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
          Export all your budget data and transactions as a CSV file for your own records or analysis in Excel.
        </p>
        <button disabled className="px-4 py-2 rounded-md text-sm font-medium border disabled:opacity-40 cursor-not-allowed" style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}>
          Export Data (Premium)
        </button>
      </div>
    </div>
  );
}
