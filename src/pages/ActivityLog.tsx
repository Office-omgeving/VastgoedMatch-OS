import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Search, Activity } from "lucide-react";
import { format } from "date-fns";
import { usePaginatedQuery } from "@/hooks/usePaginatedQuery";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const entityLabels: Record<string, string> = {
  leads: "Lead",
  partners: "Partner",
  distributions: "Distributie",
  credit_requests: "Credit Request",
  system_errors: "Systeemfout",
};

const actionLabels: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  INSERT: { label: "Aangemaakt", variant: "default" },
  UPDATE: { label: "Gewijzigd", variant: "secondary" },
  DELETE: { label: "Verwijderd", variant: "destructive" },
  ERROR: { label: "Fout", variant: "destructive" },
};

export default function ActivityLog() {
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState<string>("all");

  const { data: logs, count, page, setPage, totalPages, hasNext, hasPrev, pageSize, isLoading } = usePaginatedQuery({
    queryKey: ["activity-logs", search, entityFilter],
    queryFn: async ({ from, to }) => {
      let query = supabase
        .from("activity_logs")
        .select("*", { count: "exact" })
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });

      if (entityFilter !== "all") query = query.eq("entity_type", entityFilter);
      query = query.range(from, to);
      const { data, error, count: c } = await query;
      if (error) throw error;

      let filtered = data ?? [];
      if (search) {
        const s = search.toLowerCase();
        filtered = filtered.filter((l) => {
          const details = JSON.stringify(l.details ?? {}).toLowerCase();
          return details.includes(s) || l.entity_type.includes(s) || l.action.toLowerCase().includes(s);
        });
      }
      return { data: filtered, count: c ?? 0 };
    },
    pageSize: 50,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Activity className="h-6 w-6" /> Activiteitenlog
        </h1>
        <p className="text-muted-foreground">Audit trail van alle systeemwijzigingen</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Zoek in details..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className="pl-9" />
        </div>
        <Select value={entityFilter} onValueChange={(v) => { setEntityFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Entiteit" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle entiteiten</SelectItem>
            {Object.entries(entityLabels).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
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
          ) : !logs.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">Nog geen activiteiten gelogd.</p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Actie</TableHead>
                    <TableHead>Entiteit</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>Datum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => {
                    const action = actionLabels[log.action] ?? { label: log.action, variant: "outline" as const };
                    const details = isRecord(log.details) ? log.details : {};
                    const nextDetails = isRecord(details.new) ? details.new : null;
                    const previousDetails = isRecord(details.old) ? details.old : null;
                    const entityName =
                      (typeof details.title === "string" ? details.title : null) ??
                      (typeof nextDetails?.name === "string" ? nextDetails.name : null) ??
                      (typeof details.name === "string" ? details.name : null) ??
                      log.entity_id?.slice(0, 8) ??
                      "—";

                    return (
                      <TableRow key={log.id}>
                        <TableCell><Badge variant={action.variant}>{action.label}</Badge></TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs">{entityLabels[log.entity_type] ?? log.entity_type}</Badge>
                            <span className="text-sm font-medium truncate max-w-[150px]">{entityName}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs text-muted-foreground truncate block max-w-[300px]">
                            {log.action === "ERROR"
                              ? (isRecord(details.error) && typeof details.error.message === "string"
                                  ? details.error.message
                                  : typeof details.title === "string"
                                    ? details.title
                                    : "Systeemfout")
                              : log.action === "UPDATE" && previousDetails && nextDetails
                              ? (() => {
                                  const changes = Object.keys(nextDetails).filter(
                                    (k) => JSON.stringify(nextDetails[k]) !== JSON.stringify(previousDetails[k]) && k !== "updated_at"
                                  );
                                  return changes.length ? `Gewijzigd: ${changes.join(", ")}` : "Geen veldwijzigingen";
                                })()
                              : log.action === "DELETE" ? "Verwijderd" : "Aangemaakt"
                            }
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {format(new Date(log.created_at), "dd-MM-yyyy HH:mm:ss")}
                        </TableCell>
                      </TableRow>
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
