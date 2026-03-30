import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { getLeadSourcePreviewSample, type LeadSourcePreviewSample } from "@/lib/lead-source-preview";
import { getMetaCampaignId, isRecord, setMetaCampaignId } from "@/lib/meta-costs";
import { ChevronDown, Copy, KeyRound, Link2, Loader2, Pencil, Plus, RefreshCcw, Settings2, TestTube2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { nl } from "date-fns/locale";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "@/lib/supabase-namespace";

type LeadSource = Database["public"]["Tables"]["lead_sources"]["Row"];
type LeadSourceInsert = Database["public"]["Tables"]["lead_sources"]["Insert"];
type ProductType = Database["public"]["Enums"]["product_type"];

const vastgoedProduct: ProductType = "vastgoed";

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Niet ondersteund",
  gevelwerken: "Niet ondersteund",
  dakwerken: "Niet ondersteund",
  ramen_en_deuren: "Niet ondersteund",
  vochtbestrijding: "Niet ondersteund",
  vastgoed: "Vastgoed",
};

const platformLabels: Record<string, string> = {
  custom: "Custom",
  meta: "Meta",
  google: "Google",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  webhook: "Webhook",
};

type SourceFormState = {
  name: string;
  default_product: string;
  lead_cost_eur: string;
  meta_campaign_id: string;
};

type LeadSourcePreviewResponse = {
  preview: LeadSourcePreviewSample;
  success: boolean;
  valid: boolean;
};

const defaultFormState: SourceFormState = {
  name: "",
  default_product: vastgoedProduct,
  lead_cost_eur: "",
  meta_campaign_id: "",
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function generateSecret(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function sourceToForm(source: LeadSource): SourceFormState {
  return {
    name: source.name,
    default_product: vastgoedProduct,
    lead_cost_eur: (source.lead_cost_cents / 100).toFixed(2).replace(".", ","),
    meta_campaign_id: getMetaCampaignId(source.extra_config) ?? "",
  };
}

function parseEuroToCents(value: string) {
  const trimmed = value.trim().replace(/\s/g, "").replace("EUR", "").replace("eur", "").replace("€", "");
  if (!trimmed) return 0;

  const normalized = trimmed
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".");

  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Voer een geldige kostprijs per lead in");
  }

  return Math.round(amount * 100);
}

function getExamplePayload(source: LeadSource) {
  return {
    firstname: "Jan",
    lastname: "Jansen",
    email: "jan@example.be",
    phone: "0470123456",
    postcode: "2000",
    product: source.default_product ?? vastgoedProduct,
    campaign_source: source.default_campaign_source ?? source.name,
    consent_given: true,
    housing_data: {
      straatnaam_en_nummer: "Voorbeeldstraat 12",
      city: "Antwerpen",
      type_pand: "Appartement",
      vraagprijs: "425000",
    },
    utm_campaign: "voorjaar-actie",
    campaign_id: "cmp_123",
    ad_id: "ad_456",
    hook_name: "hero-form",
  };
}

function formatJson(value: unknown) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "{}";
  }
}

function formatPreviewDate(value: string | undefined) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatDistanceToNow(parsed, { addSuffix: true, locale: nl });
}

