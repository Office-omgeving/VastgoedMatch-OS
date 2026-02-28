import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Mail, Globe, CheckCircle, XCircle, User, MapPin, Phone, AtSign, Tag, ThumbsUp, ThumbsDown, ShieldCheck, ShieldAlert } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import type { Database } from "@/integrations/supabase/types";

type LeadStatus = Database["public"]["Enums"]["lead_status"];
type ProductType = Database["public"]["Enums"]["product_type"];

const statusMap: Record<LeadStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  new: { label: "Nieuw", variant: "default" },
  distributed: { label: "Verdeeld", variant: "secondary" },
  rejected: { label: "Afgewezen", variant: "destructive" },
  duplicate: { label: "Duplicaat", variant: "outline" },
  blacklisted: { label: "Blacklisted", variant: "destructive" },
};

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const deliveryStatusMap: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "In wacht", variant: "outline" },
  sent: { label: "Verstuurd", variant: "secondary" },
  delivered: { label: "Afgeleverd", variant: "default" },
  failed: { label: "Mislukt", variant: "destructive" },
};

export default function LeadDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: lead, isLoading } = useQuery({
    queryKey: ["lead", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").eq("id", id!).single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: distributions } = useQuery({
    queryKey: ["lead-distributions", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select("*, partners:partner_id (name)")
        .eq("lead_id", id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: deliveryLogs } = useQuery({
    queryKey: ["lead-delivery-logs", id],
    queryFn: async () => {
      const distIds = distributions?.map((d) => d.id) ?? [];
      if (!distIds.length) return [];
      const { data, error } = await supabase
        .from("delivery_logs")
        .select("*")
        .in("distribution_id", distIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!distributions?.length,
  });

  const { data: creditRequests } = useQuery({
    queryKey: ["lead-credits", id],
    queryFn: async () => {
      const distIds = distributions?.map((d) => d.id) ?? [];
      if (!distIds.length) return [];
      const { data, error } = await supabase
        .from("credit_requests")
        .select("*, partners:partner_id (name)")
        .in("distribution_id", distIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!distributions?.length,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => navigate("/leads")}><ArrowLeft className="mr-2 h-4 w-4" /> Terug</Button>
        <p className="text-muted-foreground">Lead niet gevonden.</p>
      </div>
    );
  }

  const status = statusMap[lead.status];
  const housingData = lead.housing_data as Record<string, unknown> | null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/leads")}><ArrowLeft className="mr-2 h-4 w-4" /> Terug</Button>
        <h1 className="text-2xl font-bold tracking-tight">{lead.name}</h1>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Contactgegevens</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2 text-sm"><User className="h-4 w-4 text-muted-foreground" /> {lead.name}</div>
            <div className="flex items-center gap-2 text-sm"><AtSign className="h-4 w-4 text-muted-foreground" /> {lead.email || "—"}</div>
            <div className="flex items-center gap-2 text-sm"><Phone className="h-4 w-4 text-muted-foreground" /> {lead.phone || "—"}</div>
            <div className="flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-muted-foreground" /> {lead.postcode}</div>
            <div className="flex items-center gap-2 text-sm"><Tag className="h-4 w-4 text-muted-foreground" /> {productLabels[lead.product]}</div>
            {lead.campaign_source && <div className="text-sm text-muted-foreground">Bron: {lead.campaign_source}</div>}
            <div className="text-xs text-muted-foreground">Aangemaakt: {format(new Date(lead.created_at), "dd-MM-yyyy HH:mm")}</div>
          </CardContent>
        </Card>

        {/* GDPR Consent Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              {(lead as any).consent_given ? (
                <ShieldCheck className="h-4 w-4 text-primary" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-destructive" />
              )}
              GDPR Toestemming
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Status</span>
              <Badge variant={(lead as any).consent_given ? "default" : "destructive"}>
                {(lead as any).consent_given ? "Toestemming gegeven" : "Geen toestemming"}
              </Badge>
            </div>
            {(lead as any).consent_source && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Bron</span>
                <span className="font-medium capitalize">{(lead as any).consent_source}</span>
              </div>
            )}
            {(lead as any).legal_basis && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Juridische grondslag</span>
                <span className="font-medium">{(lead as any).legal_basis === "explicit_consent" ? "Expliciete toestemming" : (lead as any).legal_basis === "legitimate_interest" ? "Gerechtvaardigd belang" : (lead as any).legal_basis}</span>
              </div>
            )}
            {(lead as any).consent_at && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Datum</span>
                <span className="font-medium">{format(new Date((lead as any).consent_at), "dd-MM-yyyy HH:mm")}</span>
              </div>
            )}
            {(lead as any).consent_ip && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">IP-adres</span>
                <span className="font-mono text-xs">{(lead as any).consent_ip}</span>
              </div>
            )}
            {(lead as any).consent_text && (
              <div className="mt-2 rounded-md bg-muted/50 p-2">
                <p className="text-xs text-muted-foreground italic">"{(lead as any).consent_text}"</p>
              </div>
            )}
          </CardContent>
        </Card>

        {housingData && Object.keys(housingData).length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-base">Woninggegevens</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Object.entries(housingData).map(([key, val]) => (
                  <div key={key} className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{key}</span>
                    <span className="font-medium">{String(val)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Distributions */}
      <Card>
        <CardHeader><CardTitle className="text-base">Distributies ({distributions?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="p-0">
          {!distributions?.length ? (
            <p className="p-4 text-sm text-muted-foreground">Nog geen distributies.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  <TableHead className="text-right">Prijs</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Datum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {distributions.map((d) => {
                  const ds = deliveryStatusMap[d.delivery_status];
                  return (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{(d.partners as any)?.name ?? "—"}</TableCell>
                      <TableCell className="text-right">€{(d.price_cents / 100).toFixed(2)}</TableCell>
                      <TableCell><Badge variant={ds.variant}>{ds.label}</Badge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{format(new Date(d.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Delivery Logs */}
      {deliveryLogs && deliveryLogs.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Delivery Logs ({deliveryLogs.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {deliveryLogs.map((log) => (
              <div key={log.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
                <Badge variant="outline" className="gap-1 text-xs">
                  {log.channel === "email" ? <Mail className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                  {log.channel}
                </Badge>
                <Badge variant={log.status === "success" ? "default" : "destructive"} className="text-xs">
                  {log.status === "success" ? <CheckCircle className="mr-1 h-3 w-3" /> : <XCircle className="mr-1 h-3 w-3" />}
                  {log.status === "success" ? "Succes" : "Mislukt"}
                </Badge>
                {log.status_code && <span className="text-xs text-muted-foreground">HTTP {log.status_code}</span>}
                {log.error_message && <span className="truncate text-xs text-destructive max-w-[300px]">{log.error_message}</span>}
                <span className="ml-auto text-xs text-muted-foreground">{format(new Date(log.created_at), "dd-MM HH:mm:ss")}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Credit Requests */}
      {creditRequests && creditRequests.length > 0 && (
        <CreditRequestsSection creditRequests={creditRequests} />
      )}
    </div>
  );
}

const reasonLabels: Record<string, string> = {
  geen_koopintentie: "Geen koopintentie",
  project_meer_dan_1_jaar: "Project > 1 jaar",
  niet_aan_lijn_gekregen: "Niet aan lijn gekregen",
  dubbele_lead: "Dubbele lead",
};

function CreditRequestsSection({ creditRequests }: { creditRequests: any[] }) {
  const queryClient = useQueryClient();
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status: string; notes: string }) => {
      const { error } = await supabase
        .from("credit_requests")
        .update({ 
          status, 
          reviewed_at: new Date().toISOString(),
          review_notes: notes || null,
        } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-credits"] });
      toast({ title: "Creditering beoordeeld" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Credit Requests ({creditRequests.length})</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Partner</TableHead>
              <TableHead>Reden</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Beoordeling</TableHead>
              <TableHead>Datum</TableHead>
              <TableHead className="w-40" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {creditRequests.map((cr) => (
              <TableRow key={cr.id}>
                <TableCell>{(cr.partners as any)?.name ?? "—"}</TableCell>
                <TableCell className="text-sm">{reasonLabels[cr.reason] ?? cr.reason}</TableCell>
                <TableCell>
                  <Badge variant={cr.status === "approved" ? "default" : cr.status === "rejected" ? "destructive" : "outline"}>
                    {cr.status === "approved" ? "Goedgekeurd" : cr.status === "rejected" ? "Afgewezen" : "In behandeling"}
                  </Badge>
                </TableCell>
                <TableCell>
                  {(cr as any).review_notes ? (
                    <span className="text-xs text-muted-foreground italic max-w-[250px] block truncate" title={(cr as any).review_notes}>
                      {(cr as any).review_notes}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{format(new Date(cr.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                <TableCell>
                  {cr.status === "pending" && (
                    <div className="flex flex-col gap-1.5">
                      <Textarea
                        placeholder="Reden van beoordeling..."
                        value={reviewNotes[cr.id] ?? ""}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [cr.id]: e.target.value }))}
                        className="text-xs h-16 min-h-0"
                      />
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1"
                          onClick={() => reviewMutation.mutate({ id: cr.id, status: "approved", notes: reviewNotes[cr.id] ?? "" })}
                          disabled={reviewMutation.isPending}
                        >
                          <ThumbsUp className="h-3 w-3" /> Goedkeuren
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-7 text-xs gap-1"
                          onClick={() => {
                            if (!reviewNotes[cr.id]?.trim()) {
                              toast({ title: "Vul een reden in", description: "Bij afwijzen is een toelichting verplicht.", variant: "destructive" });
                              return;
                            }
                            reviewMutation.mutate({ id: cr.id, status: "rejected", notes: reviewNotes[cr.id] });
                          }}
                          disabled={reviewMutation.isPending}
                        >
                          <ThumbsDown className="h-3 w-3" /> Afwijzen
                        </Button>
                      </div>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
