import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ThumbsUp, ThumbsDown, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import type { Database } from "@/integrations/supabase/types";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type CreditStatus = Database["public"]["Enums"]["credit_status"];

const reasonLabels: Record<string, string> = {
  geen_koopintentie: "Geen koopintentie",
  project_meer_dan_1_jaar: "Project > 1 jaar",
  niet_aan_lijn_gekregen: "Niet aan lijn gekregen",
  dubbele_lead: "Dubbele lead",
};

const statusConfig: Record<CreditStatus, { label: string; variant: "default" | "destructive" | "outline" }> = {
  pending: { label: "In behandeling", variant: "outline" },
  approved: { label: "Goedgekeurd", variant: "default" },
  rejected: { label: "Afgewezen", variant: "destructive" },
};

export default function CreditRequests() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<CreditStatus | "all">("pending");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const { data: creditRequests, isLoading } = useQuery({
    queryKey: ["all-credit-requests", statusFilter],
    queryFn: async () => {
      let query = supabase
        .from("credit_requests")
        .select("*, partners:partner_id (name), distributions:distribution_id (lead_id, leads:lead_id (name, product, postcode))")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status: string; notes: string }) => {
      const { error } = await supabase
        .from("credit_requests")
        .update({
          status,
          reviewed_at: new Date().toISOString(),
          review_notes: notes || null,
        } as any)
        .eq("id", id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-credit-requests"] });
      toast({ title: "Creditering beoordeeld" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const pendingCount = creditRequests?.filter((cr) => cr.status === "pending").length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Crediteringen</h1>
          <p className="text-sm text-muted-foreground">
            {pendingCount > 0 ? `${pendingCount} openstaande aanvra${pendingCount === 1 ? "ag" : "gen"}` : "Geen openstaande aanvragen"}
          </p>
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as CreditStatus | "all")}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle statussen</SelectItem>
            <SelectItem value="pending">In behandeling</SelectItem>
            <SelectItem value="approved">Goedgekeurd</SelectItem>
            <SelectItem value="rejected">Afgewezen</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center p-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : !creditRequests?.length ? (
            <p className="p-6 text-sm text-muted-foreground">Geen crediteringen gevonden.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  <TableHead>Lead</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Reden</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Beoordeling</TableHead>
                  <TableHead>Datum</TableHead>
                  <TableHead className="w-48" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {creditRequests.map((cr) => {
                  const dist = cr.distributions as any;
                  const lead = dist?.leads;
                  const sc = statusConfig[cr.status];

                  return (
                    <TableRow key={cr.id}>
                      <TableCell className="font-medium">{(cr.partners as any)?.name ?? "—"}</TableCell>
                      <TableCell>
                        {lead ? (
                          <Button
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-sm gap-1"
                            onClick={() => navigate(`/leads/${dist.lead_id}`)}
                          >
                            {lead.name}
                            <ExternalLink className="h-3 w-3" />
                          </Button>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{lead?.product ?? "—"}</TableCell>
                      <TableCell className="text-sm">{reasonLabels[cr.reason] ?? cr.reason}</TableCell>
                      <TableCell>
                        <Badge variant={sc.variant}>{sc.label}</Badge>
                      </TableCell>
                      <TableCell>
                        {cr.review_notes ? (
                          <span className="text-xs text-muted-foreground italic max-w-[250px] block truncate" title={cr.review_notes}>
                            {cr.review_notes}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {format(new Date(cr.created_at), "dd-MM-yyyy HH:mm")}
                      </TableCell>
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