export default function LeadSourcesCard() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<LeadSource | null>(null);
  const [form, setForm] = useState<SourceFormState>(defaultFormState);
  const [expandedSourceIds, setExpandedSourceIds] = useState<string[]>([]);
  const [previewDrafts, setPreviewDrafts] = useState<Record<string, string>>({});
  const [previewResults, setPreviewResults] = useState<Record<string, LeadSourcePreviewSample>>({});

  const { data: sources, isLoading } = useQuery({
    queryKey: ["lead-sources"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lead_sources")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: statsData } = useQuery({
    queryKey: ["lead-source-stats"],
    queryFn: async () => {
      const [leadsRes, logsRes] = await Promise.all([
        supabase.from("leads").select("lead_source_id, created_at").eq("app_namespace", APP_RECORD_NAMESPACE),
        supabase.from("lead_source_forward_logs").select("lead_source_id, status, created_at").eq("app_namespace", APP_RECORD_NAMESPACE),
      ]);
      if (leadsRes.error) throw leadsRes.error;
      if (logsRes.error) throw logsRes.error;
      return {
        leads: leadsRes.data ?? [],
        logs: logsRes.data ?? [],
      };
    },
  });

  const statsBySource = useMemo(() => {
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const map = new Map<string, { totalLeads: number; recentLeads: number; forwardFailures: number }>();

    statsData?.leads.forEach((lead) => {
      if (!lead.lead_source_id) return;
      const entry = map.get(lead.lead_source_id) ?? { totalLeads: 0, recentLeads: 0, forwardFailures: 0 };
      entry.totalLeads += 1;
      if (new Date(lead.created_at).getTime() >= thirtyDaysAgo) entry.recentLeads += 1;
      map.set(lead.lead_source_id, entry);
    });

    statsData?.logs.forEach((log) => {
      const entry = map.get(log.lead_source_id) ?? { totalLeads: 0, recentLeads: 0, forwardFailures: 0 };
      if (log.status === "failed" && new Date(log.created_at).getTime() >= sevenDaysAgo) {
        entry.forwardFailures += 1;
      }
      map.set(log.lead_source_id, entry);
    });

    return map;
  }, [statsData]);

  const upsertMutation = useMutation({
    mutationFn: async () => {
      const existingExtraConfig = isRecord(editingSource?.extra_config) ? editingSource.extra_config : {};
      const payload: LeadSourceInsert = {
        name: form.name.trim(),
        slug: slugify(form.name),
        platform: editingSource?.platform ?? "custom",
        is_active: editingSource?.is_active ?? true,
        lead_cost_cents: parseEuroToCents(form.lead_cost_eur),
        default_product: (form.default_product || null) as ProductType | null,
        default_campaign_source: editingSource?.default_campaign_source ?? form.name.trim(),
        default_consent_source: editingSource?.default_consent_source ?? "webhook",
        default_consent_text: editingSource?.default_consent_text ?? null,
        default_max_distributions: editingSource?.default_max_distributions ?? 3,
        capture_raw_payload: editingSource?.capture_raw_payload ?? true,
        forward_lead_enabled: editingSource?.forward_lead_enabled ?? false,
        forward_webhook_url: editingSource?.forward_webhook_url ?? null,
        forward_auth_header: editingSource?.forward_auth_header ?? null,
        forward_auth_token: editingSource?.forward_auth_token ?? null,
        forward_include_tracking: editingSource?.forward_include_tracking ?? true,
        forward_include_raw_payload: editingSource?.forward_include_raw_payload ?? false,
        notes: editingSource?.notes ?? null,
        extra_config: setMetaCampaignId(existingExtraConfig, form.meta_campaign_id),
      };

      if (!payload.name || !payload.slug) {
        throw new Error("Naam en slug zijn verplicht");
      }

      if (!payload.default_product) {
        throw new Error("Product is verplicht");
      }

      if (editingSource) {
        const { error } = await supabase.from("lead_sources").update(payload).eq("id", editingSource.id).eq("app_namespace", APP_RECORD_NAMESPACE);
        if (error) throw error;
      } else {
        payload.ingest_key = generateSecret("src");
        payload.api_key = generateSecret("gfl");
        const { error } = await supabase.from("lead_sources").insert(withAppNamespace(payload));
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-sources"] });
      toast({ title: editingSource ? "Bron bijgewerkt" : "Bron aangemaakt" });
      closeDialog();
    },
    onError: (error) => {
      toast({ title: "Opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  const rotateKeyMutation = useMutation({
    mutationFn: async ({ sourceId, field }: { sourceId: string; field: "ingest_key" | "api_key" }) => {
      const value = generateSecret(field === "ingest_key" ? "src" : "gfl");
      const { error } = await supabase.from("lead_sources").update({ [field]: value }).eq("id", sourceId).eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["lead-sources"] });
      toast({ title: variables.field === "ingest_key" ? "Webhook key geroteerd" : "API key geroteerd" });
    },
    onError: (error) => {
      toast({ title: "Roteren mislukt", description: error.message, variant: "destructive" });
    },
  });

  const toggleSourceMutation = useMutation({
    mutationFn: async ({ sourceId, is_active }: { sourceId: string; is_active: boolean }) => {
      const { error } = await supabase.from("lead_sources").update({ is_active }).eq("id", sourceId).eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["lead-sources"] });
      toast({ title: variables.is_active ? "Webhookbron geactiveerd" : "Webhookbron gepauzeerd" });
    },
    onError: (error) => {
      toast({ title: "Status wijzigen mislukt", description: error.message, variant: "destructive" });
    },
  });

  const previewSourceMutation = useMutation({
    mutationFn: async ({
      payload,
      source,
      useRecentLead,
    }: {
      payload?: Record<string, unknown>;
      source: LeadSource;
      useRecentLead: boolean;
    }) => {
      const { data, error } = await supabase.functions.invoke("receive-lead", {
        body: useRecentLead
          ? {
            action: "preview_source",
            source_id: source.id,
            use_recent_lead: true,
          }
          : {
            action: "preview_source",
            payload,
            source_id: source.id,
          },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return {
        response: data as LeadSourcePreviewResponse,
        source,
      };
    },
    onSuccess: ({ response, source }) => {
      setPreviewResults((current) => ({
        ...current,
        [source.id]: response.preview,
      }));
      setPreviewDrafts((current) => ({
        ...current,
        [source.id]: formatJson(response.preview.payload ?? getExamplePayload(source)),
      }));
      queryClient.invalidateQueries({ queryKey: ["lead-sources"] });
      toast({
        title: response.valid ? "Webhook preview opgeslagen" : "Webhook preview opgeslagen met meldingen",
        description: source.name,
      });
    },
    onError: (error) => {
      toast({ title: "Webhook preview mislukt", description: error.message, variant: "destructive" });
    },
  });

  const openCreateDialog = () => {
    setEditingSource(null);
    setForm(defaultFormState);
    setDialogOpen(true);
  };

  const openEditDialog = (source: LeadSource) => {
    setEditingSource(source);
    setForm(sourceToForm(source));
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingSource(null);
    setForm(defaultFormState);
  };

  const updateForm = <K extends keyof SourceFormState>(key: K, value: SourceFormState[K]) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const setSourceExpanded = (sourceId: string, open: boolean) => {
    setExpandedSourceIds((current) => {
      if (open) {
        return current.includes(sourceId) ? current : [...current, sourceId];
      }

      return current.filter((id) => id !== sourceId);
    });
  };

  const getSourcePreview = (source: LeadSource) => previewResults[source.id] ?? getLeadSourcePreviewSample(source.extra_config);

  const getPreviewDraft = (source: LeadSource) =>
    previewDrafts[source.id] ?? formatJson(getSourcePreview(source)?.payload ?? getExamplePayload(source));

  const setPreviewDraft = (sourceId: string, value: string) => {
    setPreviewDrafts((current) => ({
      ...current,
      [sourceId]: value,
    }));
  };

  const runPayloadPreview = (source: LeadSource) => {
    try {
      const payload = JSON.parse(getPreviewDraft(source)) as Record<string, unknown>;
      if (!isRecord(payload)) {
        throw new Error("Payload moet een JSON object zijn.");
      }

      previewSourceMutation.mutate({
        payload,
        source,
        useRecentLead: false,
      });
    } catch (error) {
      toast({
        title: "Ongeldige JSON",
        description: error instanceof Error ? error.message : "Controleer de payload en probeer opnieuw.",
        variant: "destructive",
      });
    }
  };

  const getWebhookUrl = (source: LeadSource) => {
    const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/receive-lead`);
    url.searchParams.set("source_key", source.ingest_key);
    url.searchParams.set("api_key", source.api_key);
    return url.toString();
  };

  const getCurlCommand = (source: LeadSource) => {
    const examplePayload = getExamplePayload(source);

    return `curl -X POST '${getWebhookUrl(source)}' -H 'Content-Type: application/json' -d '${JSON.stringify(examplePayload)}'`;
  };

  const getExamplePayloadJson = (source: LeadSource) => JSON.stringify(getExamplePayload(source), null, 2);

  const copyText = async (value: string, successTitle: string) => {
    await navigator.clipboard.writeText(value);
    toast({ title: successTitle });
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Link2 className="h-4 w-4" /> Inkomende Leadbronnen
            </CardTitle>
            <CardDescription>
              Beheer per bron een eigen webhook, ingest-key, defaults voor routing en optionele forwarding naar klant- of BI-systemen.
            </CardDescription>
          </div>
          <Button onClick={openCreateDialog}>
            <Plus className="mr-2 h-4 w-4" /> Bron toevoegen
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex h-24 items-center justify-center">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !sources?.length ? (
            <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
              Nog geen leadbronnen ingesteld. Maak per campagne- of integratietype een eigen bron aan zodat webhook, attributie en forwarding gescheiden blijven.
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {sources.map((source) => {
                const stats = statsBySource.get(source.id) ?? { totalLeads: 0, recentLeads: 0, forwardFailures: 0 };
                const isExpanded = expandedSourceIds.includes(source.id);
                const preview = getSourcePreview(source);
                const previewTestedAt = formatPreviewDate(preview?.tested_at);
                const isPreviewRunning = previewSourceMutation.isPending && previewSourceMutation.variables?.source.id === source.id;
                return (
                  <Collapsible
                    key={source.id}
                    open={isExpanded}
                    onOpenChange={(open) => setSourceExpanded(source.id, open)}
                    className="rounded-xl border p-4"
                  >
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">{source.name}</h3>
                            <Badge variant="outline">{platformLabels[source.platform] ?? source.platform}</Badge>
                            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/70 px-2.5 py-1">
                              <Switch
                                checked={source.is_active}
                                onCheckedChange={(checked) =>
                                  toggleSourceMutation.mutate({ sourceId: source.id, is_active: checked })
                                }
                                disabled={toggleSourceMutation.isPending}
                                aria-label={`${source.name} ${source.is_active ? "pauzeren" : "activeren"}`}
                              />
                              <span className="text-xs font-medium text-foreground">
                                {source.is_active ? "Actief" : "Pauze"}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            `/receive-lead?source_key=...` via slug <code>{source.slug}</code>
                          </p>
                        </div>

                        <div className="flex gap-2">
                          <Button variant="outline" size="icon" onClick={() => openEditDialog(source)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => rotateKeyMutation.mutate({ sourceId: source.id, field: "ingest_key" })}
                            disabled={rotateKeyMutation.isPending}
                          >
                            <RefreshCcw className="h-4 w-4" />
                          </Button>
                          <CollapsibleTrigger asChild>
                            <Button variant="outline" size="icon" aria-label={isExpanded ? "Webhook details inklappen" : "Webhook details uitklappen"}>
                              <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                            </Button>
                          </CollapsibleTrigger>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-sm">
                        <div className="rounded-lg bg-muted/40 p-3">
                          <div className="text-xs text-muted-foreground">Leads totaal</div>
                          <div className="text-xl font-semibold">{stats.totalLeads}</div>
                        </div>
                        <div className="rounded-lg bg-muted/40 p-3">
                          <div className="text-xs text-muted-foreground">Laatste 30d</div>
                          <div className="text-xl font-semibold">{stats.recentLeads}</div>
                        </div>
                        <div className="rounded-lg bg-muted/40 p-3">
                          <div className="text-xs text-muted-foreground">Forward fouten 7d</div>
                          <div className={`text-xl font-semibold ${stats.forwardFailures > 0 ? "text-destructive" : ""}`}>
                            {stats.forwardFailures}
                          </div>
                        </div>
                      </div>

                      <CollapsibleContent className="space-y-4">
                        <div className="space-y-2">
                          <Label className="text-xs text-muted-foreground">Webhook URL</Label>
                          <div className="flex gap-2">
                            <Input readOnly value={getWebhookUrl(source)} className="font-mono text-xs" />
                            <Button variant="outline" size="icon" onClick={() => copyText(getWebhookUrl(source), "Webhook URL gekopieerd")}>
                              <Copy className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Product</Label>
                            <p className="text-sm">{source.default_product ? productLabels[source.default_product] : "Niet ingesteld"}</p>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Kostprijs per lead</Label>
                            <p className="text-sm">€{(source.lead_cost_cents / 100).toFixed(2)}</p>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Laatst bijgewerkt</Label>
                            <p className="text-sm">
                              {formatDistanceToNow(new Date(source.updated_at), { addSuffix: true, locale: nl })}
                            </p>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Meta campagne ID</Label>
                            <p className="text-sm font-mono">{getMetaCampaignId(source.extra_config) ?? "Niet gekoppeld"}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button variant="outline" size="sm" onClick={() => copyText(getCurlCommand(source), "cURL voorbeeld gekopieerd")}>
                            <Copy className="mr-2 h-3.5 w-3.5" /> Kopieer cURL
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => copyText(getExamplePayloadJson(source), "Voorbeeldpayload gekopieerd")}>
                            <Copy className="mr-2 h-3.5 w-3.5" /> Kopieer payload
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyText(source.api_key, "API key gekopieerd")}
                          >
                            <KeyRound className="mr-2 h-3.5 w-3.5" /> Kopieer API key
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => rotateKeyMutation.mutate({ sourceId: source.id, field: "api_key" })}
                            disabled={rotateKeyMutation.isPending}
                          >
                            <RefreshCcw className="mr-2 h-3.5 w-3.5" /> Roteer API key
                          </Button>
                        </div>

                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Label className="text-xs text-muted-foreground">Webhook test & bron-sample</Label>
                            {previewTestedAt ? (
                              <Badge variant="outline">Laatste preview {previewTestedAt}</Badge>
                            ) : null}
                          </div>
                          <Textarea
                            value={getPreviewDraft(source)}
                            onChange={(event) => setPreviewDraft(source.id, event.target.value)}
                            className="min-h-[220px] font-mono text-xs"
                          />
                          <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" onClick={() => runPayloadPreview(source)} disabled={isPreviewRunning}>
                              {isPreviewRunning ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <TestTube2 className="mr-2 h-3.5 w-3.5" />}
                              Preview payload
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => previewSourceMutation.mutate({ source, useRecentLead: true })}
                              disabled={isPreviewRunning}
                            >
                              {isPreviewRunning ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="mr-2 h-3.5 w-3.5" />}
                              Gebruik laatste lead
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPreviewDraft(source.id, getExamplePayloadJson(source))}
                              disabled={isPreviewRunning}
                            >
                              <RefreshCcw className="mr-2 h-3.5 w-3.5" /> Reset naar voorbeeld
                            </Button>
                          </div>
                          <div className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
                            Aanbevolen velden: <code>firstname</code>, <code>lastname</code>, <code>email</code>, <code>phone</code>, <code>postcode</code>.
                            Extra formulierantwoorden stuur je best mee in <code>housing_data</code>.
                            Ook ondersteund als alias: <code>first_name</code>, <code>voornaam</code>, <code>fistname</code>, <code>last_name</code>, <code>surname</code>, <code>postal_code</code>, <code>zipcode</code>, <code>mobile</code> en <code>telephone</code>.
                          </div>
                          {preview ? (
                            <div className="grid gap-3 lg:grid-cols-2">
                              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant={preview.input_errors?.length || preview.validation_errors?.length ? "secondary" : "default"}>
                                    {preview.input_errors?.length || preview.validation_errors?.length ? "Preview met meldingen" : "Preview geldig"}
                                  </Badge>
                                  {preview.mode ? <Badge variant="outline">{preview.mode === "recent_lead" ? "Laatste lead" : "Custom payload"}</Badge> : null}
                                </div>
                                {preview.input_errors?.length ? (
                                  <div className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
                                    {preview.input_errors.join(" | ")}
                                  </div>
                                ) : null}
                                {preview.validation_errors?.length ? (
                                  <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-700">
                                    {preview.validation_errors.join(" | ")}
                                  </div>
                                ) : null}
                                <div className="space-y-1 text-xs">
                                  <div><span className="text-muted-foreground">Naam:</span> {String(preview.normalized_lead?.name ?? "—")}</div>
                                  <div><span className="text-muted-foreground">E-mail:</span> {String(preview.normalized_lead?.email ?? "—")}</div>
                                  <div><span className="text-muted-foreground">Telefoon:</span> {String(preview.normalized_lead?.phone ?? "—")}</div>
                                  <div><span className="text-muted-foreground">Postcode:</span> {String(preview.normalized_lead?.postcode ?? "—")}</div>
                                  <div><span className="text-muted-foreground">Product:</span> {String(preview.normalized_lead?.product ?? "—")}</div>
                                </div>
                              </div>

                              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                                <div className="text-xs font-medium text-foreground">Beschikbare mappingdata</div>
                                <div className="space-y-2 text-xs text-muted-foreground">
                                  <div>
                                    <span className="font-medium text-foreground">housing_data</span>
                                    <pre className="mt-1 overflow-x-auto rounded-md bg-background p-2 text-[11px] leading-5 text-foreground">
                                      <code>{formatJson(preview.normalized_lead?.housing_data ?? {})}</code>
                                    </pre>
                                  </div>
                                  <div>
                                    <span className="font-medium text-foreground">tracking_data</span>
                                    <pre className="mt-1 overflow-x-auto rounded-md bg-background p-2 text-[11px] leading-5 text-foreground">
                                      <code>{formatJson(preview.normalized_lead?.tracking_data ?? {})}</code>
                                    </pre>
                                  </div>
                                  <div>
                                    <span className="font-medium text-foreground">source_payload</span>
                                    <pre className="mt-1 overflow-x-auto rounded-md bg-background p-2 text-[11px] leading-5 text-foreground">
                                      <code>{formatJson(preview.normalized_lead?.source_payload ?? {})}</code>
                                    </pre>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : null}
                        </div>

                        <div className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
                          Alle leads die via deze webhook binnenkomen, worden automatisch aangemaakt als{" "}
                          <span className="font-medium text-foreground">
                            {source.default_product ? productLabels[source.default_product] : productLabels[vastgoedProduct]}
                          </span>.
                        </div>
                      </CollapsibleContent>
                    </div>
                  </Collapsible>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={(open) => (!open ? closeDialog() : setDialogOpen(open))}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="h-4 w-4" />
              {editingSource ? "Leadbron bewerken" : "Nieuwe leadbron"}
            </DialogTitle>
          </DialogHeader>

          <div className="grid gap-6">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Naam</Label>
                <Input value={form.name} onChange={(event) => updateForm("name", event.target.value)} placeholder="Meta - Vastgoed" />
              </div>
              <div className="space-y-2">
                <Label>Product</Label>
                <Select value={form.default_product || vastgoedProduct} onValueChange={(value) => updateForm("default_product", value)}>
                  <SelectTrigger><SelectValue placeholder={productLabels[vastgoedProduct]} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={vastgoedProduct}>{productLabels[vastgoedProduct]}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Kostprijs per lead (€)</Label>
                <Input
                  value={form.lead_cost_eur}
                  onChange={(event) => updateForm("lead_cost_eur", event.target.value)}
                  placeholder="12,50"
                  inputMode="decimal"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Meta campagne ID (optioneel)</Label>
              <Input
                value={form.meta_campaign_id}
                onChange={(event) => updateForm("meta_campaign_id", event.target.value)}
                placeholder="120223344556677889"
              />
              <p className="text-xs text-muted-foreground">
                Vul dit in voor Meta-bronnen waarvan de advertentiekosten automatisch moeten meetellen in <code>META Kosten & ROI</code>.
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-4 text-sm text-muted-foreground">
              Na opslaan genereren we automatisch een unieke webhook voor deze bron. Alle leads die via die webhook binnenkomen, worden automatisch opgeslagen als vastgoed.
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={closeDialog}>Annuleren</Button>
              <Button onClick={() => upsertMutation.mutate()} disabled={upsertMutation.isPending}>
                {upsertMutation.isPending ? "Opslaan..." : editingSource ? "Bron opslaan" : "Bron aanmaken"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
