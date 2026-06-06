import { useState } from "react";
import { useLocation } from "wouter";
import { useGetMe, useCompleteOnboarding, useSeedDemoData } from "@workspace/api-client-react";
import { Check, ChevronRight, Plus, Trash2, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn, formatCurrency } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const STARTER_LINES = [
  { name: "Rent/Mortgage", category: "housing", amount: 1200 },
  { name: "Groceries", category: "groceries", amount: 400 },
  { name: "Utilities", category: "bills", amount: 200 },
  { name: "Transport", category: "transport", amount: 150 },
  { name: "Savings", category: "savings", amount: 500 },
  { name: "Fun Money", category: "discretionary", amount: 200 },
];

const inputSt: React.CSSProperties = {
  backgroundColor: "var(--bg-input)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
};

export default function Onboarding() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: user } = useGetMe();
  const { mutate: completeOnboarding, isPending } = useCompleteOnboarding();
  const { mutate: seedDemo, isPending: isSeeding } = useSeedDemoData();

  const [step, setStep] = useState(1);
  const [paycycle, setPaycycle] = useState<"weekly" | "fortnightly" | "monthly">(user?.defaultPayCycle || "fortnightly");
  const [incomeSources, setIncomeSources] = useState([{ id: 1, name: "Salary", amount: 3000 }]);
  const [accounts, setAccounts] = useState([
    { id: 1, name: "Everyday Account", type: "bank_account", last4: "" },
    { id: 2, name: "Credit Card", type: "credit_card", last4: "" }
  ]);
  const [budgetLines, setBudgetLines] = useState(
    STARTER_LINES.map((l, i) => ({ ...l, id: i + 1, bucketId: 1 }))
  );

  const nextStep = () => setStep(s => Math.min(s + 1, 6));
  const prevStep = () => setStep(s => Math.max(s - 1, 1));
  const totalIncome = incomeSources.reduce((sum, src) => sum + (Number(src.amount) || 0), 0);
  const totalAllocated = budgetLines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);

  const handleComplete = () => {
    completeOnboarding({
      data: {
        paycycle,
        budgetName: `My First Budget`,
        incomeSources: incomeSources.map(s => ({ name: s.name, amount: s.amount, includeInBudget: true })),
        buckets: accounts.map((a, i) => ({ name: a.name, accountType: a.type as any, lastFourDigits: a.last4, sortOrder: i })),
        budgetLines: budgetLines.map((l) => {
          const accIndex = accounts.findIndex(a => a.id === l.bucketId);
          return { name: l.name, category: l.category as any, plannedAmount: l.amount, bucketIndex: accIndex >= 0 ? accIndex : 0 };
        })
      }
    }, {
      onSuccess: () => { queryClient.invalidateQueries(); setLocation("/"); }
    });
  };

  const handleSeedDemo = () => {
    seedDemo(undefined, { onSuccess: () => { queryClient.invalidateQueries(); setLocation("/"); } });
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--bg-base)" }}>
      {/* Progress bar */}
      <div className="h-[3px] w-full fixed top-0 left-0 z-50" style={{ backgroundColor: "var(--progress-track)" }}>
        <div className="h-full transition-all duration-500" style={{ width: `${(step / 6) * 100}%`, backgroundColor: "var(--accent-blue)" }} />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-4 py-12">
        <div className="w-full max-w-2xl rounded-md border p-6 md:p-10" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-default)" }}>

          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div key="s1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <h2 className="text-2xl font-semibold mb-2" style={{ color: "var(--text-primary)" }}>Let's set up your first budget</h2>
                <p className="mb-8 text-sm" style={{ color: "var(--text-secondary)" }}>It only takes a few minutes. First, how often do you get paid?</p>
                <div className="grid gap-3">
                  {["weekly", "fortnightly", "monthly"].map((cycle) => (
                    <button key={cycle} onClick={() => setPaycycle(cycle as any)}
                      className="flex items-center justify-between p-5 rounded-md border-2 text-left transition-all"
                      style={{
                        borderColor: paycycle === cycle ? "var(--accent-blue)" : "var(--border-strong)",
                        backgroundColor: paycycle === cycle ? "var(--bg-active)" : "transparent",
                      }}
                    >
                      <span className="font-semibold capitalize text-base" style={{ color: "var(--text-primary)" }}>{cycle}</span>
                      <div className="w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors" style={{ borderColor: paycycle === cycle ? "var(--accent-blue)" : "var(--border-strong)", backgroundColor: paycycle === cycle ? "var(--accent-blue)" : "transparent" }}>
                        {paycycle === cycle && <Check className="w-4 h-4 text-white" />}
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <h2 className="text-2xl font-semibold mb-2" style={{ color: "var(--text-primary)" }}>Add your income sources</h2>
                <p className="mb-8 text-sm" style={{ color: "var(--text-secondary)" }}>What money is coming in this {paycycle}?</p>
                <div className="space-y-4">
                  {incomeSources.map((src, idx) => (
                    <div key={src.id} className="flex gap-3 items-center">
                      <div className="flex-1">
                        <label className="text-xs font-semibold block mb-1" style={{ color: "var(--text-secondary)" }}>Source Name</label>
                        <input type="text" value={src.name} onChange={(e) => setIncomeSources(prev => prev.map((p, i) => i === idx ? { ...p, name: e.target.value } : p))}
                          className="w-full px-4 py-3 rounded-md text-sm focus:outline-none" style={inputSt}
                        />
                      </div>
                      <div className="w-1/3">
                        <label className="text-xs font-semibold block mb-1" style={{ color: "var(--text-secondary)" }}>Amount</label>
                        <div className="relative">
                          <span className="absolute left-3 top-3.5 text-sm" style={{ color: "var(--text-tertiary)" }}>$</span>
                          <input type="number" value={src.amount} onChange={(e) => setIncomeSources(prev => prev.map((p, i) => i === idx ? { ...p, amount: Number(e.target.value) } : p))}
                            className="w-full pl-8 pr-4 py-3 rounded-md text-sm focus:outline-none" style={inputSt}
                          />
                        </div>
                      </div>
                      {incomeSources.length > 1 && (
                        <button onClick={() => setIncomeSources(prev => prev.filter(p => p.id !== src.id))} className="mt-5 p-2 rounded-md transition-colors" style={{ color: "var(--text-tertiary)" }}
                          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--status-red)"; (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button onClick={() => setIncomeSources([...incomeSources, { id: Date.now(), name: "Side Hustle", amount: 500 }])}
                    className="flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-md transition-colors"
                    style={{ color: "var(--accent-blue)" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                  >
                    <Plus className="w-4 h-4" /> Add another source
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div key="s3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <h2 className="text-2xl font-semibold mb-2" style={{ color: "var(--text-primary)" }}>Add your payment accounts</h2>
                <p className="mb-8 text-sm" style={{ color: "var(--text-secondary)" }}>What physical accounts or cards do you pay from? These are your "Buckets".</p>
                <div className="space-y-3">
                  {accounts.map((acc, idx) => (
                    <div key={acc.id} className="p-4 rounded-md border flex gap-4 items-start" style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-default)" }}>
                      <div className="flex-1 space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-semibold block mb-1" style={{ color: "var(--text-secondary)" }}>Account Name</label>
                            <input type="text" value={acc.name} onChange={(e) => setAccounts(prev => prev.map((p, i) => i === idx ? { ...p, name: e.target.value } : p))}
                              className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt} placeholder="e.g. AMEX Platinum"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-semibold block mb-1" style={{ color: "var(--text-secondary)" }}>Type</label>
                            <select value={acc.type} onChange={(e) => setAccounts(prev => prev.map((p, i) => i === idx ? { ...p, type: e.target.value } : p))}
                              className="w-full px-3 py-2 rounded-md text-sm focus:outline-none" style={inputSt}
                            >
                              <option value="bank_account">Bank Account</option>
                              <option value="credit_card">Credit Card</option>
                              <option value="debit_card">Debit Card</option>
                              <option value="cash">Cash</option>
                            </select>
                          </div>
                        </div>
                      </div>
                      {accounts.length > 1 && (
                        <button onClick={() => setAccounts(prev => prev.filter(p => p.id !== acc.id))} className="mt-6 p-2 rounded-md transition-colors" style={{ color: "var(--text-tertiary)" }}
                          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--status-red)"; }}
                          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button onClick={() => setAccounts([...accounts, { id: Date.now(), name: "New Account", type: "bank_account", last4: "" }])}
                    className="flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-md transition-colors"
                    style={{ color: "var(--accent-blue)" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; }}
                  >
                    <Plus className="w-4 h-4" /> Add another account
                  </button>
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div key="s4" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <h2 className="text-2xl font-semibold mb-2" style={{ color: "var(--text-primary)" }}>Create budget lines</h2>
                <p className="mb-6 text-sm" style={{ color: "var(--text-secondary)" }}>These are your expense categories. Assign each to the account that pays for it.</p>
                <div className="max-h-[50vh] overflow-y-auto pr-2 space-y-2">
                  {budgetLines.map((line, idx) => (
                    <div key={line.id} className="p-3 rounded-md border flex gap-3 items-center" style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-default)" }}>
                      <div className="flex-1 grid grid-cols-[1fr_1fr] gap-3">
                        <input type="text" value={line.name} onChange={(e) => setBudgetLines(prev => prev.map((p, i) => i === idx ? { ...p, name: e.target.value } : p))}
                          className="px-3 py-2 rounded-md text-sm font-medium focus:outline-none" style={inputSt}
                        />
                        <select value={line.bucketId} onChange={(e) => setBudgetLines(prev => prev.map((p, i) => i === idx ? { ...p, bucketId: Number(e.target.value) } : p))}
                          className="px-3 py-2 rounded-md text-sm font-medium focus:outline-none" style={inputSt}
                        >
                          {accounts.map(acc => <option key={acc.id} value={acc.id}>via {acc.name}</option>)}
                        </select>
                      </div>
                      <button onClick={() => setBudgetLines(prev => prev.filter(p => p.id !== line.id))} className="p-2 rounded-md transition-colors shrink-0" style={{ color: "var(--text-tertiary)" }}
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--status-red)"; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-tertiary)"; }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => setBudgetLines([...budgetLines, { id: Date.now(), name: "Custom Line", category: "other", amount: 0, bucketId: accounts[0]?.id }])}
                    className="w-full flex items-center justify-center gap-2 font-semibold text-sm border-2 border-dashed py-4 rounded-md transition-colors"
                    style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--accent-blue)"; (e.currentTarget as HTMLElement).style.color = "var(--accent-blue)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-strong)"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; }}
                  >
                    <Plus className="w-5 h-5" /> Add custom budget line
                  </button>
                </div>
              </motion.div>
            )}

            {step === 5 && (
              <motion.div key="s5" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <h2 className="text-2xl font-semibold mb-2" style={{ color: "var(--text-primary)" }}>Allocate your income</h2>
                <div className="rounded-md p-5 mb-6 flex items-center justify-between border" style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-strong)" }}>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Total to allocate</p>
                    <p className="text-2xl font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>{formatCurrency(totalIncome)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: "var(--text-tertiary)" }}>Unallocated</p>
                    <p className="text-2xl font-semibold tabular-nums" style={{ color: (totalIncome - totalAllocated) < 0 ? "var(--status-red)" : "var(--status-green)" }}>
                      {formatCurrency(totalIncome - totalAllocated)}
                    </p>
                  </div>
                </div>
                <div className="max-h-[40vh] overflow-y-auto pr-2 space-y-2">
                  {budgetLines.map((line, idx) => (
                    <div key={line.id} className="flex items-center justify-between p-3.5 rounded-md border transition-colors" style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-default)" }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-strong)"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-default)"; }}
                    >
                      <div>
                        <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{line.name}</p>
                        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>via {accounts.find(a => a.id === line.bucketId)?.name}</p>
                      </div>
                      <div className="relative w-28">
                        <span className="absolute left-3 top-2.5 text-sm font-medium" style={{ color: "var(--text-tertiary)" }}>$</span>
                        <input type="number" value={line.amount || ""} onChange={(e) => setBudgetLines(prev => prev.map((p, i) => i === idx ? { ...p, amount: Number(e.target.value) } : p))}
                          className="w-full pl-7 pr-3 py-2 rounded-md text-right font-semibold text-sm focus:outline-none" style={inputSt} placeholder="0"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 6 && (
              <motion.div key="s6" className="text-center py-8" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
                <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6" style={{ backgroundColor: "var(--bg-active)" }}>
                  <Check className="w-10 h-10" style={{ color: "var(--status-green)" }} />
                </div>
                <h2 className="text-3xl font-semibold mb-4" style={{ color: "var(--text-primary)" }}>Your first budget is ready!</h2>
                <p className="text-base mb-8 max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>
                  You've successfully set up your accounts and allocated your income. Now you're ready to start tracking your actual spending against your plan.
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer controls */}
          <div className="mt-10 flex items-center justify-between border-t pt-6" style={{ borderColor: "var(--border-default)" }}>
            {step > 1 ? (
              <button onClick={prevStep} className="px-5 py-2.5 rounded-md font-medium text-sm border transition-colors" style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; }}
              >
                Back
              </button>
            ) : (
              <button onClick={handleSeedDemo} disabled={isSeeding} className="px-5 py-2.5 rounded-md font-medium text-sm border transition-colors disabled:opacity-50" style={{ borderColor: "var(--border-strong)", color: "var(--text-secondary)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--bg-hover)"; (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)"; }}
              >
                {isSeeding ? "Creating demo…" : "Try with sample data"}
              </button>
            )}

            {step < 6 ? (
              <button onClick={nextStep} className="flex items-center gap-2 px-6 py-2.5 rounded-md font-semibold text-sm transition-colors" style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "#ffffff"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--text-primary)"; }}
              >
                Continue <ChevronRight className="w-5 h-5" />
              </button>
            ) : (
              <button onClick={handleComplete} disabled={isPending} className="flex items-center gap-2 px-6 py-2.5 rounded-md font-semibold text-sm transition-colors disabled:opacity-50" style={{ backgroundColor: "var(--status-green)", color: "#fff" }}
                onMouseEnter={(e) => { if (!(e.currentTarget as HTMLButtonElement).disabled) (e.currentTarget as HTMLElement).style.backgroundColor = "#16a34a"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = "var(--status-green)"; }}
              >
                {isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Go to Dashboard"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
