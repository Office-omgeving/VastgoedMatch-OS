import { Outlet } from "react-router-dom";
import { useTheme } from "next-themes";
import { AlertTriangle, Loader2, Moon, Sun } from "lucide-react";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/NotificationBell";
import { usePortalTestMode } from "@/hooks/usePortalTestMode";

export function AppLayout() {
  const { theme, setTheme } = useTheme();
  const { isAdmin, isLoading, isToggling, testModeEnabled, testModeEnabledAt, testModeUnavailable, toggleTestMode } = usePortalTestMode();
  const enabledSince = testModeEnabledAt
    ? new Intl.DateTimeFormat("nl-BE", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(testModeEnabledAt))
    : null;

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className={`flex h-14 items-center gap-2 border-b px-4 ${testModeEnabled ? "border-amber-300 bg-amber-50/80 dark:border-amber-700 dark:bg-amber-950/30" : ""}`}>
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-6" />
          {testModeEnabled && (
            <div className="hidden items-center gap-2 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-amber-900 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-100 md:flex">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              Testmodus actief
            </div>
          )}
          <div className="ml-auto flex items-center gap-1">
            {isAdmin && (
              <Button
                variant={testModeEnabled ? "destructive" : "outline"}
                size="sm"
                className={`h-8 rounded-full px-3 text-xs font-semibold ${testModeEnabled ? "shadow-sm shadow-amber-500/30" : ""}`}
                disabled={isLoading || isToggling || testModeUnavailable}
                onClick={() => toggleTestMode(!testModeEnabled)}
                title={testModeUnavailable ? "Voer eerst de Supabase migratie voor testmodus uit." : undefined}
              >
                {isToggling ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <AlertTriangle className="mr-2 h-3.5 w-3.5" />}
                {testModeEnabled ? "Testmodus AAN" : "Testmodus UIT"}
              </Button>
            )}
            <NotificationBell />
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>
        {testModeEnabled && (
          <div className="border-b border-amber-300 bg-gradient-to-r from-amber-100 via-orange-100 to-rose-100 px-4 py-3 text-sm text-amber-950 dark:border-amber-700 dark:from-amber-950/70 dark:via-orange-950/60 dark:to-rose-950/60 dark:text-amber-50">
            <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold uppercase tracking-[0.18em]">Testmodus actief</p>
                  <p className="text-xs md:text-sm">
                    Nieuwe leads komen wel binnen, maar worden niet doorgestuurd naar klanten, webhooks, e-mail of Teamleader.
                  </p>
                </div>
              </div>
              {enabledSince && (
                <p className="pl-7 text-xs font-medium md:pl-0">Actief sinds {enabledSince}</p>
              )}
            </div>
          </div>
        )}
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
