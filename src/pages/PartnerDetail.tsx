import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Mail, Phone, User, Copy, Key, Globe, Building2, Eye } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EditPartnerDialog } from "@/components/partners/EditPartnerDialog";
import { DeletePartnerDialog } from "@/components/partners/DeletePartnerDialog";
import { PartnerRegions } from "@/components/partners/PartnerRegions";
import { PartnerProducts } from "@/components/partners/PartnerProducts";
import { PartnerStatusToggle } from "@/components/partners/PartnerStatusToggle";
import { PartnerPerformance } from "@/components/partners/PartnerPerformance";
import {
  buildPartnerFormContacts,
  isPartnerContactsFeatureMissing,
  normalizePartnerContacts,
  type PartnerWithContacts,
} from "@/components/partners/partnerContactUtils";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import type { Database } from "@/integrations/supabase/types";

type PartnerDistribution = Database["public"]["Tables"]["distributions"]["Row"] & {
  leads: Pick<
    Database["public"]["Tables"]["leads"]["Row"],
    "id" | "name" | "email" | "phone" | "postcode" | "product" | "created_at"
  > | null;
};

type DeliveryLog = Database["public"]["Tables"]["delivery_logs"]["Row"];

const deliveryStatusMap: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  pending: { label: "In wacht", variant: "outline" },
  sent: { label: "Verstuurd", variant: "secondary" },
  delivered: { label: "Afgeleverd", variant: "default" },
  failed: { label: "Mislukt", variant: "destructive" },
};

function DeliveryChannelIcon({ channel }: { channel: string }) {
  if (channel === "email") return <Mail className="h-3 w-3" />;
  if (channel === "teamleader") return <Building2 className="h-3 w-3" />;
  return <Globe className="h-3 w-3" />;
}

