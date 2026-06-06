import { useState, useEffect, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Link2, RefreshCw, Unlink, ExternalLink, CheckCircle, Building2, AlertCircle } from "lucide-react";

interface Connection {
  id: string;
  institutionName: string;
  status: string;
  lastUsed: string | null;
}

interface StatusData {
  connected: boolean;
  basiqUserId: string | null;
  connections: Connection[];
}

export function BasiqConnect() {
  const { toast } = useToast();
  const [status, setStatus] = useState<StatusData | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/basiq/status", { credentials: "include" });
      if (res.ok) setStatus(await res.json());
    } catch {
      // silent
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => { fetchStatus(); }, [fetchStatus]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await fetch("/api/basiq/connect", { method: "POST", credentials: "include" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      // Open Basiq consent UI in a new window
      const win = window.open(data.url, "_blank", "width=500,height=700,noopener");
      if (!win) {
        toast({
          title: "Pop-up blocked",
          description: "Please allow pop-ups for this site, then try again.",
          variant: "destructive",
        });
        return;
      }
      // Poll for window close, then re-check status
      const poll = setInterval(() => {
        if (win.closed) {
          clearInterval(poll);
          setTimeout(fetchStatus, 1500);
        }
      }, 800);
    } catch (err: any) {
      toast({ title: "Connection failed", description: err.message, variant: "destructive" });
    } finally {
      setConnecting(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/basiq/sync", { method: "POST", credentials: "include" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast({
        title: `Sync complete`,
        description: data.imported > 0
          ? `${data.imported} new transaction${data.imported !== 1 ? "s" : ""} added to your Inbox`
          : "No new transactions found",
        duration: 5000,
      });
    } catch (err: any) {
      toast({ title: "Sync failed", description: err.message, variant: "destructive" });
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm("Disconnect your bank? Existing imported transactions won't be deleted.")) return;
    setDisconnecting(true);
    try {
      await fetch("/api/basiq/disconnect", { method: "DELETE", credentials: "include" });
      setStatus({ connected: false, basiqUserId: null, connections: [] });
      toast({ title: "Bank disconnected" });
    } catch {
      toast({ title: "Failed to disconnect", variant: "destructive" });
    } finally {
      setDisconnecting(false);
    }
  };

  if (loadingStatus) {
    return (
      <div className="rounded-xl border p-6 flex items-center gap-3" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
        <Loader2 className="w-5 h-5 animate-spin" style={{ color: "var(--text-tertiary)" }} />
        <span className="text-sm" style={{ color: "var(--text-secondary)" }}>Checking bank connection…</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border overflow-hidden" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>
      {/* Header */}
      <div className="px-5 py-4 flex items-center justify-between border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ backgroundColor: "var(--bg-hover)" }}>
            <Building2 className="w-5 h-5" style={{ color: "var(--accent-blue)" }} />
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Open Banking</p>
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>Powered by Basiq — securely connect your Australian bank accounts</p>
          </div>
        </div>
        {status?.connected && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold" style={{ backgroundColor: "rgba(34,197,94,0.12)", color: "var(--status-green)" }}>
            <CheckCircle className="w-3.5 h-3.5" />
            Connected
          </div>
        )}
      </div>

      {/* Body */}
      <div className="px-5 py-4 space-y-4">
        {!status?.connected ? (
          <>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              Connect your bank accounts to automatically import transactions into your Inbox. Budget Flow uses Basiq's secure open banking platform — your credentials are never shared with us.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {["ANZ", "Commonwealth Bank", "NAB", "Westpac", "Macquarie", "ING"].map((bank) => (
                <div key={bank} className="flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium" style={{ backgroundColor: "var(--bg-hover)", color: "var(--text-secondary)" }}>
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  {bank}
                </div>
              ))}
            </div>
            <button
              onClick={handleConnect}
              disabled={connecting}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
              style={{ backgroundColor: "var(--accent-blue)", color: "#ffffff" }}
            >
              {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              Connect my bank
            </button>
          </>
        ) : (
          <>
            {/* Connected banks list */}
            {status.connections.length > 0 ? (
              <div className="space-y-2">
                {status.connections.map((conn) => (
                  <div key={conn.id} className="flex items-center justify-between px-4 py-3 rounded-lg" style={{ backgroundColor: "var(--bg-hover)" }}>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ backgroundColor: "var(--bg-input)" }}>
                        <Building2 className="w-4 h-4" style={{ color: "var(--accent-blue)" }} />
                      </div>
                      <div>
                        <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{conn.institutionName || "Bank"}</p>
                        <p className="text-xs capitalize" style={{ color: conn.status === "active" ? "var(--status-green)" : "var(--text-tertiary)" }}>
                          {conn.status}
                          {conn.lastUsed && ` · last synced ${new Date(conn.lastUsed).toLocaleDateString("en-AU")}`}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-3 px-4 py-3 rounded-lg" style={{ backgroundColor: "var(--bg-hover)" }}>
                <AlertCircle className="w-4 h-4 shrink-0" style={{ color: "var(--status-amber)" }} />
                <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                  Basiq account linked but no bank connections found yet. Click "Connect bank" to add one.
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={handleSync}
                disabled={syncing}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
                style={{ backgroundColor: "var(--accent-blue)", color: "#ffffff" }}
              >
                {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                {syncing ? "Syncing…" : "Sync transactions"}
              </button>
              <button
                onClick={handleConnect}
                disabled={connecting}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                style={{ backgroundColor: "var(--bg-hover)", color: "var(--text-primary)", border: "1px solid var(--border-strong)" }}
              >
                {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                Connect bank
              </button>
              <button
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 ml-auto"
                style={{ color: "var(--status-red)", border: "1px solid var(--border-strong)", backgroundColor: "transparent" }}
              >
                {disconnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlink className="w-4 h-4" />}
                Disconnect
              </button>
            </div>
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
              Synced transactions land in your <strong>Inbox</strong> where you can assign them to budget lines.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
