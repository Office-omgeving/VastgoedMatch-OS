import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCcw, ShieldAlert, ShieldCheck, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { getLeadQualityScoreAccent, getLeadQualityStatusMeta, formatLeadQualityLineStatus, formatLeadQualityLineType, formatLeadQualityResult } from "@/lib/lead-quality";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

type LeadRow = Database["public"]["Tables"]["leads"]["Row"];
type LeadQualityCheckRow = Database["public"]["Tables"]["lead_quality_checks"]["Row"];

interface LeadQualityPanelProps {
  lead: LeadRow;
}

export function LeadQualityPanel({ lead }: LeadQualityPanelProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [overrideNote, setOverrideNote] = useState("");
  const statusMeta = getLeadQualityStatusMeta(lead.quality_status);

  const { data: history, isLoading } = useQuery({
    queryKey: ["lead-quality-history", lead.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lead_quality_checks")
        .select("*")
        .eq("lead_id", lead.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as LeadQualityCheckRow[];
    },
  });

  const latestCheck = history?.[0] ?? null;

  const refreshQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["lead", lead.id] });
    queryClient.invalidateQueries({ queryKey: ["lead-quality-history", lead.id] });
    queryClient.invalidateQueries({ queryKey: ["leads"] });
  };

  const screenMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("screen-lead-quality", {
        body: { action: "screen", lead_id: lead.id, triggered_by: user?.id ?? null },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      refreshQueries();
      toast({ title: "Lead opnieuw gescreend" });
    },
    onError: (error) => {
      toast({ title: "Screening mislukt", description: error.message, variant: "destructive" });
    },
  });

  const overrideMutation = useMutation({
    mutationFn: async (action: "approve" | "block") => {
      const { data, error } = await supabase.functions.invoke("screen-lead-quality", {
        body: {
          action,
          lead_id: lead.id,
          note: overrideNote.trim() || null,
          triggered_by: user?.id ?? null,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_, action) => {
      refreshQueries();
      setOverrideNote("");
      toast({ title: action === "approve" ? "Lead handmatig goedgekeurd" : "Lead handmatig geblokkeerd" });
    },
    onError: (error) => {
      toast({ title: "Override mislukt", description: error.message, variant: "destructive" });
    },
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Kwaliteitsscore</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className={`text-4xl font-semibold ${getLeadQualityScoreAccent(lead.quality_score)}`}>
              {lead.quality_score}
            </div>
            <Progress value={lead.quality_score} />
            <p className="text-xs text-muted-foreground">Gebaseerd op naam, e-mail en telefoonnummer.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Distributiestatus</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              {lead.quality_block_distribution ? (
                <Badge variant="destructive" className="gap-1"><ShieldAlert className="h-3 w-3" /> Blokkeert</Badge>
              ) : (
                <Badge variant="default" className="gap-1"><ShieldCheck className="h-3 w-3" /> Toegestaan</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">{lead.quality_summary || statusMeta.description}</p>
            <p className="text-xs text-muted-foreground">
              Laatste check: {lead.quality_checked_at ? format(new Date(lead.quality_checked_at), "dd-MM-yyyy HH:mm") : "nog niet uitgevoerd"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Nummer screening</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <Smartphone className="h-4 w-4 text-muted-foreground" />
              <span>{lead.phone || "Geen nummer"}</span>
            </div>
            <div className="text-sm">
              <span className="text-muted-foreground">Screening:</span>{" "}
              <span className="font-medium">{lead.quality_summary || formatLeadQualityLineStatus(lead.quality_phone_line_status)}</span>
            </div>
            <div className="text-sm">
              <span className="text-muted-foreground">Methode:</span>{" "}
              <span className="font-medium">{lead.quality_phone_line_type ? formatLeadQualityLineType(lead.quality_phone_line_type) : "Formaatcheck + OpenAI"}</span>
            </div>
            <div className="text-sm">
              <span className="text-muted-foreground">Actief bevestigd:</span>{" "}
              <span className="font-medium">
                {lead.quality_phone_active == null ? "Nee, niet extern bevestigd" : lead.quality_phone_active ? "Ja" : "Nee"}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Signalen</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Naam</div>
              <div className="mt-2 text-lg font-semibold">{latestCheck?.name_score ?? "—"}</div>
              <div className="text-sm text-muted-foreground">{formatLeadQualityResult(latestCheck?.name_result)}</div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">E-mail</div>
              <div className="mt-2 text-lg font-semibold">{latestCheck?.email_score ?? "—"}</div>
              <div className="text-sm text-muted-foreground">{formatLeadQualityResult(latestCheck?.email_result)}</div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Telefoon</div>
              <div className="mt-2 text-lg font-semibold">{latestCheck?.phone_score ?? "—"}</div>
              <div className="text-sm text-muted-foreground">{formatLeadQualityResult(latestCheck?.phone_result)}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Acties</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button className="w-full justify-start gap-2" onClick={() => screenMutation.mutate()} disabled={screenMutation.isPending}>
              {screenMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
              Opnieuw screenen
            </Button>
            <Textarea
              value={overrideNote}
              onChange={(event) => setOverrideNote(event.target.value)}
              placeholder="Optionele notitie voor manuele override"
              className="min-h-24"
            />
            <Button
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={() => overrideMutation.mutate("approve")}
              disabled={overrideMutation.isPending}
            >
              {overrideMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Handmatig goedkeuren
            </Button>
            <Button
              variant="destructive"
              className="w-full justify-start gap-2"
              onClick={() => overrideMutation.mutate("block")}
              disabled={overrideMutation.isPending}
            >
              {overrideMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}
              Handmatig blokkeren
            </Button>
            {lead.quality_manual_override && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <div className="font-medium">Manuele override actief</div>
                <div className="mt-1 text-xs">
                  {lead.quality_manual_override_note || "Geen notitie toegevoegd."}
                </div>
              </div>
            )}
            {latestCheck?.twilio_error_message && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                <div className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="h-4 w-4" />
                  Screening melding
                </div>
                <p className="mt-1 text-xs">{latestCheck.twilio_error_message}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Screeninghistoriek</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex min-h-[120px] items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : !history?.length ? (
            <p className="text-sm text-muted-foreground">Nog geen screening uitgevoerd.</p>
          ) : (
            <ScrollArea className="max-h-[320px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Moment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Telefoon</TableHead>
                    <TableHead>Trigger</TableHead>
                    <TableHead>Samenvatting</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((entry) => {
                    const entryStatus = getLeadQualityStatusMeta(entry.status);

                    return (
                      <TableRow key={entry.id}>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(entry.created_at), "dd-MM-yyyy HH:mm")}
                        </TableCell>
                        <TableCell>
                          <Badge variant={entryStatus.variant}>{entryStatus.label}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">{entry.score}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatLeadQualityResult(entry.phone_result)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{entry.trigger_source}</TableCell>
                        <TableCell className="max-w-[360px] text-sm text-muted-foreground">
                          {entry.summary || "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
