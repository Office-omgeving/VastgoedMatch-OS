import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { nl } from "date-fns/locale";
import { CheckCircle2, Loader2, RefreshCcw, Save, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { getMetaCampaignId, normalizeMetaAdAccountId } from "@/lib/meta-costs";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "@/lib/supabase-namespace";

type MetaIntegration = Database["public"]["Tables"]["meta_ad_integrations"]["Row"];
type MetaIntegrationInsert = Database["public"]["Tables"]["meta_ad_integrations"]["Insert"];
type LeadSource = Database["public"]["Tables"]["lead_sources"]["Row"];

type MetaConnectionTestResponse = {
  account?: {
    account_status?: number;
    currency?: string;
    id?: string;
    name?: string;
  };
  success: boolean;
};

type MetaSyncResponse = {
  imported_rows: number;
  mapped_sources: number;
  success: boolean;
  totals_by_product: Record<string, number>;
  unmapped_sources: string[];
};

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

interface Props {
  endDate: Date;
  onSynced: () => void;
  startDate: Date;
}

export default function MetaCostConnectionCard({ endDate, onSynced, startDate }: Props) {
  const queryClient = useQueryClient();
  const [adAccountId, setAdAccountId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [isActive, setIsActive] = useState(true);

  const { data: integration } = useQuery({
    queryKey: ["meta-ad-integration"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meta_ad_integrations")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return (data ?? null) as MetaIntegration | null;
    },
  });

  const { data: sources } = useQuery({
    queryKey: ["meta-mapped-lead-sources"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lead_sources")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: true });

      if (error) throw error;
      return (data ?? []) as LeadSource[];
    },
  });

  useEffect(() => {
    if (!integration) {
      setAdAccountId("");
      setAccessToken("");
      setIsActive(true);
      return;
    }

    setAdAccountId(integration.ad_account_id);
    setAccessToken(integration.access_token);
    setIsActive(integration.is_active);
  }, [integration]);

  const mappedSources = useMemo(() => {
    return (sources ?? [])
      .map((source) => ({
        id: source.id,
        metaCampaignId: getMetaCampaignId(source.extra_config),
        name: source.name,
        product: source.default_product,
      }))
      .filter((source) => source.metaCampaignId && source.product);
  }, [sources]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const normalizedAccountId = normalizeMetaAdAccountId(adAccountId);
      if (!normalizedAccountId) throw new Error("Ad account ID is verplicht");
      if (!accessToken.trim()) throw new Error("Access token is verplicht");

      const payload: MetaIntegrationInsert = {
        access_token: accessToken.trim(),
        ad_account_id: normalizedAccountId,
        is_active: isActive,
        last_sync_error: null,
        last_sync_status: integration?.last_sync_status ?? "idle",
        name: integration?.name ?? `${APP_RECORD_NAMESPACE}-primary`,
      };

      const { error } = integration
        ? await supabase.from("meta_ad_integrations").update(payload).eq("id", integration.id).eq("app_namespace", APP_RECORD_NAMESPACE)
        : await supabase.from("meta_ad_integrations").insert(withAppNamespace(payload));

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meta-ad-integration"] });
      toast.success("Meta Ads koppeling opgeslagen");
    },
    onError: (error) => {
      toast.error(error.message || "Meta Ads koppeling opslaan mislukt");
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      const normalizedAccountId = normalizeMetaAdAccountId(adAccountId);
      if (!normalizedAccountId) throw new Error("Ad account ID is verplicht");
      if (!accessToken.trim()) throw new Error("Access token is verplicht");

      const { data, error } = await supabase.functions.invoke("sync-meta-ad-spend", {
        body: {
          action: "test_connection",
          access_token: accessToken.trim(),
          ad_account_id: normalizedAccountId,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as MetaConnectionTestResponse;
    },
    onSuccess: (data) => {
      const accountName = data.account?.name ?? data.account?.id ?? "Meta Ads";
      toast.success(`Verbinding geslaagd: ${accountName}`);
      queryClient.invalidateQueries({ queryKey: ["meta-ad-integration"] });
    },
    onError: (error) => {
      toast.error(error.message || "Meta testverbinding mislukt");
    },
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("sync-meta-ad-spend", {
        body: {
          action: "sync",
          end_date: endDate.toISOString().slice(0, 10),
          start_date: startDate.toISOString().slice(0, 10),
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as MetaSyncResponse;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["meta-ad-integration"] });
      queryClient.invalidateQueries({ queryKey: ["meta-campaign-spend"] });
      onSynced();

      const unmapped = data.unmapped_sources.length > 0
        ? ` Niet gekoppeld: ${data.unmapped_sources.slice(0, 3).join(", ")}${data.unmapped_sources.length > 3 ? "..." : ""}`
        : "";

      toast.success(`${data.imported_rows} Meta kostrijen gesynchroniseerd.${unmapped}`);
    },
    onError: (error) => {
      toast.error(error.message || "Meta kosten synchroniseren mislukt");
    },
  });

  const syncStatusLabel = integration?.last_sync_at
    ? `${integration.last_sync_status === "failed" ? "Laatste sync mislukt" : "Laatste sync"} ${formatDistanceToNow(new Date(integration.last_sync_at), { addSuffix: true, locale: nl })}`
    : "Nog niet gesynchroniseerd";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <RefreshCcw className="h-4 w-4" /> Meta kosten koppelen
        </CardTitle>
        <CardDescription>
          Verbind jullie Meta Ads account en koppel per leadbron een Meta campagne ID zodat advertentiekosten automatisch meetellen in ROI.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
          <div className="space-y-2">
            <Label>Meta ad account ID</Label>
            <Input
              value={adAccountId}
              onChange={(event) => setAdAccountId(event.target.value)}
              placeholder="act_123456789012345"
            />
          </div>
          <div className="space-y-2">
            <Label>Meta access token</Label>
            <Input
              type="password"
              value={accessToken}
              onChange={(event) => setAccessToken(event.target.value)}
              placeholder="EAAB..."
            />
          </div>
          <div className="flex items-end gap-3">
            <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
              <Switch checked={isActive} onCheckedChange={setIsActive} />
              <span className="text-sm font-medium">{isActive ? "Actief" : "Uit"}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Opslaan
          </Button>
          <Button variant="outline" onClick={() => testMutation.mutate()} disabled={testMutation.isPending}>
            {testMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
            Test verbinding
          </Button>
          <Button variant="outline" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending || !integration}>
            {syncMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCcw className="mr-2 h-4 w-4" />}
            Sync geselecteerde periode
          </Button>
          <Badge variant={integration?.last_sync_status === "failed" ? "destructive" : "outline"}>
            {syncStatusLabel}
          </Badge>
        </div>

        {integration?.last_sync_error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <div className="flex items-center gap-2 font-medium">
              <ShieldAlert className="h-4 w-4" />
              Laatste sync-fout
            </div>
            <p className="mt-1">{integration.last_sync_error}</p>
          </div>
        ) : null}

        <div className="rounded-lg border bg-muted/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Gekoppelde Meta-bronnen</p>
              <p className="text-xs text-muted-foreground">
                {mappedSources.length} bron{mappedSources.length === 1 ? "" : "nen"} heeft een Meta campagne ID
              </p>
            </div>
            {mappedSources.length === 0 ? <Badge variant="secondary">Nog geen mapping</Badge> : null}
          </div>

          {mappedSources.length > 0 ? (
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {mappedSources.map((source) => (
                <div key={source.id} className="rounded-lg border bg-background p-3 text-sm">
                  <div className="font-medium">{source.name}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {source.product ? productLabels[source.product] ?? source.product : "Geen product"}
                  </div>
                  <div className="mt-2 font-mono text-xs">{source.metaCampaignId}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              Voeg in een leadbron een <code>Meta campagne ID</code> toe om de campagnekost automatisch aan die sector te koppelen.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
