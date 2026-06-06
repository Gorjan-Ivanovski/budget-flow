import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useGetMe } from "@workspace/api-client-react";
import { ReactNode, useEffect } from "react";

// Layout & Pages
import { AppLayout } from "@/components/layout";
import Login from "@/pages/login";
import Register from "@/pages/register";
import ForgotPassword from "@/pages/forgot-password";
import ResetPassword from "@/pages/reset-password";
import Onboarding from "@/pages/onboarding";
import Dashboard from "@/pages/dashboard";
import Budgets from "@/pages/budgets";
import AccountsManagement from "@/pages/accounts";
import AccountDetail from "@/pages/account-detail";
import BudgetLines from "@/pages/budget-lines";
import BudgetLineDetail from "@/pages/budget-line-detail";
import Income from "@/pages/income";
import Reports from "@/pages/reports";
import ReportDetail from "@/pages/report-detail";
import Forecast from "@/pages/forecast";
import InboxPage from "@/pages/inbox";
import Settings from "@/pages/settings";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    }
  }
});

function AuthWrapper({ children }: { children: ReactNode }) {
  const { data: user, isLoading, error } = useGetMe();
  const [location] = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-12 h-12 rounded-2xl bg-primary animate-pulse flex items-center justify-center text-white font-display font-bold text-2xl shadow-lg">
          B
        </div>
      </div>
    );
  }

  const isAuthRoute = location === "/login" || location === "/register" || location === "/forgot-password" || location.startsWith("/reset-password");

  if (error || !user) {
    if (!isAuthRoute) {
      return <RedirectTo path="/login" />;
    }
  } else {
    if (!user.onboardingCompleted && location !== "/onboarding") {
      return <RedirectTo path="/onboarding" />;
    }
    if (user.onboardingCompleted && (isAuthRoute || location === "/onboarding")) {
      return <RedirectTo path="/" />;
    }
  }

  // Wrap authenticated non-onboarding routes in the AppLayout
  if (user && user.onboardingCompleted && !isAuthRoute) {
    return <AppLayout>{children}</AppLayout>;
  }

  return <>{children}</>;
}

function RedirectTo({ path }: { path: string }) {
  const [, navigate] = useLocation();
  useEffect(() => {
    navigate(path);
  }, [path, navigate]);
  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/onboarding" component={Onboarding} />
      
      <Route path="/" component={Dashboard} />
      <Route path="/budgets" component={Budgets} />
      <Route path="/accounts" component={AccountsManagement} />
      <Route path="/accounts/:bucketId" component={AccountDetail} />
      <Route path="/lines" component={BudgetLines} />
      <Route path="/lines/:lineId" component={BudgetLineDetail} />
      <Route path="/income" component={Income} />
      <Route path="/reports" component={Reports} />
      <Route path="/reports/:budgetId" component={ReportDetail} />
      <Route path="/forecast" component={Forecast} />
      <Route path="/inbox" component={InboxPage} />
      <Route path="/settings" component={Settings} />
      
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthWrapper>
            <Router />
          </AuthWrapper>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
