import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { toast } from "@/hooks/use-toast";
import {
  DEFAULT_WEBHOOK_FIELD_KEYS,
  filterWebhookLeadPayload,
  getWebhookPayloadConfigSummary,
  parseWebhookPayloadConfig,
  serializeWebhookPayloadConfig,
  WEBHOOK_FIELD_OPTIONS,
  type WebhookPayloadConfig,
  type WebhookPayloadFieldKey,
} from "@/lib/webhook-config";
import { Save, Settings2 } from "lucide-react";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type PartnerProductRow = Tables<"partner_products">;
type LeadRow = Pick<
  Tables<"leads">,
  | "campaign_source"
  | "email"
  | "external_lead_id"
  | "first_name"
  | "housing_data"
  | "id"
  | "last_name"
  | "lead_source_id"
  | "name"
  | "phone"
  | "postcode"
  | "product"
  | "source_payload"
  | "tracking_data"
>;

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen & Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getFallbackLead(productValue: string): LeadRow {
  switch (productValue) {
    case "gevelwerken":
      return {
        campaign_source: "Webhook test Gevelwerken",
        email: "webhook-test+gevelwerken@greenflow.local",
        external_lead_id: "webhook_test_gevelwerken_preview",
        first_name: "Webhook",
        housing_data: {
          straatnaam_en_nummer: "Gevelstraat 24",
          city: "Antwerpen",
          "Hoeveel gevels wil je laten renoveren": "2",
        },
        id: "webhook-preview-gevelwerken",
        last_name: "Test Gevelwerken",
        lead_source_id: null,
        name: "Webhook Test Gevelwerken",
        phone: "0470123456",
        postcode: "2000",
        product: "gevelwerken",
        source_payload: {
          adres: "Gevelstraat 24",
          city: "Antwerpen",
          aantal_gevels: "2",
        },
        tracking_data: {
          utm_campaign: "gevel-test",
          platform: "webhook_test",
        },
      };
    case "dakwerken":
      return {
        campaign_source: "Webhook test Dakwerken",
        email: "webhook-test+dakwerken@greenflow.local",
        external_lead_id: "webhook_test_dakwerken_preview",
        first_name: "Webhook",
        housing_data: {
          straatnaam_en_nummer: "Daklaan 11",
          city: "Mechelen",
          "Wat wil je laten uitvoeren": "Dakrenovatie",
        },
        id: "webhook-preview-dakwerken",
        last_name: "Test Dakwerken",
        lead_source_id: null,
        name: "Webhook Test Dakwerken",
        phone: "0470123456",
        postcode: "2800",
        product: "dakwerken",
        source_payload: {
          adres: "Daklaan 11",
          city: "Mechelen",
          dak_type: "hellend",
        },
        tracking_data: {
          utm_campaign: "dak-test",
          platform: "webhook_test",
        },
      };
    default:
      return {
        campaign_source: `Webhook test ${productLabels[productValue] ?? productValue}`,
        email: "webhook-test@greenflow.local",
        external_lead_id: "webhook_test_preview",
        first_name: "Webhook",
        housing_data: {
          straatnaam_en_nummer: "Voorbeeldstraat 14",
          city: "Gent",
        },
        id: "webhook-preview-default",
        last_name: "Test",
        lead_source_id: null,
        name: "Webhook Test Lead",
        phone: "0470123456",
        postcode: "9000",
        product: productValue,
        source_payload: {
          adres: "Voorbeeldstraat 14",
          city: "Gent",
        },
        tracking_data: {
          utm_campaign: "webhook-test",
          platform: "webhook_test",
        },
      };
  }
}

