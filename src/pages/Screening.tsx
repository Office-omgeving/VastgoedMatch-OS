import { FormEvent, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { nl } from "date-fns/locale";
import { ExternalLink, Globe, Loader2, Play, Plus, Search, Trash2 } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { extractLeadAddress } from "@/lib/lead-address";
import { buildScreeningPartnerOptions } from "@/lib/screening-partners";
import { getNamespacedEdgeFunctionName, APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";
import type { Database } from "@/integrations/supabase/types";

type PartnerRow = Pick<Database["public"]["Tables"]["partners"]["Row"], "id" | "name" | "status"> & {
  partner_products: Array<Pick<Database["public"]["Tables"]["partner_products"]["Row"], "product">> | null;
};

type ScreeningTarget = Database["vastgoedmatch_os"]["Tables"]["partner_website_targets"]["Row"] & {
  partners: Pick<Database["public"]["Tables"]["partners"]["Row"], "name"> | null;
};

type ScreeningRun = Database["vastgoedmatch_os"]["Tables"]["partner_website_screening_runs"]["Row"] & {
  partner_website_targets: Pick<Database["vastgoedmatch_os"]["Tables"]["partner_website_targets"]["Row"], "label" | "website_url"> | null;
  partners: Pick<Database["public"]["Tables"]["partners"]["Row"], "name"> | null;
};

type ScreeningMatch = Database["vastgoedmatch_os"]["Tables"]["partner_website_screening_matches"]["Row"] & {
  evidence_focus_signed_url?: string | null;
  evidence_full_page_signed_url?: string | null;
  leads: Pick<Database["public"]["Tables"]["leads"]["Row"], "housing_data" | "id" | "name" | "postcode"> | null;
  partners: Pick<Database["public"]["Tables"]["partners"]["Row"], "name"> | null;
};

const statusBadgeMap: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  completed: "default",
  failed: "destructive",
  pending: "outline",
  running: "secondary",
};

function formatRelativeDate(value: string | null) {
  if (!value) return "Nog niet uitgevoerd";
  return formatDistanceToNow(new Date(value), { addSuffix: true, locale: nl });
}

function getMatchAddress(match: ScreeningMatch) {
  if (match.matched_address) return match.matched_address;
  if (!match.leads) return "Adres ontbreekt";
  return extractLeadAddress(match.leads)?.display ?? "Adres ontbreekt";
}

async function invokeScreeningAction<TData>(body: Record<string, unknown>) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;

  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error("Je sessie is verlopen. Log opnieuw in en probeer opnieuw.");
  }

  const { data, error } = await supabase.functions.invoke(
    getNamespacedEdgeFunctionName("screen-partner-websites"),
    {
      body,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (error) throw error;
  return data as TData;
}

export default function Screening() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const [selectedPartnerId, setSelectedPartnerId] = useState("");
  const [label, setLabel] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [sitemapUrl, setSitemapUrl] = useState("");
  const [notes, setNotes] = useState("");

  const partnersQuery = useQuery({
    queryKey: ["screening-partners"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partners")
        .select("id, name, status, partner_products(product)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("name", { ascending: true });

      if (error) throw error;
      return (data ?? []) as PartnerRow[];
    },
    enabled: !!user && !authLoading,
  });

  const targetsQuery = useQuery({
    queryKey: ["screening-targets"],
    queryFn: async () => {
      const response = await invokeScreeningAction<{ data: ScreeningTarget[] }>({ action: "list_targets" });
      return response.data ?? [];
    },
    enabled: !!user && !authLoading,
  });

  const runsQuery = useQuery({
    queryKey: ["screening-runs"],
    queryFn: async () => {
      const response = await invokeScreeningAction<{ data: ScreeningRun[] }>({ action: "list_runs" });
      return response.data ?? [];
    },
    enabled: !!user && !authLoading,
  });

  const matchesQuery = useQuery({
    queryKey: ["screening-matches"],
    queryFn: async () => {
      const response = await invokeScreeningAction<{ data: ScreeningMatch[] }>({ action: "list_matches" });
      return response.data ?? [];
    },
    enabled: !!user && !authLoading,
  });

  const partnerOptions = useMemo(
    () => buildScreeningPartnerOptions(partnersQuery.data ?? []),
    [partnersQuery.data],
  );

  const createTargetMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPartnerId) throw new Error("Kies eerst een partner");
      if (!websiteUrl.trim()) throw new Error("Website URL is verplicht");

      await invokeScreeningAction({
        action: "create_target",
        label: label.trim() || null,
        notes: notes.trim() || null,
        partner_id: selectedPartnerId,
        sitemap_url: sitemapUrl.trim() || null,
        website_url: websiteUrl.trim(),
      });
    },
    onSuccess: () => {
      setSelectedPartnerId("");
      setLabel("");
      setWebsiteUrl("");
      setSitemapUrl("");
      setNotes("");
      queryClient.invalidateQueries({ queryKey: ["screening-targets"] });
      queryClient.invalidateQueries({ queryKey: ["screening-runs"] });
      queryClient.invalidateQueries({ queryKey: ["screening-matches"] });
      toast({ title: "Website toegevoegd aan screening" });
    },
    onError: (error) => {
      toast({ title: "Opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  const runScreeningMutation = useMutation({
    mutationFn: async (targetId: string) => {
      const data = await invokeScreeningAction<{
        summary?: {
          lead_count: number;
          match_count: number;
          scanned_page_count: number;
          scanned_url_count: number;
        };
      }>({ target_id: targetId });

      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["screening-targets"] });
      queryClient.invalidateQueries({ queryKey: ["screening-runs"] });
      queryClient.invalidateQueries({ queryKey: ["screening-matches"] });
      toast({
        title: "Screening afgerond",
        description: data?.summary
          ? `${data.summary.match_count} match(es) gevonden op ${data.summary.scanned_page_count} pagina's.`
          : "De run is afgewerkt.",
      });
    },
    onError: (error) => {
      toast({ title: "Screening mislukt", description: error.message, variant: "destructive" });
    },
  });

  const toggleTargetMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await invokeScreeningAction({
        action: "set_target_active",
        is_active: isActive,
        target_id: id,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["screening-targets"] });
    },
    onError: (error) => {
      toast({ title: "Status wijzigen mislukt", description: error.message, variant: "destructive" });
    },
  });

  const deleteTargetMutation = useMutation({
    mutationFn: async (id: string) => {
      await invokeScreeningAction({
        action: "delete_target",
        target_id: id,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["screening-targets"] });
      queryClient.invalidateQueries({ queryKey: ["screening-runs"] });
      queryClient.invalidateQueries({ queryKey: ["screening-matches"] });
      toast({ title: "Screeningwebsite verwijderd" });
    },
    onError: (error) => {
      toast({ title: "Verwijderen mislukt", description: error.message, variant: "destructive" });
    },
  });

  const handleCreateTarget = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createTargetMutation.mutate();
  };

  const targetCount = targetsQuery.data?.length ?? 0;
  const activeTargetCount = targetsQuery.data?.filter((target) => target.is_active).length ?? 0;
  const recentMatchCount = matchesQuery.data?.length ?? 0;
  const lastRun = runsQuery.data?.[0] ?? null;

  if (authLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Screening</h1>
        <p className="text-muted-foreground">
          Screen partnerwebsites op adressen van doorgestuurde vastgoedleads en leg matches vast voor opvolging.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Websites in screening</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{targetCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">{activeTargetCount} actief</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Recente matches</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{recentMatchCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">Laatste 25 gevonden hits</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Laatste run</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-medium">{lastRun?.partners?.name ?? "Nog geen run"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {lastRun ? formatRelativeDate(lastRun.created_at) : "Start een screening om data op te bouwen."}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">MVP-aanpak</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-medium">Handmatige runs</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Vergelijkt nu tegen recente doorgestuurde vastgoedleads per partner.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" />
            Website toevoegen
          </CardTitle>
          <CardDescription>
            Koppel hier de website of sitemap van een vastgoedpartner. Elke run controleert die site tegen recente leads die naar die partner gingen.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 lg:grid-cols-2" onSubmit={handleCreateTarget}>
            <div className="space-y-2">
              <Label htmlFor="screening-partner">Partner</Label>
              <Select value={selectedPartnerId} onValueChange={setSelectedPartnerId}>
                <SelectTrigger id="screening-partner">
                  <SelectValue placeholder="Kies een vastgoedpartner" />
                </SelectTrigger>
                <SelectContent>
                  {partnerOptions.map((partner) => (
                    <SelectItem key={partner.id} value={partner.id}>
                      {partner.helperLabel ? `${partner.name} (${partner.helperLabel})` : partner.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {partnersQuery.isSuccess && partnerOptions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Er zijn nog geen partners beschikbaar om te koppelen.
                </p>
              ) : null}
              {partnerOptions.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Ook partners zonder huidige vastgoed-sector kun je al koppelen; die markering is hier alleen informatief.
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="screening-label">Label</Label>
              <Input
                id="screening-label"
                placeholder="Hoofdsite of aanbodsite"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="screening-website-url">Website URL</Label>
              <Input
                id="screening-website-url"
                placeholder="https://www.partner.be"
                value={websiteUrl}
                onChange={(event) => setWebsiteUrl(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="screening-sitemap-url">Sitemap URL</Label>
              <Input
                id="screening-sitemap-url"
                placeholder="https://www.partner.be/sitemap.xml"
                value={sitemapUrl}
                onChange={(event) => setSitemapUrl(event.target.value)}
              />
            </div>
            <div className="space-y-2 lg:col-span-2">
              <Label htmlFor="screening-notes">Notities</Label>
              <Textarea
                id="screening-notes"
                placeholder="Optioneel: bv. enkel woonaanbod of subsite met listings"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>
            <div className="lg:col-span-2 flex justify-end">
              <Button type="submit" disabled={createTargetMutation.isPending}>
                {createTargetMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                Website opslaan
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe className="h-4 w-4" />
            Gekoppelde websites
          </CardTitle>
          <CardDescription>
            Start per website een screeningrun of zet targets tijdelijk uit als een partnerwebsite niet meer relevant is.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!targetsQuery.data?.length ? (
            <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
              Nog geen partnerwebsites gekoppeld voor screening.
            </div>
          ) : (
            targetsQuery.data.map((target) => (
              <div key={target.id} className="rounded-xl border p-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{target.label || target.partners?.name || "Website"}</p>
                      <Badge variant={target.is_active ? "default" : "secondary"}>
                        {target.is_active ? "Actief" : "Gepauzeerd"}
                      </Badge>
                      {target.last_run_status ? (
                        <Badge variant={statusBadgeMap[target.last_run_status] ?? "outline"}>
                          {target.last_run_status}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">{target.partners?.name ?? "Onbekende partner"}</p>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <a
                        href={target.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        {target.website_url}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    {target.sitemap_url ? (
                      <p className="text-xs text-muted-foreground">Sitemap: {target.sitemap_url}</p>
                    ) : null}
                    {target.notes ? <p className="text-xs text-muted-foreground">{target.notes}</p> : null}
                    <p className="text-xs text-muted-foreground">
                      Laatste run: {formatRelativeDate(target.last_run_at)}
                      {target.last_run_error ? ` · ${target.last_run_error}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
                      <Switch
                        checked={target.is_active}
                        onCheckedChange={(checked) => toggleTargetMutation.mutate({ id: target.id, isActive: checked })}
                        disabled={toggleTargetMutation.isPending}
                      />
                      <span className="text-sm">Actief</span>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => runScreeningMutation.mutate(target.id)}
                      disabled={!target.is_active || runScreeningMutation.isPending}
                    >
                      {runScreeningMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                      Screen nu
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteTargetMutation.mutate(target.id)}
                      disabled={deleteTargetMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="sr-only">Verwijder screeningtarget</span>
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="h-4 w-4" />
              Recente matches
            </CardTitle>
            <CardDescription>
              Gevonden adressen op partnerwebsites. Open de lead of de pagina om de match snel te beoordelen.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {!matchesQuery.data?.length ? (
              <div className="m-6 rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                Nog geen matches gevonden. Start een screeningrun zodra een website gekoppeld is.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner</TableHead>
                    <TableHead>Lead</TableHead>
                    <TableHead>Adres</TableHead>
                    <TableHead>Pagina</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead className="w-[120px] text-right">Actie</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matchesQuery.data.map((match) => (
                    <TableRow key={match.id}>
                      <TableCell>{match.partners?.name ?? "—"}</TableCell>
                      <TableCell>
                        <div className="font-medium">{match.leads?.name ?? "Onbekende lead"}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatRelativeDate(match.created_at)}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        <div className="font-medium">{getMatchAddress(match)}</div>
                        {match.matched_excerpt ? (
                          <p className="mt-1 truncate text-xs text-muted-foreground" title={match.matched_excerpt}>
                            {match.matched_excerpt}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        <a
                          href={match.matched_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          {match.matched_title || match.matched_url}
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </TableCell>
                      <TableCell>
                        <Badge variant={match.match_score >= 90 ? "default" : "secondary"}>{match.match_score}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end">
                          {match.leads?.id ? (
                            <Button variant="ghost" size="sm" onClick={() => navigate(`/leads/${match.leads?.id}`)}>
                              Open
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recente runs</CardTitle>
            <CardDescription>
              Overzicht van de laatste screeningruns per website.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!runsQuery.data?.length ? (
              <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                Nog geen screeningruns uitgevoerd.
              </div>
            ) : (
              runsQuery.data.map((run) => (
                <div key={run.id} className="rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{run.partners?.name ?? "Onbekende partner"}</p>
                      <p className="text-sm text-muted-foreground">
                        {run.partner_website_targets?.label || run.partner_website_targets?.website_url || "Website"}
                      </p>
                    </div>
                    <Badge variant={statusBadgeMap[run.status] ?? "outline"}>{run.status}</Badge>
                  </div>
                  <div className="mt-3 grid gap-2 text-sm md:grid-cols-2">
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">Leads</div>
                      <div className="mt-1 font-medium">{run.lead_count}</div>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">Matches</div>
                      <div className="mt-1 font-medium">{run.match_count}</div>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">URL's</div>
                      <div className="mt-1 font-medium">{run.scanned_url_count}</div>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">Pagina's gelezen</div>
                      <div className="mt-1 font-medium">{run.scanned_page_count}</div>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Gestart {formatRelativeDate(run.started_at)}
                    {run.error_message ? ` · ${run.error_message}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
