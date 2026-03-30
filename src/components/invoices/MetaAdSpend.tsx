import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Save, Euro, CalendarIcon, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format, eachDayOfInterval, isSameDay, isWithinInterval, startOfDay, differenceInDays, addDays } from "date-fns";
import { nl } from "date-fns/locale";
import { cn } from "@/lib/utils";
import MetaCostConnectionCard from "@/components/invoices/MetaCostConnectionCard";
import type { Database } from "@/integrations/supabase/types";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "@/lib/supabase-namespace";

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

interface AdSpendEntry {
  id: string;
  platform: string;
  product: string;
  period_start: string;
  period_end: string;
  spend_cents: number;
  notes: string | null;
}

interface MetaCampaignSpendRow {
  campaign_id: string;
  campaign_name: string | null;
  lead_source_id: string;
  lead_sources: { name: string | null } | null;
  product: string;
  spend_cents: number;
  spend_date: string;
}

interface DistributionRevenueRow {
  id: string;
  leads: { product: Database["public"]["Enums"]["product_type"] | null } | null;
  price_cents: number;
}

export default function MetaAdSpend({ startDate, endDate }: Props) {
  const queryClient = useQueryClient();
  const [showAddDialog, setShowAddDialog] = useState(false);

  // Fetch ALL ad_spend entries that overlap with the view period
  const { data: adSpendEntries } = useQuery({
    queryKey: ["ad-spend-entries", startDate.toISOString(), endDate.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ad_spend")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("platform", "meta")
        .lte("period_start", format(endDate, "yyyy-MM-dd"))
        .gte("period_end", format(startDate, "yyyy-MM-dd"))
        .order("period_start", { ascending: false });
      if (error) throw error;
      return (data ?? []) as AdSpendEntry[];
    },
  });

  const { data: syncedSpendEntries } = useQuery({
    queryKey: ["meta-campaign-spend", startDate.toISOString(), endDate.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meta_campaign_spend")
        .select("campaign_id, campaign_name, lead_source_id, product, spend_cents, spend_date, lead_sources:lead_source_id (name)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .gte("spend_date", format(startDate, "yyyy-MM-dd"))
        .lte("spend_date", format(endDate, "yyyy-MM-dd"))
        .order("spend_date", { ascending: false });

      if (error) throw error;
      return (data ?? []) as MetaCampaignSpendRow[];
    },
  });

  // Fetch revenue per product
  const { data: revenueData } = useQuery({
    queryKey: ["revenue-by-product", startDate.toISOString(), endDate.toISOString()],
    queryFn: async () => {
      const { data: distWithIds, error } = await supabase
        .from("distributions")
        .select("id, price_cents, leads:lead_id (product)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .gte("created_at", startDate.toISOString())
        .lte("created_at", endDate.toISOString())
        .eq("delivery_status", "delivered");
      if (error) throw error;

      const typedDistributions = (distWithIds ?? []) as DistributionRevenueRow[];
      const ids = typedDistributions.map((distribution) => distribution.id);
      let creditedDistIds = new Set<string>();
      if (ids.length > 0) {
        const { data: credits } = await supabase
          .from("credit_requests")
          .select("distribution_id")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .in("distribution_id", ids)
          .eq("status", "approved");
        creditedDistIds = new Set((credits ?? []).map((c) => c.distribution_id));
      }

      const revenueByProduct: Record<string, { gross: number; leads: number; credits: number }> = {};
      typedDistributions.forEach((distribution) => {
        const product = distribution.leads?.product;
        if (!product) return;
        if (!revenueByProduct[product]) revenueByProduct[product] = { gross: 0, leads: 0, credits: 0 };
        revenueByProduct[product].gross += distribution.price_cents;
        revenueByProduct[product].leads += 1;
        if (creditedDistIds.has(distribution.id)) {
          revenueByProduct[product].credits += distribution.price_cents;
        }
      });
      return revenueByProduct;
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ad_spend").delete().eq("id", id).eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ad-spend-entries"] });
      toast.success("Kosteninvoer verwijderd");
    },
  });

  // Aggregate spend per product
  const manualSpendByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    adSpendEntries?.forEach((e) => {
      map[e.product] = (map[e.product] ?? 0) + e.spend_cents;
    });
    return map;
  }, [adSpendEntries]);

  const syncedSpendByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    syncedSpendEntries?.forEach((entry) => {
      map[entry.product] = (map[entry.product] ?? 0) + entry.spend_cents;
    });
    return map;
  }, [syncedSpendEntries]);

  const spendByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    ALL_PRODUCTS.forEach((product) => {
      map[product] = (manualSpendByProduct[product] ?? 0) + (syncedSpendByProduct[product] ?? 0);
    });
    return map;
  }, [manualSpendByProduct, syncedSpendByProduct]);

  // Gap detection per sector
  const viewDays = useMemo(() => {
    if (differenceInDays(endDate, startDate) > 366) return [];
    return eachDayOfInterval({ start: startOfDay(startDate), end: startOfDay(endDate) });
  }, [startDate, endDate]);

  const coveredDaysByProduct = useMemo(() => {
    const map: Record<string, Set<string>> = {};
    ALL_PRODUCTS.forEach((p) => map[p] = new Set());
    adSpendEntries?.forEach((e) => {
      if (!map[e.product]) map[e.product] = new Set();
      const entryStart = startOfDay(new Date(e.period_start));
      const entryEnd = startOfDay(new Date(e.period_end));
      eachDayOfInterval({ start: entryStart, end: entryEnd }).forEach((d) =>
        map[e.product].add(format(d, "yyyy-MM-dd"))
      );
    });
    syncedSpendEntries?.forEach((entry) => {
      if (!map[entry.product]) map[entry.product] = new Set();
      map[entry.product].add(entry.spend_date);
    });
    return map;
  }, [adSpendEntries, syncedSpendEntries]);

  const syncedSpendGroups = useMemo(() => {
    const groups = new Map<string, { campaignName: string; days: number; sourceName: string; spendCents: number }>();

    syncedSpendEntries?.forEach((entry) => {
      const key = `${entry.lead_source_id}:${entry.campaign_id}`;
      const existing = groups.get(key) ?? {
        campaignName: entry.campaign_name ?? entry.campaign_id,
        days: 0,
        sourceName: entry.lead_sources?.name ?? "Onbekende bron",
        spendCents: 0,
      };
      existing.days += 1;
      existing.spendCents += entry.spend_cents;
      groups.set(key, existing);
    });

    return Array.from(groups.values()).sort((a, b) => b.spendCents - a.spendCents);
  }, [syncedSpendEntries]);

  const totalSpend = ALL_PRODUCTS.reduce((s, p) => s + (spendByProduct[p] ?? 0), 0);
  const totalManualSpend = ALL_PRODUCTS.reduce((s, p) => s + (manualSpendByProduct[p] ?? 0), 0);
  const totalSyncedSpend = ALL_PRODUCTS.reduce((s, p) => s + (syncedSpendByProduct[p] ?? 0), 0);
  const totalGross = ALL_PRODUCTS.reduce((s, p) => s + (revenueData?.[p]?.gross ?? 0), 0);
  const totalCredits = ALL_PRODUCTS.reduce((s, p) => s + (revenueData?.[p]?.credits ?? 0), 0);
  const totalNet = totalGross - totalCredits;
  const totalProfit = totalNet - totalSpend;
  const totalLeads = ALL_PRODUCTS.reduce((s, p) => s + (revenueData?.[p]?.leads ?? 0), 0);
  const totalGapDays = ALL_PRODUCTS.reduce((s, p) => {
    const covered = coveredDaysByProduct[p] ?? new Set();
    return s + viewDays.filter((d) => !covered.has(format(d, "yyyy-MM-dd"))).length;
  }, 0);

  return (
    <div className="space-y-6">
      <MetaCostConnectionCard
        startDate={startDate}
        endDate={endDate}
        onSynced={() => {
          queryClient.invalidateQueries({ queryKey: ["meta-campaign-spend"] });
          queryClient.invalidateQueries({ queryKey: ["ad-spend-entries"] });
        }}
      />

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">META Adspend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">€{(totalSpend / 100).toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">
              €{(totalSyncedSpend / 100).toFixed(2)} gekoppeld + €{(totalManualSpend / 100).toFixed(2)} handmatig
            </p>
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

      {/* Timeline gap detection per sector */}
      {viewDays.length > 0 && viewDays.length <= 92 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Kosten Dekking per Sector</CardTitle>
            <CardDescription>
              {totalGapDays === 0
                ? "✅ Alle sectoren zijn volledig gedekt"
                : `⚠️ ${totalGapDays} ontbrekende dag-sector combinatie${totalGapDays !== 1 ? "s" : ""}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {ALL_PRODUCTS.map((product) => {
              const covered = coveredDaysByProduct[product] ?? new Set<string>();
              const gaps = viewDays.filter((d) => !covered.has(format(d, "yyyy-MM-dd"))).length;
              return (
                <div key={product}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-sm font-medium">{productLabels[product]}</span>
                    {gaps === 0 ? (
                      <span className="text-xs text-primary">✅ Volledig</span>
                    ) : (
                      <span className="text-xs text-destructive">⚠️ {gaps} dag{gaps !== 1 ? "en" : ""} ontbreekt</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-[3px]">
                    {viewDays.map((day) => {
                      const key = format(day, "yyyy-MM-dd");
                      const isCovered = covered.has(key);
                      return (
                        <Tooltip key={key}>
                          <TooltipTrigger asChild>
                            <div
                              className={cn(
                                "h-5 w-5 rounded-sm border text-[8px] flex items-center justify-center font-medium cursor-default",
                                isCovered
                                  ? "bg-primary/20 border-primary/40 text-primary"
                                  : "bg-destructive/15 border-destructive/30 text-destructive"
                              )}
                            >
                              {format(day, "d")}
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="font-medium">{productLabels[product]}</p>
                            <p className="text-xs">{format(day, "EEEE d MMMM", { locale: nl })}</p>
                            <p className="text-xs">{isCovered ? "Kosten ingevoerd" : "Geen kosten ingevoerd"}</p>
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {/* Legend */}
            <div className="flex gap-4 text-xs text-muted-foreground pt-2 border-t">
              <div className="flex items-center gap-1.5">
                <div className="h-3 w-3 rounded-sm bg-primary/20 border border-primary/40" />
                Gedekt
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-3 w-3 rounded-sm bg-destructive/15 border border-destructive/30" />
                Ontbrekend
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {syncedSpendGroups.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Gesynchroniseerde Meta-campagnes</CardTitle>
            <CardDescription>Kosten die automatisch uit Meta Ads zijn ingelezen voor de gekozen periode</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Leadbron</TableHead>
                  <TableHead>Campagne</TableHead>
                  <TableHead className="text-right">Dagen</TableHead>
                  <TableHead className="text-right">Spend</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {syncedSpendGroups.map((group) => (
                  <TableRow key={`${group.sourceName}:${group.campaignName}`}>
                    <TableCell className="font-medium">{group.sourceName}</TableCell>
                    <TableCell>{group.campaignName}</TableCell>
                    <TableCell className="text-right">{group.days}</TableCell>
                    <TableCell className="text-right font-medium">€{(group.spendCents / 100).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Cost entries list + add */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Handmatige kosteninvoer</CardTitle>
              <CardDescription>Voeg alleen extra of gecorrigeerde kosten toe per periode en sector</CardDescription>
            </div>
            <Button onClick={() => setShowAddDialog(true)} size="sm">
              <Plus className="mr-2 h-4 w-4" />
              Kosten Toevoegen
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {!adSpendEntries?.length ? (
            <div className="flex min-h-[120px] items-center justify-center">
              <p className="text-sm text-muted-foreground">Nog geen kosten ingevoerd voor deze periode.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Periode</TableHead>
                  <TableHead>Sector</TableHead>
                  <TableHead className="text-right">Bedrag</TableHead>
                  <TableHead>Notitie</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {adSpendEntries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-sm">
                      {format(new Date(e.period_start), "dd MMM", { locale: nl })} – {format(new Date(e.period_end), "dd MMM yyyy", { locale: nl })}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{productLabels[e.product] || e.product}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-medium">€{(e.spend_cents / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{e.notes || "—"}</TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-destructive"
                        onClick={() => deleteMutation.mutate(e.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ROI per sector */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rendabiliteit per Sector</CardTitle>
          <CardDescription>Geaggregeerde kosten en omzet per sector</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sector</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Netto Omzet</TableHead>
                <TableHead className="text-right">META Kosten</TableHead>
                <TableHead className="text-right">Winst</TableHead>
                <TableHead className="text-right">ROAS</TableHead>
                <TableHead className="text-right">CPL</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ALL_PRODUCTS.map((product) => {
                const rev = revenueData?.[product] ?? { gross: 0, leads: 0, credits: 0 };
                const net = rev.gross - rev.credits;
                const spend = spendByProduct[product] ?? 0;
                const profit = net - spend;
                const roas = spend > 0 ? net / spend : 0;
                const cpl = rev.leads > 0 ? spend / rev.leads : 0;

                return (
                  <TableRow key={product}>
                    <TableCell className="font-medium">{productLabels[product]}</TableCell>
                    <TableCell className="text-right">{rev.leads}</TableCell>
                    <TableCell className="text-right">€{(net / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right">€{(spend / 100).toFixed(2)}</TableCell>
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

      {/* Add dialog */}
      {showAddDialog && (
        <AddCostDialog
          onClose={() => setShowAddDialog(false)}
          defaultStart={startDate}
          defaultEnd={endDate}
        />
      )}
    </div>
  );
}

function AddCostDialog({
  onClose,
  defaultStart,
  defaultEnd,
}: {
  onClose: () => void;
  defaultStart: Date;
  defaultEnd: Date;
}) {
  const queryClient = useQueryClient();
  const [entryStart, setEntryStart] = useState<Date>(defaultStart);
  const [entryEnd, setEntryEnd] = useState<Date>(defaultEnd);
  const [product, setProduct] = useState<Database["public"]["Enums"]["product_type"]>(ALL_PRODUCTS[0] as Database["public"]["Enums"]["product_type"]);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cents = Math.round(parseFloat(amount || "0") * 100);
      if (cents <= 0) throw new Error("Bedrag moet groter zijn dan 0");
      const { error } = await supabase.from("ad_spend").upsert(
        withAppNamespace({
          platform: "meta",
          product,
          period_start: format(entryStart, "yyyy-MM-dd"),
          period_end: format(entryEnd, "yyyy-MM-dd"),
          spend_cents: cents,
          notes: notes || null,
        }),
        { onConflict: "app_namespace,platform,product,period_start,period_end" }
      );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ad-spend-entries"] });
      toast.success("Kosten opgeslagen");
      onClose();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Opslaan mislukt");
    },
  });

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>META Kosten Toevoegen</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {/* Date range */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Van</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(entryStart, "dd MMM yyyy", { locale: nl })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={entryStart}
                    onSelect={(d) => d && setEntryStart(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                    locale={nl}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Tot</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(entryEnd, "dd MMM yyyy", { locale: nl })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={entryEnd}
                    onSelect={(d) => d && setEntryEnd(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                    locale={nl}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Sector */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Sector</label>
            <Select value={product} onValueChange={setProduct}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ALL_PRODUCTS.map((p) => (
                  <SelectItem key={p} value={p}>{productLabels[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Amount */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Bedrag (€)</label>
            <div className="flex items-center gap-2">
              <Euro className="h-4 w-4 text-muted-foreground" />
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Notitie (optioneel)</label>
            <Input
              placeholder="bv. Week 10 campagne X"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Annuleren</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !amount}>
              <Save className="mr-2 h-4 w-4" /> Opslaan
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