function formatJson(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function groupFields(internalOnly: boolean) {
  return WEBHOOK_FIELD_OPTIONS.filter((field) => field.internalOnly === internalOnly);
}

export function WebhookConfigDialog({
  onOpenChange,
  open,
  product,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  product: PartnerProductRow | null;
}) {
  const queryClient = useQueryClient();
  const [configState, setConfigState] = useState<WebhookPayloadConfig>(parseWebhookPayloadConfig(null));

  useEffect(() => {
    setConfigState(parseWebhookPayloadConfig(product?.webhook_config ?? null));
  }, [product]);

  const { data: sampleLead } = useQuery({
    queryKey: ["webhook-config-sample", product?.product],
    enabled: open && !!product?.product,
    queryFn: async () => {
      if (!product?.product) return null;
      const { data, error } = await supabase
        .from("leads")
        .select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, external_lead_id, housing_data, tracking_data, source_payload, lead_source_id")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("product", product.product)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

  const previewLead = useMemo(
    () => (sampleLead && isRecord(sampleLead) ? sampleLead : getFallbackLead(product?.product ?? "vochtbestrijding")),
    [product?.product, sampleLead],
  );
  const previewPayload = useMemo(
    () => ({ lead: filterWebhookLeadPayload(previewLead as Record<string, unknown>, configState) }),
    [configState, previewLead],
  );
  const summary = useMemo(() => getWebhookPayloadConfigSummary(configState), [configState]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");
      const { error } = await supabase
        .from("partner_products")
        .update({ webhook_config: serializeWebhookPayloadConfig(configState) as Json })
        .eq("id", product.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
      toast({ title: "Webhook payload opgeslagen" });
    },
    onError: (error) => {
      toast({ title: "Opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  const toggleField = (field: WebhookPayloadFieldKey, checked: boolean) => {
    setConfigState((current) => {
      const nextFields = checked
        ? Array.from(new Set([...current.included_fields, field]))
        : current.included_fields.filter((entry) => entry !== field);

      return {
        ...current,
        included_fields: nextFields,
      };
    });
  };

  const summaryVariant = summary.variant as BadgeProps["variant"];
  const internalFieldsEnabled = configState.included_fields.filter((field) =>
    WEBHOOK_FIELD_OPTIONS.find((option) => option.key === field)?.internalOnly,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="h-4 w-4" />
            Webhook payload
          </DialogTitle>
          <DialogDescription>
            Kies per sector welke velden echt naar de klantwebhook vertrekken. Zo houd je interne tracking en brondata uit klantpayloads.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
          <div className="space-y-5">
            <div className="grid gap-3 rounded-lg border bg-muted/20 p-4 md:grid-cols-2">
              <div>
                <p className="text-sm text-muted-foreground">Sector</p>
                <p className="font-medium text-foreground">{product ? productLabels[product.product] ?? product.product : "—"}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Huidige modus</p>
                <div className="mt-2 flex items-center gap-2">
                  <Badge variant={summaryVariant}>{summary.label}</Badge>
                  <span className="text-xs text-muted-foreground">{summary.description}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Webhook payload modus</Label>
              <Select
                value={configState.mode}
                onValueChange={(value) =>
                  setConfigState((current) => ({
                    ...current,
                    mode: value === "selected" ? "selected" : "legacy",
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="legacy">Alle huidige velden (legacy)</SelectItem>
                  <SelectItem value="selected">Alleen gekozen velden</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                `Legacy` behoudt exact het huidige gedrag. `Alleen gekozen velden` laat enkel de aangeduide top-level velden door.
              </p>
            </div>

            {configState.mode === "selected" ? (
              <div className="space-y-4">
                <div className="rounded-lg border bg-muted/20 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Aanbevolen klantvelden</p>
                      <p className="text-xs text-muted-foreground">Dit zijn de velden die meestal veilig zijn om extern door te sturen.</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setConfigState((current) => ({
                          ...current,
                          included_fields: [...DEFAULT_WEBHOOK_FIELD_KEYS],
                        }))
                      }
                    >
                      Herstel klantveilige set
                    </Button>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {groupFields(false).map((field) => {
                      const checked = configState.included_fields.includes(field.key);
                      const sampleValue = (previewLead as Record<string, unknown>)[field.key];

                      return (
                        <label key={field.key} className="flex items-start gap-3 rounded-lg border bg-background p-3">
                          <Checkbox checked={checked} onCheckedChange={(nextChecked) => toggleField(field.key, nextChecked === true)} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium">{field.label}</span>
                              <code className="text-xs text-muted-foreground">{field.key}</code>
                            </div>
                            <p className="text-xs text-muted-foreground">{field.description}</p>
                            {sampleValue !== undefined ? (
                              <p className="mt-1 truncate text-xs text-muted-foreground">Voorbeeld: {typeof sampleValue === "string" ? sampleValue : formatJson(sampleValue)}</p>
                            ) : null}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                  <p className="text-sm font-medium text-amber-800">Interne velden</p>
                  <p className="mb-3 text-xs text-amber-700">
                    Zet deze alleen aan als de klant ze echt nodig heeft. Hier zitten campagne- en trackinggegevens tussen.
                  </p>
                  <div className="grid gap-3 md:grid-cols-2">
                    {groupFields(true).map((field) => {
                      const checked = configState.included_fields.includes(field.key);
                      const sampleValue = (previewLead as Record<string, unknown>)[field.key];

                      return (
                        <label key={field.key} className="flex items-start gap-3 rounded-lg border bg-background p-3">
                          <Checkbox checked={checked} onCheckedChange={(nextChecked) => toggleField(field.key, nextChecked === true)} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium">{field.label}</span>
                              <code className="text-xs text-muted-foreground">{field.key}</code>
                            </div>
                            <p className="text-xs text-muted-foreground">{field.description}</p>
                            {sampleValue !== undefined ? (
                              <p className="mt-1 truncate text-xs text-muted-foreground">Voorbeeld: {typeof sampleValue === "string" ? sampleValue : formatJson(sampleValue)}</p>
                            ) : null}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {configState.mode === "selected" && configState.included_fields.length === 0 ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                Selecteer minstens één veld voor de uitgaande webhookpayload.
              </div>
            ) : null}

            {configState.mode === "selected" && internalFieldsEnabled.length > 0 ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-800">
                Interne velden actief: {internalFieldsEnabled.join(", ")}.
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Sluiten
              </Button>
              <Button
                type="button"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending || (configState.mode === "selected" && configState.included_fields.length === 0)}
              >
                <Save className="mr-2 h-4 w-4" />
                {saveMutation.isPending ? "Opslaan..." : "Opslaan"}
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/20 p-4">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Voorbeeld wat de klant ontvangt</p>
              <pre className="mt-3 overflow-x-auto rounded-lg border bg-background p-3 text-xs leading-5 text-foreground">
                <code>{formatJson(previewPayload)}</code>
              </pre>
              <p className="mt-3 text-xs text-muted-foreground">
                Preview gebruikt {sampleLead ? "de meest recente lead voor deze sector" : "voorbeelddata voor deze sector"}.
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
