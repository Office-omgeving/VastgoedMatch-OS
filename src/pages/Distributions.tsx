import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Search, ChevronDown, ChevronRight, Mail, Globe, CheckCircle, XCircle } from "lucide-react";
import { format } from "date-fns";
import type { Database } from "@/integrations/supabase/types";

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

  const { data: distributions, isLoading } = useQuery({
    queryKey: ["distributions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select(`
          *,
          leads:lead_id (name, postcode, product, email),
          partners:partner_id (name)
        `)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: deliveryLogs } = useQuery({
    queryKey: ["delivery-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("delivery_logs")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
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
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filtered = distributions?.filter((d) => {
    const lead = d.leads as any;
    const partner = d.partners as any;
    const matchesSearch = !search ||
      lead?.name?.toLowerCase().includes(search.toLowerCase()) ||
      partner?.name?.toLowerCase().includes(search.toLowerCase()) ||
      lead?.postcode?.includes(search);
    const matchesStatus = statusFilter === "all" || d.delivery_status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Distributies</h1>
        <p className="text-muted-foreground">Overzicht van alle lead distributies naar partners</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Zoek op lead of partner..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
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
          ) : !filtered?.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">Nog geen distributies uitgevoerd.</p>
            </div>
          ) : (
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((d) => {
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
                                  <Badge
                                    key={log.id}
                                    variant={log.status === "success" ? "default" : "destructive"}
                                    className="gap-1 text-xs"
                                  >
                                    {log.channel === "email" ? <Mail className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                                    {log.status === "success" ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">{format(new Date(d.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                        </TableRow>
                        {hasLogs && (
                          <CollapsibleContent asChild>
                            <tr>
                              <td colSpan={8} className="bg-muted/30 px-6 py-3">
                                <div className="space-y-2">
                                  <p className="text-xs font-medium text-muted-foreground">Delivery Logs</p>
                                  {logs.map((log) => (
                                    <div key={log.id} className="flex items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                                      <Badge variant="outline" className="gap-1 text-xs">
                                        {log.channel === "email" ? <Mail className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                                        {log.channel}
                                      </Badge>
                                      <Badge variant={log.status === "success" ? "default" : "destructive"} className="text-xs">
                                        {log.status === "success" ? "Succes" : "Mislukt"}
                                      </Badge>
                                      {log.status_code && (
                                        <span className="text-xs text-muted-foreground">HTTP {log.status_code}</span>
                                      )}
                                      <span className="truncate text-xs text-muted-foreground max-w-[200px]" title={log.target_url ?? ""}>
                                        → {log.target_url || "—"}
                                      </span>
                                      {log.error_message && (
                                        <span className="truncate text-xs text-destructive max-w-[250px]" title={log.error_message}>
                                          {log.error_message}
                                        </span>
                                      )}
                                      <span className="ml-auto text-xs text-muted-foreground">
                                        {format(new Date(log.created_at), "dd-MM HH:mm:ss")}
                                      </span>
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
          )}
        </CardContent>
      </Card>
    </div>
  );
}