import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { BarChart3, TrendingUp, AlertTriangle, CheckCircle, XCircle } from "lucide-react";

interface PartnerPerformanceProps {
  partnerId: string;
}

export function PartnerPerformance({ partnerId }: PartnerPerformanceProps) {
  const { data: metrics, isLoading } = useQuery({
    queryKey: ["partner-performance", partnerId],
    queryFn: async () => {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

      // Get all distributions for this partner (last 30 days)
      const { data: distributions, error: distError } = await supabase
        .from("distributions")
        .select("id, delivery_status, created_at, lead_id")
        .eq("partner_id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .gte("created_at", thirtyDaysAgo);

      if (distError) throw distError;

      // Get all credit requests for this partner (last 30 days)
      const { data: credits, error: creditError } = await supabase
        .from("credit_requests")
        .select("id, status, created_at")
        .eq("partner_id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .gte("created_at", thirtyDaysAgo);

      if (creditError) throw creditError;

      // Get all-time distributions for monthly trend
      const { data: allDistributions, error: allError } = await supabase
        .from("distributions")
        .select("created_at")
        .eq("partner_id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false })
        .limit(1000);

      if (allError) throw allError;

      // Calculate metrics
      const totalLeads30d = distributions?.length ?? 0;
      const deliveredLeads = distributions?.filter(d => d.delivery_status === "delivered").length ?? 0;
      const failedLeads = distributions?.filter(d => d.delivery_status === "failed").length ?? 0;

      const totalCredits = credits?.length ?? 0;
      const approvedCredits = credits?.filter(c => c.status === "approved").length ?? 0;
      const pendingCredits = credits?.filter(c => c.status === "pending").length ?? 0;

      const conversionRate = totalLeads30d > 0
        ? ((totalLeads30d - approvedCredits) / totalLeads30d) * 100
        : 0;

      const creditPercentage = totalLeads30d > 0
        ? (approvedCredits / totalLeads30d) * 100
        : 0;

      // Monthly lead counts (last 6 months)
      const monthlyLeads: { month: string; count: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
        const count = (allDistributions ?? []).filter(d => {
          const date = new Date(d.created_at);
          return date >= monthStart && date <= monthEnd;
        }).length;
        monthlyLeads.push({
          month: monthStart.toLocaleString("nl-NL", { month: "short", year: "2-digit" }),
          count,
        });
      }

      return {
        totalLeads30d,
        deliveredLeads,
        failedLeads,
        totalCredits,
        approvedCredits,
        pendingCredits,
        conversionRate,
        creditPercentage,
        monthlyLeads,
      };
    },
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </CardContent>
      </Card>
    );
  }

  if (!metrics) return null;

  const highCreditWarning = metrics.creditPercentage > 15;

  return (
    <div className="space-y-4">
      {highCreditWarning && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Hoge credit-ratio</AlertTitle>
          <AlertDescription>
            Deze partner heeft een credit-percentage van{" "}
            <strong>{metrics.creditPercentage.toFixed(1)}%</strong> over de
            afgelopen 30 dagen. Dit ligt boven de drempel van 15%.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total leads 30d */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <BarChart3 className="h-4 w-4" /> Leads (30d)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalLeads30d}</div>
            <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                <CheckCircle className="h-3 w-3 text-primary" /> {metrics.deliveredLeads} geleverd
              </span>
              {metrics.failedLeads > 0 && (
                <span className="flex items-center gap-1">
                  <XCircle className="h-3 w-3 text-destructive" /> {metrics.failedLeads} mislukt
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Conversion rate */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <TrendingUp className="h-4 w-4" /> Conversie-ratio
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.conversionRate.toFixed(1)}%</div>
            <Progress value={metrics.conversionRate} className="mt-2 h-2" />
            <p className="mt-1 text-xs text-muted-foreground">
              Leads zonder goedgekeurde credit
            </p>
          </CardContent>
        </Card>

        {/* Credit percentage */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              {highCreditWarning ? (
                <AlertTriangle className="h-4 w-4 text-destructive" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              Credit-percentage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${highCreditWarning ? "text-destructive" : ""}`}>
              {metrics.creditPercentage.toFixed(1)}%
            </div>
            <Progress
              value={metrics.creditPercentage}
              className={`mt-2 h-2 ${highCreditWarning ? "[&>div]:bg-destructive" : ""}`}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {metrics.approvedCredits} goedgekeurd van {metrics.totalLeads30d} leads
              {metrics.pendingCredits > 0 && ` · ${metrics.pendingCredits} in behandeling`}
            </p>
          </CardContent>
        </Card>

        {/* Monthly trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <BarChart3 className="h-4 w-4" /> Leads per maand
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end gap-1 h-12">
              {metrics.monthlyLeads.map((m, i) => {
                const max = Math.max(...metrics.monthlyLeads.map(ml => ml.count), 1);
                const height = (m.count / max) * 100;
                return (
                  <div key={i} className="flex flex-1 flex-col items-center gap-0.5">
                    <div
                      className="w-full rounded-sm bg-primary/80 transition-all"
                      style={{ height: `${Math.max(height, 4)}%` }}
                      title={`${m.month}: ${m.count} leads`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-1">
              {metrics.monthlyLeads.map((m, i) => (
                <span key={i} className="flex-1 text-center text-[10px] text-muted-foreground">
                  {m.month}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
