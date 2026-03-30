import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Target, BarChart3 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface LeadSourceROIProps {
  start: Date;
  end: Date;
}

export default function LeadSourceROI({ start, end }: LeadSourceROIProps) {
  const { data: sourceStats } = useQuery({
    queryKey: ["dashboard-source-roi", start.toISOString(), end.toISOString()],
    queryFn: async () => {
      const [leadsRes, distRes, creditsRes] = await Promise.all([
        supabase
          .from("leads")
          .select("id, campaign_source")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .gte("created_at", start.toISOString())
          .lte("created_at", end.toISOString()),
        supabase
          .from("distributions")
          .select("id, price_cents, lead_id, leads:lead_id (campaign_source)")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .gte("created_at", start.toISOString())
          .lte("created_at", end.toISOString())
          .eq("delivery_status", "delivered"),
        supabase
          .from("credit_requests")
          .select("distribution_id, status, distributions:distribution_id (price_cents, lead_id, leads:lead_id (campaign_source))")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .eq("status", "approved"),
      ]);

      const leadsPerSource = new Map<string, number>();
      leadsRes.data?.forEach((l) => {
        const source = l.campaign_source || "Onbekend";
        leadsPerSource.set(source, (leadsPerSource.get(source) ?? 0) + 1);
      });

      const distPerSource = new Map<string, { count: number; revenue: number }>();
      distRes.data?.forEach((d) => {
        const source = (d.leads as any)?.campaign_source || "Onbekend";
        const ex = distPerSource.get(source) ?? { count: 0, revenue: 0 };
        ex.count += 1;
        ex.revenue += d.price_cents;
        distPerSource.set(source, ex);
      });

      const creditPerSource = new Map<string, { count: number; amount: number }>();
      creditsRes.data?.forEach((c) => {
        const dist = c.distributions as any;
        const source = dist?.leads?.campaign_source || "Onbekend";
        const priceCents = dist?.price_cents ?? 0;
        const ex = creditPerSource.get(source) ?? { count: 0, amount: 0 };
        ex.count += 1;
        ex.amount += priceCents;
        creditPerSource.set(source, ex);
      });

      const allSources = new Set([...leadsPerSource.keys(), ...distPerSource.keys(), ...creditPerSource.keys()]);

      return Array.from(allSources)
        .map((source) => {
          const leads = leadsPerSource.get(source) ?? 0;
          const dist = distPerSource.get(source) ?? { count: 0, revenue: 0 };
          const credit = creditPerSource.get(source) ?? { count: 0, amount: 0 };
          const netRevenue = dist.revenue - credit.amount;
          const conversionRate = leads > 0 ? (dist.count / leads) * 100 : 0;
          return {
            source,
            leadsIn: leads,
            sold: dist.count,
            conversionRate,
            grossRevenue: dist.revenue,
            creditAmount: credit.amount,
            netRevenue,
            avgPerLead: dist.count > 0 ? netRevenue / dist.count : 0,
          };
        })
        .sort((a, b) => b.netRevenue - a.netRevenue);
    },
  });

  const chartData = sourceStats?.slice(0, 8).map((s) => ({
    name: s.source.length > 14 ? s.source.slice(0, 14) + "…" : s.source,
    netto: s.netRevenue / 100,
  })) ?? [];

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="h-4 w-4" /> Lead Bron ROI
          </CardTitle>
          <CardDescription>Leads, conversie en omzet per campaign source</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {!sourceStats?.length ? (
            <p className="flex min-h-[120px] items-center justify-center text-sm text-muted-foreground">
              Nog geen data beschikbaar
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bron</TableHead>
                  <TableHead className="text-right">Leads</TableHead>
                  <TableHead className="text-right">Verdeeld</TableHead>
                  <TableHead className="text-right">Conversie</TableHead>
                  <TableHead className="text-right">Bruto</TableHead>
                  <TableHead className="text-right">Credits</TableHead>
                  <TableHead className="text-right">Netto</TableHead>
                  <TableHead className="text-right">Gem./lead</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sourceStats.map((s) => (
                  <TableRow key={s.source}>
                    <TableCell>
                      <Badge variant="outline">{s.source}</Badge>
                    </TableCell>
                    <TableCell className="text-right">{s.leadsIn}</TableCell>
                    <TableCell className="text-right font-medium">{s.sold}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant={s.conversionRate > 50 ? "default" : s.conversionRate > 25 ? "secondary" : "outline"}
                        className="text-xs"
                      >
                        {s.conversionRate.toFixed(1)}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">€{(s.grossRevenue / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {s.creditAmount > 0 ? (
                        <span className="text-destructive">-€{(s.creditAmount / 100).toFixed(2)}</span>
                      ) : (
                        <span className="text-muted-foreground">€0,00</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary">
                      €{(s.netRevenue / 100).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      €{(s.avgPerLead / 100).toFixed(2)}
                    </TableCell>
                  </TableRow>
                ))}
                {sourceStats.length > 1 && (
                  <TableRow className="bg-muted/30 font-medium">
                    <TableCell>Totaal</TableCell>
                    <TableCell className="text-right">{sourceStats.reduce((s, p) => s + p.leadsIn, 0)}</TableCell>
                    <TableCell className="text-right">{sourceStats.reduce((s, p) => s + p.sold, 0)}</TableCell>
                    <TableCell className="text-right">
                      {(() => {
                        const totalLeads = sourceStats.reduce((s, p) => s + p.leadsIn, 0);
                        const totalSold = sourceStats.reduce((s, p) => s + p.sold, 0);
                        return totalLeads > 0 ? ((totalSold / totalLeads) * 100).toFixed(1) + "%" : "—";
                      })()}
                    </TableCell>
                    <TableCell className="text-right">
                      €{(sourceStats.reduce((s, p) => s + p.grossRevenue, 0) / 100).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right text-destructive">
                      -€{(sourceStats.reduce((s, p) => s + p.creditAmount, 0) / 100).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right font-bold text-primary">
                      €{(sourceStats.reduce((s, p) => s + p.netRevenue, 0) / 100).toFixed(2)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4" /> Netto per Bron
          </CardTitle>
        </CardHeader>
        <CardContent>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={chartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis type="number" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 10 }} width={100} className="fill-muted-foreground" />
                <Tooltip formatter={(v: number) => [`€${v.toFixed(2)}`, "Netto"]} />
                <Bar dataKey="netto" fill="hsl(152, 58%, 38%)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="flex h-[250px] items-center justify-center text-sm text-muted-foreground">
              Nog geen data beschikbaar
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
