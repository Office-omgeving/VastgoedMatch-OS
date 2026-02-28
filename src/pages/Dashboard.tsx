import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileInput, Users, Route, Receipt, TrendingUp, BarChart3 } from "lucide-react";
import { startOfDay, startOfMonth, endOfMonth } from "date-fns";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

const COLORS = ["hsl(152, 58%, 38%)", "hsl(152, 58%, 50%)", "hsl(152, 40%, 60%)", "hsl(38, 92%, 50%)", "hsl(0, 72%, 51%)", "hsl(220, 25%, 50%)"];

export default function Dashboard() {
  const today = startOfDay(new Date());
  const monthStart = startOfMonth(new Date());
  const monthEnd = endOfMonth(new Date());

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const [leadsToday, partnersActive, distToday, revenueMonth] = await Promise.all([
        supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", today.toISOString()),
        supabase.from("partners").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("distributions").select("id", { count: "exact", head: true }).gte("created_at", today.toISOString()),
        supabase.from("distributions").select("price_cents").gte("created_at", monthStart.toISOString()).lte("created_at", monthEnd.toISOString()).eq("delivery_status", "delivered"),
      ]);
      const revenue = revenueMonth.data?.reduce((sum, d) => sum + d.price_cents, 0) ?? 0;
      return {
        leadsToday: leadsToday.count ?? 0,
        partnersActive: partnersActive.count ?? 0,
        distToday: distToday.count ?? 0,
        revenueMonth: revenue,
      };
    },
  });

  const { data: revenueByPartner } = useQuery({
    queryKey: ["dashboard-revenue-partner"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select("partner_id, price_cents, partners:partner_id (name)")
        .gte("created_at", monthStart.toISOString())
        .eq("delivery_status", "delivered");
      if (error) throw error;
      const grouped = new Map<string, { name: string; revenue: number; leads: number }>();
      data?.forEach((d) => {
        const p = d.partners as any;
        const ex = grouped.get(d.partner_id) || { name: p?.name || "?", revenue: 0, leads: 0 };
        ex.revenue += d.price_cents;
        ex.leads += 1;
        grouped.set(d.partner_id, ex);
      });
      return Array.from(grouped.values()).sort((a, b) => b.revenue - a.revenue);
    },
  });

  const { data: revenueByProduct } = useQuery({
    queryKey: ["dashboard-revenue-product"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select("price_cents, leads:lead_id (product)")
        .gte("created_at", monthStart.toISOString())
        .eq("delivery_status", "delivered");
      if (error) throw error;
      const grouped = new Map<string, number>();
      data?.forEach((d) => {
        const lead = d.leads as any;
        const product = lead?.product || "onbekend";
        grouped.set(product, (grouped.get(product) || 0) + d.price_cents);
      });
      return Array.from(grouped.entries()).map(([name, value]) => ({ name, value: value / 100 }));
    },
  });

  const { data: recentLeads } = useQuery({
    queryKey: ["dashboard-recent-leads"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("id, name, postcode, product, status, created_at")
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data;
    },
  });

  const kpis = [
    { title: "Leads Vandaag", value: String(stats?.leadsToday ?? 0), icon: FileInput, sub: "binnenkomende leads" },
    { title: "Actieve Partners", value: String(stats?.partnersActive ?? 0), icon: Users, sub: "partners actief" },
    { title: "Distributies Vandaag", value: String(stats?.distToday ?? 0), icon: Route, sub: "leads verdeeld" },
    { title: "Omzet (maand)", value: `€${((stats?.revenueMonth ?? 0) / 100).toFixed(0)}`, icon: Receipt, sub: "afgeleverde leads" },
  ];

  const partnerChartData = revenueByPartner?.slice(0, 8).map((p) => ({
    name: p.name.length > 12 ? p.name.slice(0, 12) + "…" : p.name,
    omzet: p.revenue / 100,
  })) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">Overzicht van je lead distributie</p>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
              <p className="text-xs text-muted-foreground">{stat.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4" /> Omzet per Partner
            </CardTitle>
          </CardHeader>
          <CardContent>
            {partnerChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={partnerChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <Tooltip formatter={(v: number) => [`€${v.toFixed(2)}`, "Omzet"]} />
                  <Bar dataKey="omzet" fill="hsl(152, 58%, 38%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-[250px] items-center justify-center text-sm text-muted-foreground">Nog geen data beschikbaar</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4" /> Omzet per Product
            </CardTitle>
          </CardHeader>
          <CardContent>
            {revenueByProduct && revenueByProduct.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie data={revenueByProduct} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, value }) => `${name}: €${value.toFixed(0)}`}>
                    {revenueByProduct.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => [`€${v.toFixed(2)}`, "Omzet"]} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-[250px] items-center justify-center text-sm text-muted-foreground">Nog geen data beschikbaar</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Partner performance */}
      {revenueByPartner && revenueByPartner.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Partner Performance</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  <TableHead className="text-right">Leads</TableHead>
                  <TableHead className="text-right">Omzet</TableHead>
                  <TableHead className="text-right">Gem/lead</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {revenueByPartner.map((p, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-right">{p.leads}</TableCell>
                    <TableCell className="text-right">€{(p.revenue / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">€{(p.revenue / p.leads / 100).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Recent leads */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recente Leads</CardTitle>
        </CardHeader>
        <CardContent>
          {!recentLeads?.length ? (
            <p className="text-sm text-muted-foreground">Nog geen leads. Voeg partners toe en begin met het ontvangen van leads.</p>
          ) : (
            <div className="space-y-2">
              {recentLeads.map((l) => (
                <div key={l.id} className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <p className="text-sm font-medium">{l.name}</p>
                    <p className="text-xs text-muted-foreground">{l.postcode} · {l.product}</p>
                  </div>
                  <Badge variant={l.status === "new" ? "default" : l.status === "distributed" ? "secondary" : "outline"}>
                    {l.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
