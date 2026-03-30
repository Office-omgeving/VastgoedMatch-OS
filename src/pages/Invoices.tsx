import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MetaAdSpend from "@/components/invoices/MetaAdSpend";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Download, Receipt, FileText, Eye, CreditCard, AlertTriangle, CalendarIcon } from "lucide-react";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { nl } from "date-fns/locale";
import { isDistributionBillingMigrationMissing } from "@/lib/distribution-billing";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";
import { cn } from "@/lib/utils";

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const creditReasonLabels: Record<string, string> = {
  geen_koopintentie: "Geen koopintentie",
  project_meer_dan_1_jaar: "Project +1 jaar",
  niet_aan_lijn_gekregen: "Niet aan lijn gekregen",
  dubbele_lead: "Dubbele lead",
};

interface PartnerInvoiceData {
  id: string;
  name: string;
  email: string | null;
  leads: DistributionLead[];
  approvedCredits: CreditInfo[];
  nonQualifiedLeads: NonQualifiedInfo[];
  totalCents: number;
  creditCents: number;
  nonPayableCents: number;
  nonQualifiedCents: number;
  maxCreditPct: number;
  maxCreditReserveCents: number;
  netCents: number;
}

interface DistributionLead {
  distribution_id: string;
  price_cents: number;
  delivered_at: string | null;
  created_at: string;
  lead_name: string;
  lead_email: string | null;
  lead_phone: string | null;
  lead_postcode: string;
  lead_product: string;
  is_non_qualified: boolean;
  non_qualified_at: string | null;
  non_qualified_reason: string | null;
}

interface CreditInfo {
  distribution_id: string;
  reason: string;
  price_cents: number;
  lead_name: string;
}

interface NonQualifiedInfo {
  distribution_id: string;
  reason: string;
  price_cents: number;
  lead_name: string;
  marked_at: string | null;
}

