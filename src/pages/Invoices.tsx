import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Download, Receipt } from "lucide-react";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { nl } from "date-fns/locale";

const statusColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "outline",
  sent: "secondary",
  paid: "default",
  overdue: "destructive",
};

export default function Invoices() {
  const [periodOffset, setPeriodOffset] = useState(0);
  const periodStart = startOfMonth(subMonths(new Date(), periodOffset));
  const periodEnd = endOfMonth(periodStart);

  // Get distributions grouped by partner for the period
  const { data: partnerRevenue, isLoading } = useQuery({
    queryKey: ["partner-revenue", periodOffset],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select(`
          partner_id,
          price_cents,
          partners:partner_id (name, contact_email)
        `)
        .gte("created_at", periodStart.toISOString())
        .lte("created_at", periodEnd.toISOString())
        .eq("delivery_status", "delivered");
      if (error) throw error;

      // Group by partner
      const grouped = new Map<string, { name: string; email: string | null; totalCents: number; leads: number }>();
      data?.forEach((d) => {
        const partner = d.partners as any;
        const existing = grouped.get(d.partner_id) || {
          name: partner?.name || "Onbekend",
          email: partner?.contact_email || null,
          totalCents: 0,
          leads: 0,
        };
        existing.totalCents += d.price_cents;
        existing.leads += 1;
        grouped.set(d.partner_id, existing);
      });
      return Array.from(grouped.entries()).map(([id, v]) => ({ id, ...v }));
    },
  });

  const totalRevenue = partnerRevenue?.reduce((sum, p) => sum + p.totalCents, 0) ?? 0;
  const totalLeads = partnerRevenue?.reduce((sum, p) => sum + p.leads, 0) ?? 0;

  const exportCSV = () => {
    if (!partnerRevenue?.length) return;
    const header = "Partner,Email,Leads,Bedrag\n";
    const rows = partnerRevenue.map((p) =>
      `"${p.name}","${p.email || ""}",${p.leads},${(p.totalCents / 100).toFixed(2)}`
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `facturatie-${format(periodStart, "yyyy-MM")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Facturatie</h1>
          <p className="text-muted-foreground">Facturatie-overzichten per partner en periode</p>
        </div>
        <div className="flex gap-2">
          <Select value={String(periodOffset)} onValueChange={(v) => setPeriodOffset(Number(v))}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <SelectItem key={i} value={String(i)}>
                  {format(startOfMonth(subMonths(new Date(), i)), "MMMM yyyy", { locale: nl })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={exportCSV} disabled={!partnerRevenue?.length}>
            <Download className="mr-2 h-4 w-4" />
            CSV Export
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Totale Omzet</CardTitle>
            <Receipt className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">€{(totalRevenue / 100).toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">{format(periodStart, "MMMM yyyy", { locale: nl })}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Totaal Leads</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalLeads}</div>
            <p className="text-xs text-muted-foreground">afgeleverd</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Partners</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{partnerRevenue?.length ?? 0}</div>
            <p className="text-xs text-muted-foreground">met omzet deze periode</p>
          </CardContent>
        </Card>
      </div>

      {/* Partner breakdown */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !partnerRevenue?.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">Geen facturatiegegevens voor deze periode.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="text-right">Leads</TableHead>
                  <TableHead className="text-right">Bedrag</TableHead>
                  <TableHead className="text-right">Gem. per lead</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {partnerRevenue.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-muted-foreground">{p.email || "—"}</TableCell>
                    <TableCell className="text-right">{p.leads}</TableCell>
                    <TableCell className="text-right font-medium">€{(p.totalCents / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">€{(p.totalCents / p.leads / 100).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
