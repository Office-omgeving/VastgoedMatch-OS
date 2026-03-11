import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Save, TrendingUp, TrendingDown, Euro } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const ALL_PRODUCTS = Object.keys(productLabels);

interface Props {
  startDate: Date;
  endDate: Date;
}

export default function MetaAdSpend({ startDate, endDate }: Props) {
  const queryClient = useQueryClient();
  const periodStartStr = format(startDate, "yyyy-MM-dd");
  const periodEndStr = format(endDate, "yyyy-MM-dd");

  // Local state for editing spend values
  const [spendInputs, setSpendInputs] = useState<Record<string, string>>({});

  // Fetch existing ad_spend for this period
  const { data: adSpendData } = useQuery({
    queryKey: ["ad-spend", periodStartStr, periodEndStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ad_spend")
        .select("*")
        .eq("platform", "meta")
        .eq("period_start", periodStartStr)
        .eq("period_end", periodEndStr);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Fetch revenue per product for this period
  const { data: revenueData } = useQuery({
    queryKey: ["revenue-by-product", periodStartStr, periodEndStr],
    queryFn: async () => {
      const { data: distributions, error } = await supabase
        .from("distributions")
        .select(`
          price_cents, partner_id,
          leads:lead_id (product)
        `)
        .gte("created_at", startDate.toISOString())
        .lte("created_at", endDate.toISOString())
        .eq("delivery_status", "delivered");
      if (error) throw error;

      // Also get approved credits
      const distIds = distributions?.map((d: any) => d.partner_id) ?? [];
      let creditsByProduct: Record<string, number> = {};

      if (distributions?.length) {
        const allDistIds = distributions.map((d: any) => {
          // We need distribution ids, not partner_ids
          return null;
        });
        // Re-fetch with ids
        const { data: distWithIds } = await supabase
          .from("distributions")
          .select("id, price_cents, leads:lead_id (product)")
          .gte("created_at", startDate.toISOString())
          .lte("created_at", endDate.toISOString())
          .eq("delivery_status", "delivered");

        const ids = distWithIds?.map((d: any) => d.id) ?? [];
        if (ids.length > 0) {
          const { data: credits } = await supabase
            .from("credit_requests")
            .select("distribution_id, status")
            .in("distribution_id", ids)
            .eq("status", "approved");

          const creditedDistIds = new Set((credits ?? []).map((c) => c.distribution_id));
          distWithIds?.forEach((d: any) => {
            const product = (d.leads as any)?.product;
            if (product && creditedDistIds.has(d.id)) {
              creditsByProduct[product] = (creditsByProduct[product] ?? 0) + d.price_cents;
            }
          });
        }
      }

      // Group revenue by product
      const revenueByProduct: Record<string, { gross: number; leads: number; credits: number }> = {};
      distributions?.forEach((d: any) => {
        const product = (d.leads as any)?.product;
        if (!product) return;
        if (!revenueByProduct[product]) {
          revenueByProduct[product] = { gross: 0, leads: 0, credits: 0 };
        }
        revenueByProduct[product].gross += d.price_cents;
        revenueByProduct[product].leads += 1;
      });

      // Merge credits
      Object.entries(creditsByProduct).forEach(([product, cents]) => {
        if (revenueByProduct[product]) {
          revenueByProduct[product].credits = cents;
        }
      });

      return revenueByProduct;
    },
  });

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: async (entries: { product: string; spend_cents: number }[]) => {
      for (const entry of entries) {
        const { error } = await supabase
          .from("ad_spend")
          .upsert(
            {
              platform: "meta",
              product: entry.product as any,
              period_start: periodStartStr,
              period_end: periodEndStr,
              spend_cents: entry.spend_cents,
            },
            { onConflict: "platform,product,period_start,period_end" }
          );
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ad-spend"] });
      toast.success("META kosten opgeslagen");
    },
    onError: () => toast.error("Opslaan mislukt"),
  });

  // Build spend map from DB
  const spendMap = new Map<string, number>();
  adSpendData?.forEach((row) => spendMap.set(row.product, row.spend_cents));

  const getSpendCents = (product: string): number => {
    if (spendInputs[product] !== undefined) {
      return Math.round(parseFloat(spendInputs[product] || "0") * 100);
    }
    return spendMap.get(product) ?? 0;
  };

  const handleSave = () => {
    const entries = ALL_PRODUCTS.map((product) => ({
      product,
      spend_cents: getSpendCents(product),
    }));
    saveMutation.mutate(entries);
  };

  // Calculate totals
  const totalSpend = ALL_PRODUCTS.reduce((s, p) => s + getSpendCents(p), 0);
  const totalGross = ALL_PRODUCTS.reduce((s, p) => s + (revenueData?.[p]?.gross ?? 0), 0);
  const totalCredits = ALL_PRODUCTS.reduce((s, p) => s + (revenueData?.[p]?.credits ?? 0), 0);
  const totalNet = totalGross - totalCredits;
  const totalProfit = totalNet - totalSpend;
  const totalLeads = ALL_PRODUCTS.reduce((s, p) => s + (revenueData?.[p]?.leads ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">META Adspend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">€{(totalSpend / 100).toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Netto Omzet</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">€{(totalNet / 100).toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Winst / Verlies</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${totalProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
              €{(totalProfit / 100).toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">ROAS</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {totalSpend > 0 ? `${(totalNet / totalSpend).toFixed(2)}x` : "—"}
            </div>
            <p className="text-xs text-muted-foreground">{totalLeads} leads</p>
          </CardContent>
        </Card>
      </div>

      {/* Per sector table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">META Kosten per Sector</CardTitle>
              <CardDescription>Vul de advertentiekosten in per sector om de rendabiliteit te berekenen</CardDescription>
            </div>
            <Button onClick={handleSave} disabled={saveMutation.isPending} size="sm">
              <Save className="mr-2 h-4 w-4" />
              Opslaan
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sector</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Bruto Omzet</TableHead>
                <TableHead className="text-right">Credits</TableHead>
                <TableHead className="text-right">Netto Omzet</TableHead>
                <TableHead className="w-[160px] text-right">META Kosten</TableHead>
                <TableHead className="text-right">Winst</TableHead>
                <TableHead className="text-right">ROAS</TableHead>
                <TableHead className="text-right">CPL</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ALL_PRODUCTS.map((product) => {
                const rev = revenueData?.[product] ?? { gross: 0, leads: 0, credits: 0 };
                const net = rev.gross - rev.credits;
                const spend = getSpendCents(product);
                const profit = net - spend;
                const roas = spend > 0 ? net / spend : 0;
                const cpl = rev.leads > 0 ? spend / rev.leads : 0;

                return (
                  <TableRow key={product}>
                    <TableCell className="font-medium">{productLabels[product]}</TableCell>
                    <TableCell className="text-right">{rev.leads}</TableCell>
                    <TableCell className="text-right">€{(rev.gross / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right text-destructive">
                      {rev.credits > 0 ? `-€${(rev.credits / 100).toFixed(2)}` : "€0,00"}
                    </TableCell>
                    <TableCell className="text-right font-medium">€{(net / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Euro className="h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          className="w-[110px] text-right h-8"
                          value={spendInputs[product] ?? (spendMap.get(product) !== undefined ? (spendMap.get(product)! / 100).toFixed(2) : "")}
                          placeholder="0.00"
                          onChange={(e) => setSpendInputs((prev) => ({ ...prev, [product]: e.target.value }))}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={profit >= 0 ? "text-green-600 font-semibold" : "text-destructive font-semibold"}>
                        €{(profit / 100).toFixed(2)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      {spend > 0 ? (
                        <Badge variant={roas >= 1 ? "default" : "destructive"} className="text-xs">
                          {roas.toFixed(2)}x
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {rev.leads > 0 && spend > 0 ? `€${(cpl / 100).toFixed(2)}` : "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
