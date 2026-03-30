import { KeyboardEvent, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileInput, Users, Route, Receipt, TrendingUp, BarChart3, Layers, AlertTriangle } from "lucide-react";
import LeadSourceROI from "@/components/dashboard/LeadSourceROI";
import { ActivePartnersDialog } from "@/components/dashboard/ActivePartnersDialog";
import { startOfDay, startOfWeek, startOfMonth, startOfQuarter, startOfYear, endOfDay, endOfMonth, subDays, subMonths, subWeeks, subQuarters, subYears } from "date-fns";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

type DateRange = "week" | "month" | "quarter" | "year";
type DistributionLeadProduct = { product: string | null } | null;
type CreditDistributionProduct = { leads?: DistributionLeadProduct; price_cents?: number | null } | null;
type DistributionPartner = { name: string | null } | null;

function getDateRange(range: DateRange) {
  const now = new Date();
  let start: Date, end: Date, prevStart: Date, prevEnd: Date;
  
  switch (range) {
    case "week":
      start = startOfWeek(now, { weekStartsOn: 1 });
      end = endOfDay(now);
      prevStart = subWeeks(start, 1);
      prevEnd = subWeeks(end, 1);
      break;
    case "month":
      start = startOfMonth(now);
      end = endOfDay(now);
      prevStart = subMonths(start, 1);
      prevEnd = subMonths(end, 1);
      break;
    case "quarter":
      start = startOfQuarter(now);
      end = endOfDay(now);
      prevStart = subQuarters(start, 1);
      prevEnd = subQuarters(end, 1);
      break;
    case "year":
      start = startOfYear(now);
      end = endOfDay(now);
      prevStart = subYears(start, 1);
      prevEnd = subYears(end, 1);
      break;
  }
  return { start, end, prevStart, prevEnd };
}

