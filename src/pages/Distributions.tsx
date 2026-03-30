import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Search, ChevronDown, ChevronRight, Mail, Globe, CheckCircle, XCircle, Download, RefreshCw, Loader2, Building2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import { downloadCSV } from "@/lib/utils";
import { usePaginatedQuery } from "@/hooks/usePaginatedQuery";
import type { Database } from "@/integrations/supabase/types";
import { useQuery } from "@tanstack/react-query";
import { EmailLogPreview } from "@/components/delivery/EmailLogPreview";
import { TeamleaderLogPreview } from "@/components/delivery/TeamleaderLogPreview";
import { DeliveryLogSummary } from "@/components/delivery/DeliveryLogSummary";
import { usePortalTestMode } from "@/hooks/usePortalTestMode";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type DeliveryStatus = Database["public"]["Enums"]["delivery_status"];

const statusMap: Record<DeliveryStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "In wacht", variant: "outline" },
  sent: { label: "Verstuurd", variant: "secondary" },
  delivered: { label: "Afgeleverd", variant: "default" },
  failed: { label: "Mislukt", variant: "destructive" },
};

export default function Distributions() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [retrying, setRetrying] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { testModeEnabled } = usePortalTestMode();

  const { data: distributions, count, page, setPage, totalPages, hasNext, hasPrev, pageSize, isLoading } = usePaginatedQuery({
    queryKey: ["distributions", search, statusFilter],
    queryFn: async ({ from, to }) => {
      let query = supabase
        .from("distributions")
        .select(`*, leads:lead_id (name, postcode, product, email), partners:partner_id (name)`, { count: "exact" })
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") query = query.eq("delivery_status", statusFilter as any);
      query = query.range(from, to);
      const { data, error, count: c } = await query;
      if (error) throw error;

      let filtered = data ?? [];
      if (search) {
        const s = search.toLowerCase();
        filtered = filtered.filter((d) => {
          const lead = d.leads as any;
          const partner = d.partners as any;
          return lead?.name?.toLowerCase().includes(s) || partner?.name?.toLowerCase().includes(s) || lead?.postcode?.includes(search);
        });
      }
      return { data: filtered, count: c ?? 0 };
    },
    pageSize: 25,
  });

  const { data: deliveryLogs } = useQuery({
    queryKey: ["delivery-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("delivery_logs")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const logsByDistribution = new Map<string, typeof deliveryLogs>();
  deliveryLogs?.forEach((log) => {
    const existing = logsByDistribution.get(log.distribution_id) ?? [];
    existing.push(log);
    logsByDistribution.set(log.distribution_id, existing);
  });

  const toggleRow = (id: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const retryMutation = useMutation({
    mutationFn: async (distributionId: string) => {
      setRetrying(distributionId);
      const { data, error } = await supabase.functions.invoke("retry-delivery", {
        body: { distribution_id: distributionId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["distributions"] });
      queryClient.invalidateQueries({ queryKey: ["delivery-logs"] });
      if (data?.skipped_test_mode) {
        toast({ title: "Testmodus actief", description: data.message });
      } else if (data?.skipped_partner_status) {
        toast({ title: "Partner ontvangt geen leads", description: data.message, variant: "destructive" });
      } else {
        toast({ title: "Retry gelukt", description: "De delivery is opnieuw verstuurd." });
      }
      setRetrying(null);
    },
    onError: (e) => {
      toast({ title: "Retry mislukt", description: e.message, variant: "destructive" });
      setRetrying(null);
    },
  });

  const handleExport = async () => {
    let query = supabase.from("distributions").select(`*, leads:lead_id (name, postcode, product), partners:partner_id (name)`).eq("app_namespace", APP_RECORD_NAMESPACE).order("created_at", { ascending: false });
    if (statusFilter !== "all") query = query.eq("delivery_status", statusFilter as any);
    const { data } = await query;
    if (data?.length) {
      downloadCSV(
        data.map((d) => ({
          Lead: (d.leads as any)?.name ?? "",
          Partner: (d.partners as any)?.name ?? "",
          Postcode: (d.leads as any)?.postcode ?? "",
          Prijs: `€${(d.price_cents / 100).toFixed(2)}`,
          Status: statusMap[d.delivery_status]?.label ?? d.delivery_status,
          Datum: format(new Date(d.created_at), "dd-MM-yyyy HH:mm"),
        })),
        `distributies-export-${format(new Date(), "yyyy-MM-dd")}.csv`
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Distributies</h1>
          <p className="text-muted-foreground">Overzicht van alle lead distributies naar partners</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleExport}>
          <Download className="mr-1 h-3.5 w-3.5" /> Export CSV
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Zoek op lead of partner..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle statussen</SelectItem>
            {Object.entries(statusMap).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !distributions.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">Nog geen distributies uitgevoerd.</p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>Lead</TableHead>
                    <TableHead>Partner</TableHead>
                    <TableHead>Postcode</TableHead>
                    <TableHead className="text-right">Prijs</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Delivery</TableHead>
                    <TableHead>Datum</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {distributions.map((d) => {
                    const lead = d.leads as any;
                    const partner = d.partners as any;
                    const status = statusMap[d.delivery_status];
                    const logs = logsByDistribution.get(d.id) ?? [];
                    const isExpanded = expandedRows.has(d.id);
                    const hasLogs = logs.length > 0;

                    return (
                      <Collapsible key={d.id} open={isExpanded} onOpenChange={() => toggleRow(d.id)} asChild>
                        <>
                          <TableRow className={hasLogs ? "cursor-pointer" : ""}>
                            <TableCell>
                              {hasLogs && (
                                <CollapsibleTrigger asChild>
                                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                                    {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                  </Button>
                                </CollapsibleTrigger>
                              )}
                            </TableCell>
                            <TableCell className="font-medium">{lead?.name || "—"}</TableCell>
                            <TableCell>{partner?.name || "—"}</TableCell>
                            <TableCell>{lead?.postcode || "—"}</TableCell>
                            <TableCell className="text-right">€{(d.price_cents / 100).toFixed(2)}</TableCell>
                            <TableCell><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                            <TableCell>
                              {hasLogs ? (
                                <div className="flex gap-1">
                                  {logs.map((log) => (
                                    <Badge key={log.id} variant={log.status === "success" ? "default" : "destructive"} className="gap-1 text-xs">
                                      {log.channel === "email" ? <Mail className="h-3 w-3" /> : log.channel === "teamleader" ? <Building2 className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                                      {log.status === "success" ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">Nog geen logs</span>
                              )}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-xs">{format(new Date(d.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                            <TableCell>
                              {d.delivery_status === "failed" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  disabled={retrying === d.id || testModeEnabled}
                                  onClick={(e) => { e.stopPropagation(); retryMutation.mutate(d.id); }}
                                  title="Opnieuw proberen"
                                >
                                  {retrying === d.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                          {hasLogs && (
                            <CollapsibleContent asChild>
                              <tr>
                                <td colSpan={9} className="bg-muted/30 px-6 py-3">
                                  <div className="space-y-2">
                                    <p className="text-xs font-medium text-muted-foreground">Delivery Logs</p>
                                    {logs.map((log) => (
                                      <div key={log.id} className="flex items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                                        <DeliveryLogSummary
                                          partnerName={partner?.name || "—"}
                                          channel={log.channel}
                                          status={log.status}
                                        />
                                        {log.status_code && <span className="text-xs text-muted-foreground">HTTP {log.status_code}</span>}
                                        {log.channel === "email" && log.target_url ? (
                                          <span className="text-xs text-muted-foreground">Naar: {log.target_url}</span>
                                        ) : null}
                                        {log.channel === "email" ? <EmailLogPreview responseBody={log.response_body} /> : null}
                                        {log.channel === "teamleader" ? <TeamleaderLogPreview responseBody={log.response_body} /> : null}
                                        <span className="truncate text-xs text-muted-foreground max-w-[200px]" title={log.target_url ?? ""}>→ {log.target_url || "—"}</span>
                                        {log.error_message && <span className="truncate text-xs text-destructive max-w-[250px]" title={log.error_message}>{log.error_message}</span>}
                                        <span className="ml-auto text-xs text-muted-foreground">{format(new Date(log.created_at), "dd-MM HH:mm:ss")}</span>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            </CollapsibleContent>
                          )}
                        </>
                      </Collapsible>
                    );
                  })}
                </TableBody>
              </Table>
              <PaginationControls page={page} totalPages={totalPages} hasNext={hasNext} hasPrev={hasPrev} onPageChange={setPage} count={count} pageSize={pageSize} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