export default function Invoices() {
  const [startDate, setStartDate] = useState<Date>(startOfMonth(new Date()));
  const [endDate, setEndDate] = useState<Date>(endOfMonth(new Date()));
  const [detailPartner, setDetailPartner] = useState<PartnerInvoiceData | null>(null);
  const periodLabel = `${format(startDate, "dd MMM yyyy", { locale: nl })} – ${format(endDate, "dd MMM yyyy", { locale: nl })}`;

  const { data: partnerInvoices, isLoading } = useQuery({
    queryKey: ["invoices-full", startDate.toISOString(), endDate.toISOString()],
    queryFn: async () => {
      // Fetch distributions with leads for period
      const distributionSelectWithBilling = `
        id, partner_id, price_cents, delivery_status, delivered_at, created_at,
        is_non_qualified, non_qualified_reason, non_qualified_at,
        partners:partner_id (id, name, contact_email),
        leads:lead_id (name, email, phone, postcode, product)
      `;
      const distributionSelectFallback = `
        id, partner_id, price_cents, delivery_status, delivered_at, created_at,
        partners:partner_id (id, name, contact_email),
        leads:lead_id (name, email, phone, postcode, product)
      `;
      const [distResult, ppResult] = await Promise.all([
        supabase
          .from("distributions")
          .select(distributionSelectWithBilling)
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .gte("created_at", startDate.toISOString())
          .lte("created_at", endDate.toISOString())
          .eq("delivery_status", "delivered"),
        supabase
          .from("partner_products")
          .select("partner_id, max_credit_percentage"),
      ]);
      let distributions = distResult.data;
      if (distResult.error) {
        if (!isDistributionBillingMigrationMissing(distResult.error.message)) {
          throw distResult.error;
        }

        const fallbackResult = await supabase
          .from("distributions")
          .select(distributionSelectFallback)
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .gte("created_at", startDate.toISOString())
          .lte("created_at", endDate.toISOString())
          .eq("delivery_status", "delivered");

        if (fallbackResult.error) throw fallbackResult.error;
        distributions = (fallbackResult.data ?? []).map((distribution) => ({
          ...distribution,
          is_non_qualified: false,
          non_qualified_reason: null,
          non_qualified_at: null,
        }));
      }

      // Build max credit % map per partner (highest across products)
      const maxCreditMap = new Map<string, number>();
      (ppResult.data ?? []).forEach((pp) => {
        const cur = maxCreditMap.get(pp.partner_id) ?? 0;
        if (pp.max_credit_percentage > cur) maxCreditMap.set(pp.partner_id, pp.max_credit_percentage);
      });

      // Fetch approved credits for the period's distributions
      const distIds = distributions?.map((d) => d.id) ?? [];
      let credits: any[] = [];
      if (distIds.length > 0) {
        const { data: creditData } = await supabase
          .from("credit_requests")
          .select("distribution_id, reason, status")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .in("distribution_id", distIds)
          .eq("status", "approved");
        credits = creditData ?? [];
      }

      const creditSet = new Set(credits.map((c) => c.distribution_id));
      const creditMap = new Map(credits.map((c) => [c.distribution_id, c.reason]));

      // Group by partner
      const grouped = new Map<string, PartnerInvoiceData>();
      distributions?.forEach((d) => {
        const partner = d.partners as any;
        const lead = d.leads as any;
        if (!partner) return;

        if (!grouped.has(d.partner_id)) {
          grouped.set(d.partner_id, {
            id: d.partner_id,
            name: partner.name,
            email: partner.contact_email,
            leads: [],
            approvedCredits: [],
            nonQualifiedLeads: [],
            totalCents: 0,
            creditCents: 0,
            nonPayableCents: 0,
            nonQualifiedCents: 0,
            maxCreditPct: maxCreditMap.get(d.partner_id) ?? 15,
            maxCreditReserveCents: 0,
            netCents: 0,
          });
        }

        const entry = grouped.get(d.partner_id)!;
        const leadRow: DistributionLead = {
          distribution_id: d.id,
          price_cents: d.price_cents,
          delivered_at: d.delivered_at,
          created_at: d.created_at,
          lead_name: lead?.name ?? "Onbekend",
          lead_email: lead?.email ?? null,
          lead_phone: lead?.phone ?? null,
          lead_postcode: lead?.postcode ?? "",
          lead_product: lead?.product ?? "",
          is_non_qualified: d.is_non_qualified,
          non_qualified_at: d.non_qualified_at,
          non_qualified_reason: d.non_qualified_reason,
        };

        entry.leads.push(leadRow);
        entry.totalCents += d.price_cents;

        const isCredited = creditSet.has(d.id);
        const isNonQualified = d.is_non_qualified;

        if (isCredited) {
          entry.creditCents += d.price_cents;
          entry.approvedCredits.push({
            distribution_id: d.id,
            reason: creditMap.get(d.id) ?? "",
            price_cents: d.price_cents,
            lead_name: lead?.name ?? "Onbekend",
          });
        }

        if (isNonQualified) {
          entry.nonQualifiedCents += d.price_cents;
          entry.nonQualifiedLeads.push({
            distribution_id: d.id,
            reason: d.non_qualified_reason ?? "",
            price_cents: d.price_cents,
            lead_name: lead?.name ?? "Onbekend",
            marked_at: d.non_qualified_at,
          });
        }

        if (isCredited || isNonQualified) {
          entry.nonPayableCents += d.price_cents;
        }
      });

      // Calculate max credit reserve and net
      grouped.forEach((v) => {
        v.maxCreditReserveCents = Math.round(v.totalCents * v.maxCreditPct / 100);
        // Niet-gekwalificeerde leads en goedgekeurde credits zijn beide niet factureerbaar.
        const effectiveDeduction = Math.max(v.nonPayableCents, v.maxCreditReserveCents);
        v.netCents = v.totalCents - effectiveDeduction;
      });

      return Array.from(grouped.values()).sort((a, b) => b.netCents - a.netCents);
    },
  });

  const totalGross = partnerInvoices?.reduce((s, p) => s + p.totalCents, 0) ?? 0;
  const totalCredits = partnerInvoices?.reduce((s, p) => s + p.creditCents, 0) ?? 0;
  const totalNonQualified = partnerInvoices?.reduce((s, p) => s + p.nonQualifiedCents, 0) ?? 0;
  const totalReserve = partnerInvoices?.reduce((s, p) => s + p.maxCreditReserveCents, 0) ?? 0;
  const totalNet = partnerInvoices?.reduce((s, p) => s + p.netCents, 0) ?? 0;
  const totalLeads = partnerInvoices?.reduce((s, p) => s + p.leads.length, 0) ?? 0;

  const exportSummaryCSV = () => {
    if (!partnerInvoices?.length) return;
    const header = "Partner,Email,Leads,Bruto,Crediteringen,Niet gekwalificeerd,Max Credit %,Credit Reserve,Netto\n";
    const rows = partnerInvoices
      .map((p) =>
        `"${p.name}","${p.email || ""}",${p.leads.length},${(p.totalCents / 100).toFixed(2)},${(p.creditCents / 100).toFixed(2)},${(p.nonQualifiedCents / 100).toFixed(2)},${p.maxCreditPct}%,${(p.maxCreditReserveCents / 100).toFixed(2)},${(p.netCents / 100).toFixed(2)}`
      )
      .join("\n");
    downloadCSV(header + rows, `facturatie-overzicht-${format(startDate, "yyyy-MM-dd")}-${format(endDate, "yyyy-MM-dd")}.csv`);
  };

  const exportPartnerLeadsCSV = (p: PartnerInvoiceData) => {
    const creditedIds = new Set(p.approvedCredits.map((c) => c.distribution_id));
    const nonQualifiedIds = new Set(p.nonQualifiedLeads.map((entry) => entry.distribution_id));
    const nonQualifiedReasonMap = new Map(p.nonQualifiedLeads.map((entry) => [entry.distribution_id, entry.reason]));
    const header = "Datum,Naam,Email,Telefoon,Postcode,Product,Bedrag,Gecrediteerd,Niet gekwalificeerd,Reden\n";
    const rows = p.leads
      .map((l) =>
        `"${format(new Date(l.created_at), "dd-MM-yyyy")}","${l.lead_name}","${l.lead_email || ""}","${l.lead_phone || ""}","${l.lead_postcode}","${productLabels[l.lead_product] || l.lead_product}",${(l.price_cents / 100).toFixed(2)},${creditedIds.has(l.distribution_id) ? "Ja" : "Nee"},${nonQualifiedIds.has(l.distribution_id) ? "Ja" : "Nee"},"${nonQualifiedReasonMap.get(l.distribution_id) || ""}"`
      )
      .join("\n");
    downloadCSV(header + rows, `leads-${p.name.replace(/\s+/g, "-")}-${format(startDate, "yyyy-MM-dd")}.csv`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Facturatie</h1>
          <p className="text-muted-foreground">Factuuroverzichten per partner met lead-details, crediteringen en niet-gekwalificeerde leads</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-[160px] justify-start text-left font-normal", !startDate && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {format(startDate, "dd MMM yyyy", { locale: nl })}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={startDate}
                onSelect={(d) => d && setStartDate(d)}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
                locale={nl}
              />
            </PopoverContent>
          </Popover>
          <span className="text-sm text-muted-foreground">t/m</span>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-[160px] justify-start text-left font-normal", !endDate && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {format(endDate, "dd MMM yyyy", { locale: nl })}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={endDate}
                onSelect={(d) => d && setEndDate(d)}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
                locale={nl}
              />
            </PopoverContent>
          </Popover>
          <Button variant="outline" onClick={exportSummaryCSV} disabled={!partnerInvoices?.length}>
            <Download className="mr-2 h-4 w-4" /> CSV
          </Button>
        </div>
      </div>

      <Tabs defaultValue="facturatie" className="space-y-4">
        <TabsList>
          <TabsTrigger value="facturatie">Facturatie</TabsTrigger>
          <TabsTrigger value="meta-kosten">META Kosten & ROI</TabsTrigger>
        </TabsList>

        <TabsContent value="facturatie" className="space-y-4">
          {/* Summary cards */}
          <div className="grid gap-4 md:grid-cols-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Bruto Omzet</CardTitle>
                <Receipt className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">€{(totalGross / 100).toFixed(2)}</div>
                <p className="text-xs text-muted-foreground">{periodLabel}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Crediteringen</CardTitle>
                <AlertTriangle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-destructive">-€{(totalCredits / 100).toFixed(2)}</div>
                <p className="text-xs text-muted-foreground">goedgekeurd</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Niet gekwalificeerd</CardTitle>
                <AlertTriangle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-destructive">-€{(totalNonQualified / 100).toFixed(2)}</div>
                <p className="text-xs text-muted-foreground">niet te betalen</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Max Credit Reserve</CardTitle>
                <AlertTriangle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-orange-500">-€{(totalReserve / 100).toFixed(2)}</div>
                <p className="text-xs text-muted-foreground">provisie</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Netto te Factureren</CardTitle>
                <CreditCard className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-primary">€{(totalNet / 100).toFixed(2)}</div>
                <p className="text-xs text-muted-foreground">{partnerInvoices?.length ?? 0} partners</p>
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
          </div>

          {/* Partner breakdown */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Per Partner</CardTitle>
              <CardDescription>Klik op een partner voor details en lead-download</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="flex min-h-[200px] items-center justify-center">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
              ) : !partnerInvoices?.length ? (
                <div className="flex min-h-[200px] items-center justify-center">
                  <p className="text-sm text-muted-foreground">Geen facturatiegegevens voor {periodLabel}.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Partner</TableHead>
                      <TableHead className="text-right">Leads</TableHead>
                      <TableHead className="text-right">Bruto</TableHead>
                      <TableHead className="text-right">Credits</TableHead>
                      <TableHead className="text-right">Niet gekw.</TableHead>
                      <TableHead className="text-right">Max %</TableHead>
                      <TableHead className="text-right">Reserve</TableHead>
                      <TableHead className="text-right">Netto</TableHead>
                      <TableHead className="w-32" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {partnerInvoices.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div>
                            <span className="font-medium">{p.name}</span>
                            {p.email && <p className="text-xs text-muted-foreground">{p.email}</p>}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">{p.leads.length}</TableCell>
                        <TableCell className="text-right">€{(p.totalCents / 100).toFixed(2)}</TableCell>
                        <TableCell className="text-right">
                          {p.creditCents > 0 ? (
                            <span className="text-destructive">-€{(p.creditCents / 100).toFixed(2)}</span>
                          ) : (
                            <span className="text-muted-foreground">€0,00</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {p.nonQualifiedCents > 0 ? (
                            <span className="text-destructive">-€{(p.nonQualifiedCents / 100).toFixed(2)}</span>
                          ) : (
                            <span className="text-muted-foreground">€0,00</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">{p.maxCreditPct}%</TableCell>
                        <TableCell className="text-right">
                          <span className="text-orange-500">-€{(p.maxCreditReserveCents / 100).toFixed(2)}</span>
                        </TableCell>
                        <TableCell className="text-right font-semibold">€{(p.netCents / 100).toFixed(2)}</TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => setDetailPartner(p)}>
                              <Eye className="h-3.5 w-3.5" /> Details
                            </Button>
                            <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => exportPartnerLeadsCSV(p)}>
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Detail dialog */}
          {detailPartner && (
            <PartnerInvoiceDetail
              partner={detailPartner}
              periodLabel={periodLabel}
              periodStart={startDate}
              onClose={() => setDetailPartner(null)}
              onDownload={() => exportPartnerLeadsCSV(detailPartner)}
            />
          )}
        </TabsContent>

        <TabsContent value="meta-kosten">
          <MetaAdSpend startDate={startDate} endDate={endDate} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PartnerInvoiceDetail({
  partner,
  periodLabel,
  periodStart,
  onClose,
  onDownload,
}: {
  partner: PartnerInvoiceData;
  periodLabel: string;
  periodStart: Date;
  onClose: () => void;
  onDownload: () => void;
}) {
  const creditedIds = new Set(partner.approvedCredits.map((c) => c.distribution_id));
  const nonQualifiedIds = new Set(partner.nonQualifiedLeads.map((entry) => entry.distribution_id));

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Factuuroverzicht — {partner.name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Invoice summary */}
          <Card className="bg-muted/30">
            <CardContent className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-6">
              <div>
                <p className="text-xs text-muted-foreground">Periode</p>
                <p className="font-medium capitalize">{periodLabel}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Leads afgeleverd</p>
                <p className="font-medium">{partner.leads.length}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Bruto bedrag</p>
                <p className="font-medium">€{(partner.totalCents / 100).toFixed(2)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Crediteringen</p>
                <p className="font-medium text-destructive">
                  {partner.creditCents > 0 ? `-€${(partner.creditCents / 100).toFixed(2)}` : "€0,00"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Niet gekwalificeerd</p>
                <p className="font-medium text-destructive">
                  {partner.nonQualifiedCents > 0 ? `-€${(partner.nonQualifiedCents / 100).toFixed(2)}` : "€0,00"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Max Credit ({partner.maxCreditPct}%)</p>
                <p className="font-medium text-orange-500">
                  -€{(partner.maxCreditReserveCents / 100).toFixed(2)}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Net total */}
          <div className="flex items-center justify-between rounded-lg border bg-primary/5 px-4 py-3">
            <span className="text-sm font-medium">Netto te factureren</span>
            <span className="text-xl font-bold text-primary">€{(partner.netCents / 100).toFixed(2)}</span>
          </div>

          {/* Approved credits breakdown */}
          {partner.approvedCredits.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium text-muted-foreground">Goedgekeurde crediteringen ({partner.approvedCredits.length})</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lead</TableHead>
                    <TableHead>Reden</TableHead>
                    <TableHead className="text-right">Bedrag</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {partner.approvedCredits.map((c) => (
                    <TableRow key={c.distribution_id}>
                      <TableCell>{c.lead_name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{creditReasonLabels[c.reason] ?? c.reason}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-destructive">-€{(c.price_cents / 100).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {partner.nonQualifiedLeads.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium text-muted-foreground">Niet gekwalificeerde leads ({partner.nonQualifiedLeads.length})</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lead</TableHead>
                    <TableHead>Reden</TableHead>
                    <TableHead>Gemarkeerd op</TableHead>
                    <TableHead className="text-right">Bedrag</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {partner.nonQualifiedLeads.map((entry) => (
                    <TableRow key={`non-qualified-${entry.distribution_id}`}>
                      <TableCell>{entry.lead_name}</TableCell>
                      <TableCell className="max-w-[360px] text-sm text-muted-foreground">{entry.reason || "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {entry.marked_at ? format(new Date(entry.marked_at), "dd-MM-yyyy HH:mm") : "—"}
                      </TableCell>
                      <TableCell className="text-right text-destructive">-€{(entry.price_cents / 100).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* All leads */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">Alle leads ({partner.leads.length})</h3>
              <Button variant="outline" size="sm" onClick={onDownload}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> Download CSV
              </Button>
            </div>
            <div className="max-h-[300px] overflow-y-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Datum</TableHead>
                    <TableHead>Naam</TableHead>
                    <TableHead>Postcode</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead className="text-right">Bedrag</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {partner.leads.map((l) => (
                    <TableRow
                      key={l.distribution_id}
                      className={creditedIds.has(l.distribution_id) || nonQualifiedIds.has(l.distribution_id) ? "opacity-60 line-through" : ""}
                    >
                      <TableCell className="text-xs">{format(new Date(l.created_at), "dd-MM-yyyy")}</TableCell>
                      <TableCell className="font-medium">{l.lead_name}</TableCell>
                      <TableCell>{l.lead_postcode}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">{productLabels[l.lead_product] || l.lead_product}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{l.lead_phone || l.lead_email || "—"}</TableCell>
                      <TableCell className="text-right">€{(l.price_cents / 100).toFixed(2)}</TableCell>
                      <TableCell>
                        {l.is_non_qualified ? (
                          <div className="space-y-1">
                            <Badge variant="destructive" className="text-xs">Niet gekwalificeerd</Badge>
                            {l.non_qualified_reason ? (
                              <div className="max-w-[240px] truncate text-xs text-muted-foreground" title={l.non_qualified_reason}>
                                {l.non_qualified_reason}
                              </div>
                            ) : null}
                          </div>
                        ) : creditedIds.has(l.distribution_id) ? (
                          <Badge variant="destructive" className="text-xs">Gecrediteerd</Badge>
                        ) : (
                          <Badge variant="default" className="text-xs">Factureerbaar</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function downloadCSV(content: string, filename: string) {
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
