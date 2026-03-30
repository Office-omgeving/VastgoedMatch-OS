import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { useAuth } from "@/hooks/useAuth";
import { usePartnerRole } from "@/hooks/usePartnerRole";
import { AppLayout } from "@/components/AppLayout";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { AppErrorMonitor } from "@/components/AppErrorMonitor";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Partners from "./pages/Partners";
import PartnerDetail from "./pages/PartnerDetail";
import Leads from "./pages/Leads";
import LeadDetail from "./pages/LeadDetail";
import Distributions from "./pages/Distributions";
import Coverage from "./pages/Coverage";
import Invoices from "./pages/Invoices";
import Screening from "./pages/Screening";
import SettingsPage from "./pages/SettingsPage";
import ActivityLog from "./pages/ActivityLog";
import CreditRequests from "./pages/CreditRequests";
import PartnerPortal from "./pages/PartnerPortal";
import PartnerOnboarding from "./pages/PartnerOnboarding";
import PrivacyPage from "./pages/PrivacyPage";
import SupportPage from "./pages/SupportPage";
import TermsOfServicePage from "./pages/TermsOfServicePage";
import KnowledgePage from "./pages/KnowledgePage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  const { partnerId, isAdmin, loading: roleLoading } = usePartnerRole();

  if (loading || roleLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (partnerId && !isAdmin) {
    return <Navigate to="/partner-portal" replace />;
  }

  return <AppLayout />;
}

function AuthRoute() {
  const { user, loading } = useAuth();
  const { partnerId, isAdmin, loading: roleLoading } = usePartnerRole();

  if (loading || roleLoading) return null;
  if (user) {
    return <Navigate to={partnerId && !isAdmin ? "/partner-portal" : "/"} replace />;
  }

  return <Auth />;
}

function PartnerPortalRoute() {
  const { user, loading } = useAuth();
  const { partnerId, isAdmin, loading: roleLoading } = usePartnerRole();

  if (loading || roleLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (isAdmin) {
    return <Navigate to="/" replace />;
  }

  if (!partnerId) {
    return <Navigate to="/auth" replace />;
  }

  return <PartnerPortal />;
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppErrorBoundary>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AppErrorMonitor />
            <Routes>
              <Route path="/auth" element={<AuthRoute />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/Privacy" element={<PrivacyPage />} />
              <Route path="/support" element={<SupportPage />} />
              <Route path="/Support" element={<SupportPage />} />
              <Route path="/knowledge" element={<KnowledgePage />} />
              <Route path="/Knowledge" element={<KnowledgePage />} />
              <Route path="/terms-of-service" element={<TermsOfServicePage />} />
              <Route path="/Terms-of-Service" element={<TermsOfServicePage />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/Terms" element={<TermsOfServicePage />} />
              <Route path="/voorwaarden" element={<TermsOfServicePage />} />
              <Route path="/partner-onboarding/:token" element={<PartnerOnboarding />} />
              <Route path="/partner-portal" element={<PartnerPortalRoute />} />
              <Route element={<ProtectedRoutes />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/partners" element={<Partners />} />
                <Route path="/partners/:id" element={<PartnerDetail />} />
                <Route path="/leads" element={<Leads />} />
                <Route path="/leads/:id" element={<LeadDetail />} />
                <Route path="/distributions" element={<Distributions />} />
                <Route path="/coverage" element={<Coverage />} />
                <Route path="/screening" element={<Screening />} />
                <Route path="/invoices" element={<Invoices />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/credits" element={<CreditRequests />} />
                <Route path="/activity" element={<ActivityLog />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </AppErrorBoundary>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