export default function Dashboard() {
  const [dateRange, setDateRange] = useState<DateRange>("month");
  const [activePartnersOpen, setActivePartnersOpen] = useState(false);
  const { start, end, prevStart, prevEnd } = getDateRange(dateRange);
  const today = startOfDay(new Date());

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats", dateRange],
    queryFn: async () => {
      const [leadsToday, partnersActive, distToday, revenuePeriod, revenuePrev] = await Promise.all([
        supabase.from("leads").select("id", { count: "exact", head: true }).eq("app_namespace", APP_RECORD_NAMESPACE).gte("created_at", today.toISOString()),
        supabase.from("partners").select("id", { count: "exact", head: true }).eq("app_namespace", APP_RECORD_NAMESPACE).eq("status", "active"),
        supabase.from("distributions").select("id", { count: "exact", head: true }).eq("app_namespace", APP_RECORD_NAMESPACE).gte("created_at", today.toISOString()),
        supabase.from("distributions").select("price_cents").eq("app_namespace", APP_RECORD_NAMESPACE).gte("created_at", start.toISOString()).lte("created_at", end.toISOString()).eq("delivery_status", "delivered"),
        supabase.from("distributions").select("price_cents").eq("app_namespace", APP_RECORD_NAMESPACE).gte("created_at", prevStart.toISOString()).lte("created_at", prevEnd.toISOString()).eq("delivery_status", "delivered"),
      ]);
      const revenue = revenuePeriod.data?.reduce((sum, d) => sum + d.price_cents, 0) ?? 0;
      const prevRevenue = revenuePrev.data?.reduce((sum, d) => sum + d.price_cents, 0) ?? 0;
      const revenueChange = prevRevenue > 0 ? ((revenue - prevRevenue) / prevRevenue) * 100 : 0;
      return {
        leadsToday: leadsToday.count ?? 0,
        partnersActive: partnersActive.count ?? 0,
        distToday: distToday.count ?? 0,
        revenueMonth: revenue,
        revenueChange,
      };
    },
  });

  const { data: productStats } = useQuery({
    queryKey: ["dashboard-product-stats", dateRange],
    queryFn: async () => {
      const [leadsRes, distRes, creditsRes] = await Promise.all([
        supabase.from("leads").select("product").eq("app_namespace", APP_RECORD_NAMESPACE).gte("created_at", start.toISOString()).lte("created_at", end.toISOString()),
        supabase.from("distributions").select("id, price_cents, leads:lead_id (product)").eq("app_namespace", APP_RECORD_NAMESPACE).gte("created_at", start.toISOString()).lte("created_at", end.toISOString()).eq("delivery_status", "delivered"),
        supabase.from("credit_requests").select("distribution_id, status, distributions:distribution_id (price_cents, lead_id, leads:lead_id (product))").eq("app_namespace", APP_RECORD_NAMESPACE).eq("status", "approved"),
      ]);

      const leadsPerProduct = new Map<string, number>();
      leadsRes.data?.forEach((l) => leadsPerProduct.set(l.product, (leadsPerProduct.get(l.product) ?? 0) + 1));

      const distPerProduct = new Map<string, { count: number; revenue: number }>();
      distRes.data?.forEach((d) => {
        const product = (d.leads as DistributionLeadProduct)?.product ?? "onbekend";
        const ex = distPerProduct.get(product) ?? { count: 0, revenue: 0 };
        ex.count += 1;
        ex.revenue += d.price_cents;
        distPerProduct.set(product, ex);
      });

      const creditPerProduct = new Map<string, { count: number; amount: number }>();
      creditsRes.data?.forEach((c) => {
        const dist = c.distributions as CreditDistributionProduct;
        const product = dist?.leads?.product ?? "onbekend";
        const priceCents = dist?.price_cents ?? 0;
        const ex = creditPerProduct.get(product) ?? { count: 0, amount: 0 };
        ex.count += 1;
        ex.amount += priceCents;
        creditPerProduct.set(product, ex);
      });

      const allProducts = new Set([...leadsPerProduct.keys(), ...distPerProduct.keys(), ...creditPerProduct.keys()]);

      return Array.from(allProducts)
        .filter((p) => p !== "onbekend")
        .map((product) => {
          const leads = leadsPerProduct.get(product) ?? 0;
          const dist = distPerProduct.get(product) ?? { count: 0, revenue: 0 };
          const credit = creditPerProduct.get(product) ?? { count: 0, amount: 0 };
          const netRevenue = dist.revenue - credit.amount;
          const creditRate = dist.count > 0 ? (credit.count / dist.count) * 100 : 0;
          return {
            product, label: productLabels[product] ?? product,
            leadsIn: leads, sold: dist.count, credited: credit.count,
            grossRevenue: dist.revenue, creditAmount: credit.amount,
            netRevenue, creditRate,
            avgPerLead: dist.count > 0 ? netRevenue / dist.count : 0,
          };
        })
        .sort((a, b) => b.netRevenue - a.netRevenue);
    },
  });

  const { data: revenueByPartner } = useQuery({
    queryKey: ["dashboard-revenue-partner", dateRange],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select("partner_id, price_cents, partners:partner_id (name)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .gte("created_at", start.toISOString())
        .eq("delivery_status", "delivered");
      if (error) throw error;
      const grouped = new Map<string, { name: string; revenue: number; leads: number }>();
      data?.forEach((d) => {
        const p = d.partners as DistributionPartner;
        const ex = grouped.get(d.partner_id) || { name: p?.name || "?", revenue: 0, leads: 0 };
        ex.revenue += d.price_cents;
        ex.leads += 1;
        grouped.set(d.partner_id, ex);
      });
      return Array.from(grouped.values()).sort((a, b) => b.revenue - a.revenue);
    },
  });

  const { data: unsoldStats } = useQuery({
    queryKey: ["dashboard-unsold-stats"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("status, product").eq("app_namespace", APP_RECORD_NAMESPACE).in("status", ["new", "rejected", "duplicate", "blacklisted"]);
      if (error) throw error;
      const byStatus = new Map<string, number>();
      const byProduct = new Map<string, number>();
      data?.forEach((l) => {
        byStatus.set(l.status, (byStatus.get(l.status) ?? 0) + 1);
        byProduct.set(l.product, (byProduct.get(l.product) ?? 0) + 1);
      });
      return {
        total: data?.length ?? 0,
        byStatus: Object.fromEntries(byStatus) as Record<string, number>,
        byProduct: Object.fromEntries(byProduct) as Record<string, number>,
      };
    },
  });

  const { data: recentLeads } = useQuery({
    queryKey: ["dashboard-recent-leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("id, name, postcode, product, status, created_at").eq("app_namespace", APP_RECORD_NAMESPACE).order("created_at", { ascending: false }).limit(5);
      if (error) throw error;
      return data;
    },
  });

  const kpis = [
    { title: "Leads Vandaag", value: String(stats?.leadsToday ?? 0), icon: FileInput, sub: "binnenkomende leads" },
    { title: "Actieve Partners", value: String(stats?.partnersActive ?? 0), icon: Users, sub: "partners actief", onClick: () => setActivePartnersOpen(true) },
    { title: "Distributies Vandaag", value: String(stats?.distToday ?? 0), icon: Route, sub: "leads verdeeld" },
    {
      title: "Omzet (periode)",
      value: `€${((stats?.revenueMonth ?? 0) / 100).toFixed(0)}`,
      icon: Receipt,
      sub: stats?.revenueChange
        ? `${stats.revenueChange > 0 ? "+" : ""}${stats.revenueChange.toFixed(1)}% t.o.v. vorige periode`
        : "afgeleverde leads",
    },
  ];

  const partnerChartData = revenueByPartner?.slice(0, 8).map((p) => ({
    name: p.name.length > 12 ? p.name.slice(0, 12) + "…" : p.name,
    omzet: p.revenue / 100,
  })) ?? [];

  const productChartData = productStats?.map((p) => ({
    name: p.label,
    netto: p.netRevenue / 100,
    credit: p.creditAmount / 100,
  })) ?? [];

  const handleKpiKeyDown = (event: KeyboardEvent<HTMLDivElement>, onClick?: () => void) => {
    if (!onClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">Overzicht van je lead distributie</p>
        </div>
        <Select value={dateRange} onValueChange={(v) => setDateRange(v as DateRange)}>
          <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="week">Deze week</SelectItem>
            <SelectItem value="month">Deze maand</SelectItem>
            <SelectItem value="quarter">Dit kwartaal</SelectItem>
            <SelectItem value="year">Dit jaar</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <Card
            key={stat.title}
            className={stat.onClick ? "cursor-pointer transition-colors hover:border-primary/40 hover:bg-muted/20" : undefined}
            onClick={stat.onClick}
            onKeyDown={(event) => handleKpiKeyDown(event, stat.onClick)}
            role={stat.onClick ? "button" : undefined}
            tabIndex={stat.onClick ? 0 : undefined}
          >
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

      <ActivePartnersDialog open={activePartnersOpen} onOpenChange={setActivePartnersOpen} />

      {/* Performance per Dienst */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Layers className="h-4 w-4" /> Performance per Dienst</CardTitle>
          <CardDescription>Leads, verkopen, crediteringen en marge per product</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {!productStats?.length ? (
            <p className="flex min-h-[120px] items-center justify-center text-sm text-muted-foreground">Nog geen data beschikbaar</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dienst</TableHead>
                  <TableHead className="text-right">Leads in</TableHead>
                  <TableHead className="text-right">Verkocht</TableHead>
                  <TableHead className="text-right">Gecrediteerd</TableHead>
                  <TableHead className="text-right">Credit %</TableHead>
                  <TableHead className="text-right">Bruto</TableHead>
                  <TableHead className="text-right">Crediteringen</TableHead>
                  <TableHead className="text-right">Netto Marge</TableHead>
                  <TableHead className="text-right">Gem./lead</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productStats.map((p) => (
                  <TableRow key={p.product}>
                    <TableCell><Badge variant="outline">{p.label}</Badge></TableCell>
                    <TableCell className="text-right">{p.leadsIn}</TableCell>
                    <TableCell className="text-right font-medium">{p.sold}</TableCell>
                    <TableCell className="text-right">
                      {p.credited > 0 ? <span className="text-destructive">{p.credited}</span> : <span className="text-muted-foreground">0</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={p.creditRate > 20 ? "destructive" : p.creditRate > 10 ? "secondary" : "outline"} className="text-xs">
                        {p.creditRate.toFixed(1)}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">€{(p.grossRevenue / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {p.creditAmount > 0 ? <span className="text-destructive">-€{(p.creditAmount / 100).toFixed(2)}</span> : <span className="text-muted-foreground">€0,00</span>}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary">€{(p.netRevenue / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">€{(p.avgPerLead / 100).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/30 font-medium">
                  <TableCell>Totaal</TableCell>
                  <TableCell className="text-right">{productStats.reduce((s, p) => s + p.leadsIn, 0)}</TableCell>
                  <TableCell className="text-right">{productStats.reduce((s, p) => s + p.sold, 0)}</TableCell>
                  <TableCell className="text-right text-destructive">{productStats.reduce((s, p) => s + p.credited, 0)}</TableCell>
                  <TableCell className="text-right">
                    {(() => {
                      const totalSold = productStats.reduce((s, p) => s + p.sold, 0);
                      const totalCredited = productStats.reduce((s, p) => s + p.credited, 0);
                      return totalSold > 0 ? ((totalCredited / totalSold) * 100).toFixed(1) + "%" : "—";
                    })()}
                  </TableCell>
                  <TableCell className="text-right">€{(productStats.reduce((s, p) => s + p.grossRevenue, 0) / 100).toFixed(2)}</TableCell>
                  <TableCell className="text-right text-destructive">-€{(productStats.reduce((s, p) => s + p.creditAmount, 0) / 100).toFixed(2)}</TableCell>
                  <TableCell className="text-right font-bold text-primary">€{(productStats.reduce((s, p) => s + p.netRevenue, 0) / 100).toFixed(2)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><BarChart3 className="h-4 w-4" /> Omzet per Partner</CardTitle>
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
            <CardTitle className="flex items-center gap-2 text-base"><TrendingUp className="h-4 w-4" /> Netto vs Crediteringen per Dienst</CardTitle>
          </CardHeader>
          <CardContent>
            {productChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={productChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} className="fill-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <Tooltip formatter={(v: number, name: string) => [`€${v.toFixed(2)}`, name === "netto" ? "Netto" : "Crediteringen"]} />
                  <Bar dataKey="netto" fill="hsl(152, 58%, 38%)" radius={[4, 4, 0, 0]} name="netto" />
                  <Bar dataKey="credit" fill="hsl(0, 72%, 51%)" radius={[4, 4, 0, 0]} name="credit" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-[250px] items-center justify-center text-sm text-muted-foreground">Nog geen data beschikbaar</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Lead Bron ROI */}
      <LeadSourceROI start={start} end={end} />

      {/* Niet-verkochte leads */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><AlertTriangle className="h-4 w-4" /> Niet-verkochte Leads</CardTitle>
          <CardDescription>Leads die nog niet verdeeld zijn en waarom</CardDescription>
        </CardHeader>
        <CardContent>
          {!unsoldStats?.total ? (
            <p className="text-sm text-muted-foreground">Alle leads zijn verkocht 🎉</p>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-medium text-muted-foreground">Per status</p>
                <div className="space-y-2">
                  {Object.entries(unsoldStats.byStatus)
                    .sort(([, a], [, b]) => b - a)
                    .map(([status, count]) => (
                      <div key={status} className="flex items-center justify-between rounded-md border p-2">
                        <Badge variant={status === "new" ? "default" : status === "rejected" ? "destructive" : "secondary"}>
                          {status === "new" ? "Nieuw (wacht)" : status === "rejected" ? "Afgewezen" : status === "duplicate" ? "Duplicaat" : "Blacklisted"}
                        </Badge>
                        <span className="text-sm font-semibold">{count}</span>
                      </div>
                    ))}
                  <div className="flex items-center justify-between border-t pt-2">
                    <span className="text-sm font-medium text-muted-foreground">Totaal niet-verkocht</span>
                    <span className="text-sm font-bold">{unsoldStats.total}</span>
                  </div>
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium text-muted-foreground">Per dienst</p>
                <div className="space-y-2">
                  {Object.entries(unsoldStats.byProduct)
                    .sort(([, a], [, b]) => b - a)
                    .map(([product, count]) => (
                      <div key={product} className="flex items-center justify-between rounded-md border p-2">
                        <Badge variant="outline">{productLabels[product] ?? product}</Badge>
                        <span className="text-sm font-semibold">{count}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent leads */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recente Leads</CardTitle>
        </CardHeader>
        <CardContent>
          {!recentLeads?.length ? (
            <p className="text-sm text-muted-foreground">Nog geen leads.</p>
          ) : (
            <div className="space-y-2">
              {recentLeads.map((l) => (
                <div key={l.id} className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <p className="text-sm font-medium">{l.name}</p>
                    <p className="text-xs text-muted-foreground">{l.postcode} · {productLabels[l.product] ?? l.product}</p>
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