export default function PartnerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: partner, isLoading } = useQuery({
    queryKey: ["partner", id],
    queryFn: async () => {
      const withContactsQuery = await supabase
        .from("partners")
        .select("*, partner_contacts(*)")
        .eq("id", id!)
        .single();

      if (!withContactsQuery.error) {
        return withContactsQuery.data as PartnerWithContacts;
      }

      if (!isPartnerContactsFeatureMissing(withContactsQuery.error)) {
        throw withContactsQuery.error;
      }

      const fallbackQuery = await supabase
        .from("partners")
        .select("*")
        .eq("id", id!)
        .single();

      if (fallbackQuery.error) throw fallbackQuery.error;
      return fallbackQuery.data as PartnerWithContacts;
    },
    enabled: !!id,
  });

  const { data: partnerDistributions, isLoading: isLoadingDistributions } = useQuery({
    queryKey: ["partner-distributions", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select("*, leads:lead_id (id, name, email, phone, postcode, product, created_at)")
        .eq("partner_id", id!)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as PartnerDistribution[];
    },
    enabled: !!id,
  });

  const { data: partnerDeliveryLogs, isLoading: isLoadingDeliveryLogs } = useQuery({
    queryKey: ["partner-delivery-logs", id, partnerDistributions?.map((distribution) => distribution.id).join(",")],
    queryFn: async () => {
      const distributionIds = partnerDistributions?.map((distribution) => distribution.id) ?? [];
      if (!distributionIds.length) return [];

      const { data, error } = await supabase
        .from("delivery_logs")
        .select("*")
        .in("distribution_id", distributionIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as DeliveryLog[];
    },
    enabled: !!partnerDistributions?.length,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => navigate("/partners")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Terug
        </Button>
        <p className="text-muted-foreground">Partner niet gevonden.</p>
      </div>
    );
  }

  const contacts = normalizePartnerContacts(buildPartnerFormContacts(partner));
  const totalPartnerLeads = partnerDistributions?.length ?? 0;
  const deliveredPartnerLeads = partnerDistributions?.filter((distribution) => distribution.delivery_status === "delivered").length ?? 0;
  const failedPartnerLeads = partnerDistributions?.filter((distribution) => distribution.delivery_status === "failed").length ?? 0;
  const pendingPartnerLeads = totalPartnerLeads - deliveredPartnerLeads - failedPartnerLeads;
  const partnerLogsByDistribution = (partnerDeliveryLogs ?? []).reduce<Record<string, DeliveryLog[]>>((acc, log) => {
    if (!acc[log.distribution_id]) {
      acc[log.distribution_id] = [];
    }
    acc[log.distribution_id].push(log);
    return acc;
  }, {});
  const latestSuccessfulDeliveryAt = (partnerDeliveryLogs ?? [])
    .find((log) => log.status === "success")
    ?.created_at;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/partners")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{partner.name}</h1>
            <p className="text-sm text-muted-foreground">Beheer sectoren, regio's en instellingen</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <PartnerStatusToggle partnerId={partner.id} currentStatus={partner.status} />
          <EditPartnerDialog partner={partner} />
          <DeletePartnerDialog partnerId={partner.id} partnerName={partner.name} redirectAfter />
        </div>
      </div>

      {/* Contact info */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <User className="h-4 w-4" /> Contactgegevens
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-4 md:grid-cols-2">
            {contacts.length > 0 ? contacts.map((contact, index) => (
              <div key={`${contact.email}-${contact.phone}-${index}`} className="space-y-2 rounded-lg border p-4">
                <p className="font-medium">
                  {contact.name || `Contactpersoon ${index + 1}`}
                  {index === 0 ? " (hoofdcontact)" : ""}
                </p>
                {contact.email && (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Mail className="h-3 w-3" /> {contact.email}
                  </p>
                )}
                {contact.phone && (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Phone className="h-3 w-3" /> {contact.phone}
                  </p>
                )}
                {!contact.email && !contact.phone && (
                  <p className="text-muted-foreground">Geen extra contactgegevens</p>
                )}
              </div>
            )) : (
              <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
                Geen contactpersonen toegevoegd.
              </div>
            )}
          </div>

          {partner.notes && (
            <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
              {partner.notes}
            </div>
          )}
        </CardContent>
      </Card>

      {/* CRM Webhook */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Key className="h-4 w-4" /> CRM Webhook Koppeling
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label className="text-xs text-muted-foreground">Webhook URL</Label>
            <div className="flex items-center gap-2 mt-1">
              <Input
                readOnly
                value={`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/crm-lead-lost`}
                className="font-mono text-xs"
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={() => {
                  navigator.clipboard.writeText(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/crm-lead-lost`);
                  toast({ title: "URL gekopieerd" });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">API Key (header: <code className="text-xs">x-crm-api-key</code>)</Label>
            <div className="flex items-center gap-2 mt-1">
              <Input
                readOnly
                value={partner.crm_api_key ?? "—"}
                className="font-mono text-xs"
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={() => {
                  navigator.clipboard.writeText(partner.crm_api_key ?? "");
                  toast({ title: "API key gekopieerd" });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Stuur een POST met header <code>x-crm-api-key</code> en body: <code>{`{"email":"...", "status":"lost"}`}</code>
          </p>
        </CardContent>
      </Card>

      {/* Performance metrics */}
      <PartnerPerformance partnerId={partner.id} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Leadhistoriek partner</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Totaal doorgestuurd</p>
              <p className="mt-1 text-2xl font-semibold">{totalPartnerLeads}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Succesvol afgeleverd</p>
              <p className="mt-1 text-2xl font-semibold text-primary">{deliveredPartnerLeads}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Mislukte leveringen</p>
              <p className="mt-1 text-2xl font-semibold text-destructive">{failedPartnerLeads}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Laatste succesvolle levering</p>
              <p className="mt-1 text-sm font-medium">
                {latestSuccessfulDeliveryAt
                  ? format(new Date(latestSuccessfulDeliveryAt), "dd MMM yyyy HH:mm", { locale: nl })
                  : "Nog geen succeslog"}
              </p>
              {pendingPartnerLeads > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">{pendingPartnerLeads} nog in verwerking</p>
              )}
            </div>
          </div>

          {isLoadingDistributions || isLoadingDeliveryLogs ? (
            <div className="flex min-h-[180px] items-center justify-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !partnerDistributions?.length ? (
            <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
              Er zijn nog geen leads naar deze partner doorgestuurd.
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lead</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Postcode</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Levering</TableHead>
                    <TableHead>Datum</TableHead>
                    <TableHead className="w-[96px] text-right">Actie</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {partnerDistributions.map((distribution) => {
                    const lead = distribution.leads;
                    const deliveryStatus = deliveryStatusMap[distribution.delivery_status] ?? deliveryStatusMap.pending;
                    const latestLog = partnerLogsByDistribution[distribution.id]?.[0];

                    return (
                      <TableRow key={distribution.id}>
                        <TableCell>
                          <div className="font-medium">{lead?.name ?? "Onbekende lead"}</div>
                          <div className="text-xs text-muted-foreground">
                            #{distribution.id.slice(0, 8)}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {lead?.phone || lead?.email || "—"}
                        </TableCell>
                        <TableCell>{lead?.postcode ?? "—"}</TableCell>
                        <TableCell className="capitalize">
                          {lead?.product ? lead.product.replaceAll("_", " ") : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={deliveryStatus.variant}>{deliveryStatus.label}</Badge>
                        </TableCell>
                        <TableCell>
                          {latestLog ? (
                            <div className="space-y-1">
                              <Badge variant="outline" className="gap-1 text-xs">
                                <DeliveryChannelIcon channel={latestLog.channel} />
                                {latestLog.channel}
                              </Badge>
                              <div className="text-xs text-muted-foreground">
                                {latestLog.status === "success" ? "Goed aangekomen" : "Mislukt"}
                                {latestLog.status_code ? ` · HTTP ${latestLog.status_code}` : ""}
                              </div>
                              {latestLog.error_message && (
                                <div className="max-w-[220px] truncate text-xs text-destructive">
                                  {latestLog.error_message}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Nog geen delivery log</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(distribution.created_at), "dd MMM yyyy HH:mm", { locale: nl })}
                        </TableCell>
                        <TableCell className="text-right">
                          {lead?.id ? (
                            <Button variant="ghost" size="sm" onClick={() => navigate(`/leads/${lead.id}`)}>
                              <Eye className="mr-2 h-4 w-4" />
                              Open
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs: Sectors first (main), then regions */}
      <Tabs defaultValue="sectors">
        <TabsList>
          <TabsTrigger value="sectors">Sectoren</TabsTrigger>
          <TabsTrigger value="regions">Regio's</TabsTrigger>
        </TabsList>
        <TabsContent value="sectors" className="mt-4">
          <PartnerProducts partnerId={partner.id} contacts={contacts} />
        </TabsContent>
        <TabsContent value="regions" className="mt-4">
          <PartnerRegions partnerId={partner.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
