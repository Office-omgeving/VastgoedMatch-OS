import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "next-themes";
import { usePartnerRole } from "@/hooks/usePartnerRole";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { LogOut, AlertTriangle, CheckCircle, Clock, XCircle, FileText, Eye, Receipt, Sun, Moon } from "lucide-react";
import { TeamleaderConfigDialog } from "@/components/partners/TeamleaderConfigDialog";
import { getTeamleaderConnectionSummary } from "@/lib/teamleader-config";
import type { Tables } from "@/integrations/supabase/types";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { BrandLogo } from "@/components/BrandLogo";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "@/lib/supabase-namespace";

type PartnerProductRow = Tables<"partner_products"> & {
  partners?: Pick<Tables<"partners">, "contact_email" | "id" | "name" | "teamleader_connection_config" | "user_id"> | null;
};

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const reasonLabels: Record<string, string> = {
  geen_koopintentie: "Geen koopintentie",
  project_meer_dan_1_jaar: "Project voor +1 jaar",
  niet_aan_lijn_gekregen: "Niet aan de lijn gekregen",
  dubbele_lead: "Dubbele lead",
};

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive"; icon: any }> = {
  pending: { label: "In behandeling", variant: "secondary", icon: Clock },
  approved: { label: "Goedgekeurd", variant: "default", icon: CheckCircle },
  rejected: { label: "Afgewezen", variant: "destructive", icon: XCircle },
};

const deliveryStatusLabels: Record<string, string> = {
  pending: "In wachtrij",
  sent: "Verzonden",
  delivered: "Afgeleverd",
  failed: "Mislukt",
};

