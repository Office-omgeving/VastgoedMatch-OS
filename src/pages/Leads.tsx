import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { AlertTriangle, CheckCircle2, Download, Loader2, Play, RefreshCcw, Search, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { usePortalTestMode } from "@/hooks/usePortalTestMode";
import { toast } from "@/hooks/use-toast";
import { AddLeadDialog } from "@/components/leads/AddLeadDialog";
import { CsvImportDialog } from "@/components/leads/CsvImportDialog";
import { DeleteLeadDialog } from "@/components/leads/DeleteLeadDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getLeadQualityScoreAccent, getLeadQualityStatusMeta, formatLeadQualityLineStatus, formatLeadQualityLineType } from "@/lib/lead-quality";
import { downloadCSV } from "@/lib/utils";
import { usePaginatedQuery } from "@/hooks/usePaginatedQuery";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type LeadRow = Database["public"]["Tables"]["leads"]["Row"];
type LeadStatus = Database["public"]["Enums"]["lead_status"];
type ProductType = Database["public"]["Enums"]["product_type"];
type DeliveryStatus = Database["public"]["Enums"]["delivery_status"];
type DeliveryLogStatus = Database["public"]["Enums"]["delivery_log_status"];
type LeadDistributionRow = Pick<Database["public"]["Tables"]["distributions"]["Row"], "id" | "lead_id" | "delivery_status" | "created_at"> & {
  partners: { name: string } | null;
};
type LeadDeliveryLogRow = Pick<Database["public"]["Tables"]["delivery_logs"]["Row"], "distribution_id" | "status" | "created_at">;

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

type PartnerDeliveryBadgeState = "success" | "error" | "pending";

function getPartnerDeliveryBadgeState(deliveryStatus: DeliveryStatus, latestLogStatus: DeliveryLogStatus | null): PartnerDeliveryBadgeState {
  if (latestLogStatus === "failed" || deliveryStatus === "failed") return "error";
  if (latestLogStatus === "delivered" || latestLogStatus === "sent" || deliveryStatus === "delivered" || deliveryStatus === "sent") return "success";
  return "pending";
}

function getPartnerDeliveryBadgeClasses(state: PartnerDeliveryBadgeState) {
  if (state === "success") return "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50";
  if (state === "error") return "border-red-200 bg-red-50 text-red-700 hover:bg-red-50";
  return "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-50";
}

export default function Leads() {
  const [activeTab, setActiveTab] = useState("overzicht");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [qualityFilter, setQualityFilter] = useState<string>("all");
  const [distributing, setDistributing] = useState<string | null>(null);
  const [screeningLeadId, setScreeningLeadId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { testModeEnabled } = usePortalTestMode();

  const { data: leads, count, page, setPage, totalPages, hasNext, hasPrev, pageSize, isLoading } = usePaginatedQuery({
    queryKey: ["leads", search, statusFilter, productFilter, qualityFilter],
    queryFn: async ({ from, to }) => {
      let query = supabase
        .from("leads")
        .select("*", { count: "exact" })
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });

      if (search) {
        query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%,postcode.ilike.%${search}%,phone.ilike.%${search}%`);
      }
      if (statusFilter !== "all") query = query.eq("status", statusFilter as LeadStatus);
      if (productFilter !== "all") query = query.eq("product", productFilter as ProductType);
      if (qualityFilter === "blocked") {
        query = query.eq("quality_block_distribution", true);
      } else if (qualityFilter !== "all") {
        query = query.eq("quality_status", qualityFilter);
      }

      query = query.range(from, to);
      const { data, error, count: c } = await query;
      if (error) throw error;
      return { data: (data ?? []) as LeadRow[], count: c ?? 0 };
    },
    pageSize: 25,
  });

  const { data: qualityStats } = useQuery({
    queryKey: ["lead-quality-stats"],
    queryFn: async () => {
      const statuses = ["pending", "passed", "review", "failed"] as const;
      const counts = await Promise.all(
        statuses.map(async (status) => {
          const { count } = await supabase
            .from("leads")
            .select("id", { count: "exact", head: true })
            .eq("app_namespace", APP_RECORD_NAMESPACE)
            .eq("quality_status", status);
          return [status, count ?? 0] as const;
        }),
      );

      const { count: blocked } = await supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("quality_block_distribution", true);

      return {
        blocked: blocked ?? 0,
        failed: counts.find(([status]) => status === "failed")?.[1] ?? 0,
        passed: counts.find(([status]) => status === "passed")?.[1] ?? 0,
        pending: counts.find(([status]) => status === "pending")?.[1] ?? 0,
        review: counts.find(([status]) => status === "review")?.[1] ?? 0,
      };
    },
  });

  const visibleLeadIds = useMemo(() => (leads ?? []).map((lead) => lead.id), [leads]);

  const { data: leadDistributions = [] } = useQuery({
    queryKey: ["lead-overview-distributions", visibleLeadIds],
    queryFn: async () => {
      if (!visibleLeadIds.length) return [];

      const { data, error } = await supabase
        .from("distributions")
        .select("id, lead_id, delivery_status, created_at, partners:partner_id (name)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .in("lead_id", visibleLeadIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as LeadDistributionRow[];
    },
    enabled: visibleLeadIds.length > 0,
  });

  const distributionIds = useMemo(() => leadDistributions.map((distribution) => distribution.id), [leadDistributions]);

  const { data: leadDeliveryLogs = [] } = useQuery({
    queryKey: ["lead-overview-delivery-logs", distributionIds],
    queryFn: async () => {
      if (!distributionIds.length) return [];

      const { data, error } = await supabase
        .from("delivery_logs")
        .select("distribution_id, status, created_at")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .in("distribution_id", distributionIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as LeadDeliveryLogRow[];
    },
    enabled: distributionIds.length > 0,
  });

  const latestDeliveryLogByDistributionId = useMemo(() => {
    return leadDeliveryLogs.reduce<Record<string, LeadDeliveryLogRow>>((acc, log) => {
      if (!acc[log.distribution_id]) {
        acc[log.distribution_id] = log;
      }
      return acc;
    }, {});
  }, [leadDeliveryLogs]);

  const partnerBadgesByLeadId = useMemo(() => {
    return leadDistributions.reduce<Record<string, Array<{ name: string; state: PartnerDeliveryBadgeState }>>>((acc, distribution) => {
      const partnerName = distribution.partners?.name;
      if (!partnerName) return acc;

      const latestLog = latestDeliveryLogByDistributionId[distribution.id];
      const state = getPartnerDeliveryBadgeState(distribution.delivery_status, latestLog?.status ?? null);

      if (!acc[distribution.lead_id]) {
        acc[distribution.lead_id] = [];
      }

      acc[distribution.lead_id].push({ name: partnerName, state });
      return acc;
    }, {});
  }, [leadDistributions, latestDeliveryLogByDistributionId]);

  const invalidateLeadQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    queryClient.invalidateQueries({ queryKey: ["lead-quality-stats"] });
  };

  const distributeMutation = useMutation({
    mutationFn: async ({ forceRetryRejected = false, leadId }: { forceRetryRejected?: boolean; leadId: string }) => {
      setDistributing(leadId);
      const { data, error } = await supabase.functions.invoke("distribute-lead", {
        body: { lead_id: leadId, force_retry_rejected: forceRetryRejected },
      });
      if (error) throw error;
      if (data?.error) {
        throw new Error(
          data.rejection_reason
            ? `${data.error}: ${data.rejection_reason}`
            : data.quality_summary
              ? `${data.error}: ${data.quality_summary}`
              : data.error,
        );
      }
      return data;
    },
    onSuccess: (data) => {
      invalidateLeadQueries();
      if (data?.skipped_test_mode) {
        toast({ title: "Testmodus actief", description: data.message });
      } else {
        toast({ title: "Lead verdeeld", description: `Verdeeld naar ${data.distributed} partner(s): ${data.partners?.join(", ")}` });
      }
      setDistributing(null);
    },
    onError: (error) => {
      toast({ title: "Distributie mislukt", description: error.message, variant: "destructive" });
      setDistributing(null);
    },
  });

  const distributeAll = useMutation({
    mutationFn: async () => {
      const { data: newLeads } = await supabase.from("leads").select("id").eq("app_namespace", APP_RECORD_NAMESPACE).eq("status", "new");
      const results = [];
      for (const lead of newLeads ?? []) {
        const { data, error } = await supabase.functions.invoke("distribute-lead", {
          body: { lead_id: lead.id },
        });
        results.push({ ...(data ?? {}), error: error?.message });
      }
      return results;
    },
    onSuccess: (results) => {
      invalidateLeadQueries();
      if (results.every((result) => result?.skipped_test_mode)) {
        toast({ title: "Testmodus actief", description: "Bulk distributie is overgeslagen; er werd niets naar klanten verstuurd." });
        return;
      }
      const success = results.filter((result) => result.distributed > 0).length;
      toast({ title: "Bulk distributie klaar", description: `${success} van ${results.length} leads verdeeld.` });
    },
    onError: (error) => {
      toast({ title: "Bulk distributie mislukt", description: error.message, variant: "destructive" });
    },
  });

  const screenLeadMutation = useMutation({
    mutationFn: async (leadId: string) => {
      setScreeningLeadId(leadId);
      const { data, error } = await supabase.functions.invoke("screen-lead-quality", {
        body: { action: "screen", lead_id: leadId, triggered_by: user?.id ?? null },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      invalidateLeadQueries();
      toast({ title: "Lead gescreend" });
      setScreeningLeadId(null);
    },
    onError: (error) => {
      toast({ title: "Screening mislukt", description: error.message, variant: "destructive" });
      setScreeningLeadId(null);
    },
  });

  const screenVisibleMutation = useMutation({
    mutationFn: async () => {
      for (const lead of leads ?? []) {
        const { data, error } = await supabase.functions.invoke("screen-lead-quality", {
          body: { action: "screen", lead_id: lead.id, triggered_by: user?.id ?? null },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      }
    },
    onSuccess: () => {
      invalidateLeadQueries();
      toast({ title: "Zichtbare leads opnieuw gescreend" });
    },
    onError: (error) => {
      toast({ title: "Bulk screening mislukt", description: error.message, variant: "destructive" });
    },
  });

  const handleExport = async () => {
    let query = supabase.from("leads").select("*").eq("app_namespace", APP_RECORD_NAMESPACE).order("created_at", { ascending: false });
    if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%,postcode.ilike.%${search}%,phone.ilike.%${search}%`);
    if (statusFilter !== "all") query = query.eq("status", statusFilter as LeadStatus);
    if (productFilter !== "all") query = query.eq("product", productFilter as ProductType);
    if (qualityFilter === "blocked") query = query.eq("quality_block_distribution", true);
    if (qualityFilter !== "all" && qualityFilter !== "blocked") query = query.eq("quality_status", qualityFilter);

    const { data } = await query;
    if (!data?.length) return;

    downloadCSV(
      data.map((lead) => ({
        Naam: lead.name,
        Email: lead.email ?? "",
        Telefoon: lead.phone ?? "",
        Postcode: lead.postcode,
        Product: productLabels[lead.product] ?? lead.product,
        Status: statusMap[lead.status]?.label ?? lead.status,
        Afwijsreden: lead.rejection_reason ?? "",
        Kwaliteit: getLeadQualityStatusMeta(lead.quality_status).label,
        Score: lead.quality_score,
        Nummercheck: lead.quality_summary ?? "",
        Datum: format(new Date(lead.created_at), "dd-MM-yyyy HH:mm"),
      })),
      `leads-export-${format(new Date(), "yyyy-MM-dd")}.csv`,
    );
  };

  const renderLeadRows = () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Naam</TableHead>
          <TableHead>Product</TableHead>
          <TableHead>Klanten</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Kwaliteit</TableHead>
          <TableHead>Datum</TableHead>
          <TableHead className="w-20 text-right">Acties</TableHead>
        </TableRow>
      </TableHeader>
        <TableBody>
        {leads.map((lead) => {
          const status = statusMap[lead.status];
          const quality = getLeadQualityStatusMeta(lead.quality_status);
          const partnerBadges = partnerBadgesByLeadId[lead.id] ?? [];
          const rejectionReason = lead.rejection_reason
            ?? (lead.status === "rejected"
              ? "Afwijsreden ontbreekt op deze oudere lead. Probeer opnieuw te verdelen nadat de live router is bijgewerkt."
              : null);

          return (
            <TableRow key={lead.id} className="cursor-pointer" onClick={() => navigate(`/leads/${lead.id}`)}>
              <TableCell className="font-medium">{lead.name}</TableCell>
              <TableCell><Badge variant="outline">{productLabels[lead.product]}</Badge></TableCell>
              <TableCell>
                {partnerBadges.length ? (
                  <div className="flex flex-wrap gap-2">
                    {partnerBadges.map((partnerBadge, index) => (
                      <Badge
                        key={`${lead.id}-${partnerBadge.name}-${index}`}
                        variant="outline"
                        className={getPartnerDeliveryBadgeClasses(partnerBadge.state)}
                      >
                        {partnerBadge.name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">Nog niet verstuurd</span>
                )}
              </TableCell>
              <TableCell>
                <div className="space-y-1">
                  <Badge variant={status.variant}>{status.label}</Badge>
                  {lead.status === "rejected" && rejectionReason ? (
                    <div className="max-w-[240px] text-xs text-destructive">
                      {rejectionReason}
                    </div>
                  ) : null}
                </div>
              </TableCell>
              <TableCell>
                <div className="space-y-1">
                  <Badge variant={quality.variant}>{quality.label}</Badge>
                  <div className={`text-xs font-medium ${getLeadQualityScoreAccent(lead.quality_score)}`}>
                    Score {lead.quality_score}
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{format(new Date(lead.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1">
                  {(lead.status === "new" || lead.status === "rejected") && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={distributing === lead.id || testModeEnabled}
                      onClick={(event) => {
                        event.stopPropagation();
                        distributeMutation.mutate({
                          leadId: lead.id,
                          forceRetryRejected: lead.status === "rejected",
                        });
                      }}
                    >
                      {distributing === lead.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    </Button>
                  )}
                  <DeleteLeadDialog leadId={lead.id} leadName={lead.name} />
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );

  const renderQualityRows = () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Lead</TableHead>
          <TableHead>Product</TableHead>
          <TableHead>Telefoon</TableHead>
          <TableHead>Score</TableHead>
          <TableHead>Kwaliteit</TableHead>
          <TableHead>Nummercheck</TableHead>
          <TableHead>Laatste check</TableHead>
          <TableHead>Distributie</TableHead>
          <TableHead className="w-28 text-right">Acties</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {leads.map((lead) => {
          const quality = getLeadQualityStatusMeta(lead.quality_status);
          const isScreening = screeningLeadId === lead.id;

          return (
            <TableRow key={lead.id} className="cursor-pointer" onClick={() => navigate(`/leads/${lead.id}`)}>
              <TableCell>
                <div className="font-medium">{lead.name}</div>
                <div className="text-xs text-muted-foreground">{lead.email || "Geen e-mail"}</div>
              </TableCell>
              <TableCell><Badge variant="outline">{productLabels[lead.product]}</Badge></TableCell>
              <TableCell className="text-sm text-muted-foreground">{lead.phone || "Geen nummer"}</TableCell>
              <TableCell>
                <div className={`text-lg font-semibold ${getLeadQualityScoreAccent(lead.quality_score)}`}>
                  {lead.quality_score}
                </div>
              </TableCell>
              <TableCell>
                <div className="space-y-1">
                  <Badge variant={quality.variant}>{quality.label}</Badge>
                  {lead.quality_manual_override && (
                    <Badge variant="outline" className="text-[10px]">Override</Badge>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <div className="text-sm">{lead.quality_summary || formatLeadQualityLineStatus(lead.quality_phone_line_status)}</div>
                <div className="text-xs text-muted-foreground">
                  {lead.quality_phone_line_type ? formatLeadQualityLineType(lead.quality_phone_line_type) : "Formaatcheck + OpenAI"}
                </div>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {lead.quality_checked_at ? format(new Date(lead.quality_checked_at), "dd-MM-yyyy HH:mm") : "Nog niet gescreend"}
              </TableCell>
              <TableCell>
                {lead.quality_block_distribution ? (
                  <Badge variant="destructive" className="gap-1">
                    <ShieldAlert className="h-3 w-3" /> Geblokkeerd
                  </Badge>
                ) : (
                  <Badge variant="default" className="gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Vrijgegeven
                  </Badge>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={isScreening}
                  onClick={(event) => {
                    event.stopPropagation();
                    screenLeadMutation.mutate(lead.id);
                  }}
                >
                  {isScreening ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}
                  Screen
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
          <p className="text-muted-foreground">Beheer binnenkomende leads en controleer welke veilig naar klanten mogen.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="mr-1 h-3.5 w-3.5" /> Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => distributeAll.mutate()}
            disabled={distributeAll.isPending || testModeEnabled}
          >
            {distributeAll.isPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1 h-3.5 w-3.5" />}
            {testModeEnabled ? "Testmodus actief" : "Alle nieuwe verdelen"}
          </Button>
          <CsvImportDialog />
          <AddLeadDialog />
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          setActiveTab(value);
          if (value === "overzicht") setQualityFilter("all");
          setPage(0);
        }}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="overzicht">Overzicht</TabsTrigger>
          <TabsTrigger value="kwaliteit">Lead kwaliteit</TabsTrigger>
        </TabsList>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Zoek op naam, email of telefoon..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value); setPage(0); }}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Lead status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle statussen</SelectItem>
              {Object.entries(statusMap).map(([key, value]) => (
                <SelectItem key={key} value={key}>{value.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={productFilter} onValueChange={(value) => { setProductFilter(value); setPage(0); }}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Product" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle producten</SelectItem>
              {Object.entries(productLabels).map(([key, value]) => (
                <SelectItem key={key} value={key}>{value}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {activeTab === "kwaliteit" && (
            <>
              <Select value={qualityFilter} onValueChange={(value) => { setQualityFilter(value); setPage(0); }}>
                <SelectTrigger className="w-[180px]"><SelectValue placeholder="Kwaliteit" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle checks</SelectItem>
                  <SelectItem value="pending">Nog te screenen</SelectItem>
                  <SelectItem value="review">Review nodig</SelectItem>
                  <SelectItem value="failed">Geblokkeerd</SelectItem>
                  <SelectItem value="passed">Goedgekeurd</SelectItem>
                  <SelectItem value="blocked">Alle blokkerende</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                disabled={screenVisibleMutation.isPending || !leads?.length}
                onClick={() => screenVisibleMutation.mutate()}
              >
                {screenVisibleMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}
                Zichtbare leads screenen
              </Button>
            </>
          )}
        </div>

        <TabsContent value="overzicht" className="space-y-4">
          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="flex min-h-[200px] items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : !leads.length ? (
                <div className="flex min-h-[200px] items-center justify-center">
                  <p className="text-sm text-muted-foreground">
                    {count > 0 ? "Geen leads gevonden met deze filters." : "Nog geen leads ontvangen."}
                  </p>
                </div>
              ) : (
                <>
                  {renderLeadRows()}
                  <PaginationControls page={page} totalPages={totalPages} hasNext={hasNext} hasPrev={hasPrev} onPageChange={setPage} count={count} pageSize={pageSize} />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="kwaliteit" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Nog te screenen</CardTitle>
              </CardHeader>
              <CardContent><div className="text-2xl font-semibold">{qualityStats?.pending ?? 0}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Review nodig</CardTitle>
              </CardHeader>
              <CardContent><div className="text-2xl font-semibold text-amber-600">{qualityStats?.review ?? 0}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Geblokkeerd</CardTitle>
              </CardHeader>
              <CardContent><div className="text-2xl font-semibold text-destructive">{qualityStats?.failed ?? 0}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Vrijgegeven</CardTitle>
              </CardHeader>
              <CardContent><div className="text-2xl font-semibold text-primary">{qualityStats?.passed ?? 0}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Blokkerend totaal</CardTitle>
              </CardHeader>
              <CardContent><div className="text-2xl font-semibold">{qualityStats?.blocked ?? 0}</div></CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Lead screening</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-0">
              {isLoading ? (
                <div className="flex min-h-[200px] items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : !leads.length ? (
                <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 px-6 text-center">
                  <AlertTriangle className="h-6 w-6 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Geen leads gevonden voor deze kwaliteitsfilters.</p>
                </div>
              ) : (
                <>
                  {renderQualityRows()}
                  <PaginationControls page={page} totalPages={totalPages} hasNext={hasNext} hasPrev={hasPrev} onPageChange={setPage} count={count} pageSize={pageSize} />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