export default function PartnerPortal() {
  const { signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const { partnerId } = usePartnerRole();
  const [teamleaderProduct, setTeamleaderProduct] = useState<PartnerProductRow | null>(null);

  const { data: partner } = useQuery({
    queryKey: ["portal-partner", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partners")
        .select("name, contact_email, user_id, teamleader_connection_config")
        .eq("id", partnerId!)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!partnerId,
  });

  const { data: distributions, isLoading } = useQuery({
    queryKey: ["portal-distributions", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select("*, leads(name, email, phone, postcode, product, created_at)")
        .eq("partner_id", partnerId!)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!partnerId,
  });

  const { data: creditRequests } = useQuery({
    queryKey: ["portal-credits", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_requests")
        .select("*")
        .eq("partner_id", partnerId!)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!partnerId,
  });

  const creditedDistributions = new Set(creditRequests?.map((cr) => cr.distribution_id));

  // Stats
  const totalLeads = distributions?.length ?? 0;
  const pendingCredits = creditRequests?.filter((c) => c.status === "pending").length ?? 0;
  const approvedCredits = creditRequests?.filter((c) => c.status === "approved").length ?? 0;
  const { data: products, isLoading: productsLoading } = useQuery({
    queryKey: ["portal-partner-products", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partner_products")
        .select("id, partner_id, product, teamleader_config, partners:partner_id(id, name, contact_email, user_id, teamleader_connection_config)")
        .eq("partner_id", partnerId!)
        .order("product");

      if (error) throw error;
      return data as PartnerProductRow[];
    },
    enabled: !!partnerId,
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-9 w-9" />
            <div>
              <h1 className="text-lg font-semibold text-foreground">{partner?.name ?? "Partner Portaal"}</h1>
              <p className="text-xs text-muted-foreground">Leads, Facturen & Crediteringen</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut className="mr-2 h-3.5 w-3.5" /> Uitloggen
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <Card>
          <CardHeader>
            <CardTitle>Teamleader onboarding</CardTitle>
            <CardDescription>
              Verbind hier één keer Teamleader voor je partneraccount. Per sector kies je daarna alleen nog of delivery actief staat.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {productsLoading ? (
              <div className="flex min-h-[100px] items-center justify-center">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            ) : !products?.length ? (
              <p className="text-sm text-muted-foreground">Er zijn nog geen sectoren gekoppeld aan dit partneraccount.</p>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg border p-4">
                  {(() => {
                    const connection = getTeamleaderConnectionSummary(
                      partner?.teamleader_connection_config ?? {},
                      products[0]?.teamleader_config,
                    );

                    return (
                      <>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium">Gedeelde Teamleader-koppeling</p>
                            <p className="text-sm text-muted-foreground">
                              {connection.accountName ?? "Nog geen Teamleader-account gekoppeld"}
                            </p>
                          </div>
                          <Badge variant={connection.hasToken ? "default" : connection.hasCredentials ? "outline" : "secondary"}>
                            {connection.hasToken ? "Verbonden" : connection.hasCredentials ? "Klaar om te verbinden" : "Nog niet ingesteld"}
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground">
                          Zodra deze koppeling verbonden is, gebruiken al je sectoren hieronder dezelfde Teamleader-account.
                        </p>
                      </>
                    );
                  })()}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {products.map((product) => {
                  const connection = getTeamleaderConnectionSummary(
                    product.partners?.teamleader_connection_config ?? {},
                    product.teamleader_config,
                  );
                  const config = (product.teamleader_config ?? {}) as Record<string, unknown>;
                  const connected = connection.hasToken;
                  const enabled = config.enabled === true;
                  const accountName = connection.accountName ?? "";

                  return (
                    <div key={product.id} className="rounded-lg border p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium">{productLabels[product.product] ?? product.product}</p>
                          <p className="text-sm text-muted-foreground">
                            {accountName || "Nog geen Teamleader-account gekoppeld"}
                          </p>
                        </div>
                        <Badge variant={enabled ? connected ? "default" : "outline" : "secondary"}>
                          {enabled ? connected ? "Verbonden" : "Nog niet verbonden" : "Uit"}
                        </Badge>
                      </div>
                      <div className="mt-4 flex justify-end">
                        <Button type="button" variant="outline" onClick={() => setTeamleaderProduct(product)}>
                          Sectorinstellingen
                        </Button>
                      </div>
                    </div>
                  );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Tabs defaultValue="leads">
          <TabsList>
            <TabsTrigger value="leads">Leads</TabsTrigger>
            <TabsTrigger value="facturen">Facturen</TabsTrigger>
          </TabsList>

          <TabsContent value="leads" className="space-y-6 mt-4">
            {/* KPI cards */}
            <div className="grid grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Totaal leads</CardDescription>
                  <CardTitle className="text-2xl">{totalLeads}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Crediteringen in behandeling</CardDescription>
                  <CardTitle className="text-2xl text-warning">{pendingCredits}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Goedgekeurde crediteringen</CardDescription>
                  <CardTitle className="text-2xl text-primary">{approvedCredits}</CardTitle>
                </CardHeader>
              </Card>
            </div>

            {/* Leads table */}
            <Card>
              <CardHeader>
                <CardTitle>Mijn Leads</CardTitle>
                <CardDescription>Alle leads die aan jou zijn toegewezen</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {isLoading ? (
                  <div className="flex min-h-[200px] items-center justify-center">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : !distributions?.length ? (
                  <div className="flex min-h-[200px] items-center justify-center">
                    <p className="text-sm text-muted-foreground">Nog geen leads ontvangen.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Datum</TableHead>
                        <TableHead>Naam</TableHead>
                        <TableHead>Postcode</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Creditering</TableHead>
                        <TableHead className="w-28" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {distributions.map((d) => {
                        const lead = d.leads as any;
                        const creditReq = creditRequests?.find((cr) => cr.distribution_id === d.id);
                        const daysSince = Math.floor((Date.now() - new Date(d.created_at).getTime()) / (1000 * 60 * 60 * 24));
                        const expired = daysSince >= 5;
                        const canCredit = !creditedDistributions.has(d.id) && !expired;
                        return (
                          <TableRow key={d.id}>
                            <TableCell className="text-sm">
                              {format(new Date(d.created_at), "dd MMM yyyy", { locale: nl })}
                            </TableCell>
                            <TableCell className="font-medium">{lead?.name ?? "—"}</TableCell>
                            <TableCell>{lead?.postcode ?? "—"}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="capitalize">
                                {lead?.product?.replace("_", " ") ?? "—"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {lead?.phone || lead?.email || "—"}
                            </TableCell>
                            <TableCell>
                              <Badge variant={d.delivery_status === "delivered" ? "default" : "secondary"}>
                                {deliveryStatusLabels[d.delivery_status] ?? d.delivery_status}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {creditReq ? (
                                <CreditStatusBadge status={creditReq.status} reason={creditReq.reason} reviewNotes={(creditReq as any).review_notes} />
                              ) : expired ? (
                                <Badge variant="default" className="gap-1 text-xs">
                                  <CheckCircle className="h-3 w-3" /> Geaccepteerd
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">{5 - daysSince}d resterend</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {canCredit && partnerId && (
                                <CreditRequestDialog distributionId={d.id} partnerId={partnerId} />
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="facturen" className="mt-4">
            {partnerId && <PartnerInvoicesTab partnerId={partnerId} />}
          </TabsContent>
        </Tabs>
      </main>
      <TeamleaderConfigDialog
        limitedMode
        open={Boolean(teamleaderProduct)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setTeamleaderProduct(null);
        }}
        product={teamleaderProduct}
      />
    </div>
  );
}

function PartnerInvoicesTab({ partnerId }: { partnerId: string }) {
  const [selectedInvoice, setSelectedInvoice] = useState<string | null>(null);

  const { data: invoices, isLoading } = useQuery({
    queryKey: ["portal-invoices", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("*")
        .eq("partner_id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("period_end", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: invoiceDistributions } = useQuery({
    queryKey: ["portal-invoice-distributions", partnerId, selectedInvoice],
    queryFn: async () => {
      const invoice = invoices?.find((i) => i.id === selectedInvoice);
      if (!invoice) return [];
      const { data, error } = await supabase
        .from("distributions")
        .select("*, leads(name, postcode, product, created_at)")
        .eq("partner_id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .gte("created_at", invoice.period_start)
        .lte("created_at", invoice.period_end + "T23:59:59")
        .eq("delivery_status", "delivered")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!selectedInvoice && !!invoices,
  });

  const statusLabels: Record<string, { label: string; variant: "default" | "secondary" | "destructive" }> = {
    draft: { label: "Concept", variant: "secondary" },
    sent: { label: "Verzonden", variant: "default" },
    paid: { label: "Betaald", variant: "default" },
    overdue: { label: "Te laat", variant: "destructive" },
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Receipt className="h-5 w-5" /> Mijn Facturen</CardTitle>
          <CardDescription>Overzicht van al je wekelijkse facturen</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !invoices?.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">Nog geen facturen beschikbaar.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Periode</TableHead>
                  <TableHead className="text-right">Leads</TableHead>
                  <TableHead className="text-right">Bedrag</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => {
                  const st = statusLabels[inv.status] ?? statusLabels.draft;
                  return (
                    <TableRow key={inv.id}>
                      <TableCell className="font-medium">
                        {format(new Date(inv.period_start), "dd MMM", { locale: nl })} – {format(new Date(inv.period_end), "dd MMM yyyy", { locale: nl })}
                      </TableCell>
                      <TableCell className="text-right">{inv.total_leads}</TableCell>
                      <TableCell className="text-right font-semibold">€{(inv.total_amount_cents / 100).toFixed(2)}</TableCell>
                      <TableCell>
                        <Badge variant={st.variant}>{st.label}</Badge>
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => setSelectedInvoice(inv.id)}>
                          <Eye className="h-3.5 w-3.5" /> Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Invoice detail dialog */}
      {selectedInvoice && invoices && (
        <Dialog open={!!selectedInvoice} onOpenChange={() => setSelectedInvoice(null)}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" /> Factuurdetails
              </DialogTitle>
            </DialogHeader>
            {(() => {
              const inv = invoices.find((i) => i.id === selectedInvoice);
              if (!inv) return null;
              return (
                <div className="space-y-4">
                  <Card className="bg-muted/30">
                    <CardContent className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
                      <div>
                        <p className="text-xs text-muted-foreground">Periode</p>
                        <p className="font-medium">{format(new Date(inv.period_start), "dd MMM", { locale: nl })} – {format(new Date(inv.period_end), "dd MMM yyyy", { locale: nl })}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Leads</p>
                        <p className="font-medium">{inv.total_leads}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Totaalbedrag</p>
                        <p className="text-xl font-bold text-primary">€{(inv.total_amount_cents / 100).toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Status</p>
                        <Badge variant={(statusLabels[inv.status] ?? statusLabels.draft).variant}>
                          {(statusLabels[inv.status] ?? statusLabels.draft).label}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>

                  <h3 className="text-sm font-medium text-muted-foreground">Gekoppelde leads</h3>
                  {!invoiceDistributions?.length ? (
                    <p className="text-sm text-muted-foreground">Geen leads gevonden voor deze periode.</p>
                  ) : (
                    <div className="max-h-[400px] overflow-y-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Datum</TableHead>
                            <TableHead>Naam</TableHead>
                            <TableHead>Postcode</TableHead>
                            <TableHead>Product</TableHead>
                            <TableHead className="text-right">Bedrag</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {invoiceDistributions.map((d) => {
                            const lead = d.leads as any;
                            return (
                              <TableRow key={d.id}>
                                <TableCell className="text-xs">{format(new Date(d.created_at), "dd MMM yyyy", { locale: nl })}</TableCell>
                                <TableCell className="font-medium">{lead?.name ?? "—"}</TableCell>
                                <TableCell>{lead?.postcode ?? "—"}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className="text-xs">
                                    {productLabels[lead?.product] || lead?.product || "—"}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right">€{(d.price_cents / 100).toFixed(2)}</TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              );
            })()}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function CreditStatusBadge({ status, reason, reviewNotes }: { status: string; reason: string; reviewNotes?: string | null }) {
  const config = statusConfig[status] ?? statusConfig.pending;
  const Icon = config.icon;
  return (
    <div className="flex flex-col gap-1">
      <Badge variant={config.variant} className="gap-1 w-fit whitespace-nowrap">
        <Icon className="h-3 w-3 shrink-0" />
        {config.label}
      </Badge>
      <span className="text-xs text-muted-foreground truncate max-w-[160px]">{reasonLabels[reason] ?? reason}</span>
      {reviewNotes && (
        <span className="text-xs text-muted-foreground italic truncate max-w-[220px]" title={reviewNotes}>
          {reviewNotes}
        </span>
      )}
    </div>
  );
}

function CreditRequestDialog({ distributionId, partnerId }: { distributionId: string; partnerId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      if (!reason) throw new Error("Selecteer een reden");
      const { error } = await supabase.from("credit_requests").insert(withAppNamespace({
        distribution_id: distributionId,
        partner_id: partnerId,
        reason: reason as any,
        notes: notes || null,
      }));
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal-credits", partnerId] });
      toast({ title: "Creditering aangevraagd" });
      setOpen(false);
      setReason("");
      setNotes("");
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5 text-xs">
          <AlertTriangle className="h-3 w-3" /> Crediteren
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Creditering Aanvragen</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <Label>Reden *</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Selecteer een reden..." /></SelectTrigger>
              <SelectContent>
                {Object.entries(reasonLabels).map(([key, label]) => (
                  <SelectItem key={key} value={key}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Toelichting (optioneel)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Extra informatie..."
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Annuleren</Button>
            <Button onClick={() => mutation.mutate()} disabled={mutation.isPending || !reason}>
              {mutation.isPending ? "Indienen..." : "Indienen"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
