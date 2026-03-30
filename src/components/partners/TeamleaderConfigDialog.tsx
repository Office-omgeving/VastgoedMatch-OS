import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { TemplateVariablePicker, type TemplateVariableSection } from "@/components/partners/TemplateVariablePicker";
import { toast } from "@/hooks/use-toast";
import { getLatestPreviewSource } from "@/lib/lead-source-preview";
import {
  parseTeamleaderDeliveryConfig,
  resolveTeamleaderSharedConfig,
  serializeTeamleaderDeliveryConfig,
  serializeTeamleaderSharedConfig,
  type TeamleaderCustomFieldMapping,
} from "@/lib/teamleader-config";
import { Copy, ExternalLink, Loader2, RefreshCw, TestTube2, Unplug } from "lucide-react";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type PartnerProductRow = Tables<"partner_products">;
type PartnerRow = Pick<Tables<"partners">, "id" | "name" | "teamleader_connection_config">;
type PartnerProductWithPartner = PartnerProductRow & { partners?: PartnerRow | null };
type LeadRow = Tables<"leads">;

type TeamleaderOption = {
  id: string;
  name: string;
};

type TeamleaderMetadata = {
  account: {
    email: string | null;
    name: string | null;
  };
  custom_fields: TeamleaderCustomFieldDefinition[];
  departments: TeamleaderOption[];
  phases: TeamleaderOption[];
  sources: TeamleaderOption[];
  users: TeamleaderOption[];
};

type TeamleaderCustomFieldOption = {
  id: string;
  value: string;
};

type TeamleaderCustomFieldDefinition = {
  configuration?: {
    extra_option_allowed?: boolean;
    options?: TeamleaderCustomFieldOption[];
  };
  context: string;
  group?: string | null;
  id: string;
  label: string;
  required?: boolean;
  type: string;
};

type TeamleaderTestResult = {
  contact_id: string | null;
  created_scopes: string[];
  deal_id: string | null;
  success: boolean;
  test_lead: {
    address: string | null;
    email: string | null;
    extra_information: string | null;
    city: string | null;
    name: string;
    phone: string | null;
    postcode: string;
  };
};

type OnboardingResponse = {
  onboarding_link: string;
  partner_name: string;
  token: string;
};

type TeamleaderAuditConflictGroup = {
  account_uuid: string;
  partners: Array<{
    connected_at: string | null;
    health_status: string | null;
    is_current_partner: boolean;
    partner_id: string;
    partner_name: string | null;
    products: string[];
  }>;
};

type TeamleaderConfigForm = {
  access_token: string;
  account_email: string;
  account_name: string;
  account_uuid: string;
  client_id: string;
  client_secret: string;
  conflict_detected_at: string;
  conflict_partner_name: string;
  conflict_partner_product: string;
  connected_at: string;
  custom_field_mappings: TeamleaderCustomFieldMapping[];
  deal_title_template: string;
  department_id: string;
  enabled: boolean;
  health_status: "" | "healthy" | "refresh_failed" | "reauth_required" | "account_conflict";
  last_token_error: string;
  phase_id: string;
  remarks_template: string;
  refresh_token: string;
  responsible_user_id: string;
  scopes: string[];
  source_id: string;
  source_label: string;
  token_expires_at: string;
};

const TEAMLEADER_SCOPES = ["contacts", "deals"] as const;

const LEGACY_DEFAULT_REMARKS_TEMPLATE = [
  "Lead: {{name}}",
  "E-mail: {{email}}",
  "Telefoon: {{phone}}",
  "Postcode: {{postcode}}",
  "Product: {{product}}",
  "Campagnebron: {{campaign_source}}",
  "TestAannemer lead-ID: {{lead_id}}",
  "",
  "Extra info:",
  "{{housing_data}}",
  "",
  "Tracking:",
  "{{tracking_data}}",
].join("\n");

const PREVIOUS_DEFAULT_REMARKS_TEMPLATE = [
  "Contactgegevens",
  "Lead: {{name}}",
  "E-mail: {{email}}",
  "Telefoon: {{phone}}",
  "Postcode: {{postcode}}",
  "Product: {{product}}",
  "",
  "Woninggegevens",
  "{{housing_data}}",
  "",
  "Tracking",
  "{{tracking_data}}",
].join("\n");

const DEFAULT_REMARKS_TEMPLATE = [
  "Lead: {{name}}",
  "",
  "E-mail: {{email}}",
  "",
  "Telefoon: {{phone}}",
  "",
  "Postcode: {{postcode}}",
  "",
  "Product: {{product}}",
  "",
  "Woningdata:",
  "",
  "{{housing_data}}",
].join("\n");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeRemarksTemplate(template: string | null | undefined) {
  const trimmed = template?.trim() ?? "";
  if (!trimmed) return null;
  if (trimmed === LEGACY_DEFAULT_REMARKS_TEMPLATE || trimmed === PREVIOUS_DEFAULT_REMARKS_TEMPLATE) {
    return DEFAULT_REMARKS_TEMPLATE;
  }
  return trimmed;
}

function normalizeScopes(scopes: string[]) {
  const normalized = scopes
    .map((scope) => scope.trim().toLowerCase())
    .filter(Boolean);

  if (normalized.includes("deals") && !normalized.includes("contacts")) {
    normalized.unshift("contacts");
  }

  return Array.from(new Set(normalized));
}

function buildSampleHousingData(productValue: string) {
  switch (productValue) {
    case "dakwerken":
      return {
        straatnaam_en_nummer: "Voorbeeldstraat 14",
        city: "Gent",
        daktype: "Hellend dak",
        project: "Dakrenovatie",
      };
    case "gevelwerken":
      return {
        straatnaam_en_nummer: "Voorbeeldstraat 14",
        city: "Gent",
        geveltype: "Crepi",
        project: "Gevelisolatie",
      };
    case "ramen_en_deuren":
      return {
        straatnaam_en_nummer: "Voorbeeldstraat 14",
        city: "Gent",
        materiaal: "PVC",
        project: "Ramen vervangen",
      };
    case "vochtbestrijding":
      return {
        straatnaam_en_nummer: "Voorbeeldstraat 14",
        city: "Gent",
        "Waar bevindt zich het vochtprobleem": "Kelder",
        probleemtype: "Opstijgend vocht",
      };
    default:
      return {
        straatnaam_en_nummer: "Voorbeeldstraat 14",
        city: "Gent",
        project: "Voorbeeldproject",
      };
  }
}

function parseConfig(value: Json): TeamleaderConfigForm {
  const shared = resolveTeamleaderSharedConfig(value, value);
  const delivery = parseTeamleaderDeliveryConfig(value);
  return {
    access_token: shared.access_token,
    account_email: shared.account_email,
    account_name: shared.account_name,
    account_uuid: shared.account_uuid,
    client_id: shared.client_id,
    client_secret: shared.client_secret,
    conflict_detected_at: shared.conflict_detected_at,
    conflict_partner_name: shared.conflict_partner_name,
    conflict_partner_product: shared.conflict_partner_product,
    connected_at: shared.connected_at,
    custom_field_mappings: delivery.custom_field_mappings,
    deal_title_template: delivery.deal_title_template || "{{product}} lead - {{name}} - {{postcode}}",
    department_id: delivery.department_id,
    enabled: delivery.enabled,
    health_status: shared.health_status,
    last_token_error: shared.last_token_error,
    phase_id: delivery.phase_id,
    remarks_template: normalizeRemarksTemplate(delivery.remarks_template) ?? DEFAULT_REMARKS_TEMPLATE,
    refresh_token: shared.refresh_token,
    responsible_user_id: delivery.responsible_user_id,
    scopes: normalizeScopes(delivery.scopes),
    source_id: delivery.source_id,
    source_label: delivery.source_label,
    token_expires_at: shared.token_expires_at,
  };
}

function parseConfigFromParts(sharedValue: Json, deliveryValue: Json): TeamleaderConfigForm {
  const shared = resolveTeamleaderSharedConfig(sharedValue, deliveryValue);
  const delivery = parseTeamleaderDeliveryConfig(deliveryValue);
  return parseConfig({
    ...shared,
    ...delivery,
  });
}

function mergeEditableFields(base: TeamleaderConfigForm, form: TeamleaderConfigForm): TeamleaderConfigForm {
  return {
    ...base,
    client_id: form.client_id,
    client_secret: form.client_secret,
    custom_field_mappings: form.custom_field_mappings,
    deal_title_template: form.deal_title_template,
    department_id: form.department_id,
    enabled: form.enabled,
    phase_id: form.phase_id,
    remarks_template: form.remarks_template,
    responsible_user_id: form.responsible_user_id,
    scopes: form.scopes,
    source_id: form.source_id,
    source_label: form.source_label,
  };
}

function renderTemplatePreview(template: string, values: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`{{\\s*${key}\\s*}}`, "gi"), value);
  }
  return result
    .replace(/{{\s*[^}]+\s*}}/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toTemplateValue(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return null;
}

function humanizeFieldLabel(label: string) {
  const normalized = label.replace(/[_-]+/g, " ").trim();
  if (!normalized) return label;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function formatStructuredLines(value: unknown, path: string[] = []): string[] {
  const displayValue = toTemplateValue(value);
  if (displayValue != null) {
    return path.length ? [`${path.join(" ")}: ${displayValue}`] : [displayValue];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => formatStructuredLines(entry, path));
  }

  if (isRecord(value)) {
    return Object.entries(value).flatMap(([key, entry]) =>
      formatStructuredLines(entry, [...path, humanizeFieldLabel(key)])
    );
  }

  const fallback = String(value ?? "").trim();
  if (!fallback) return [];
  return path.length ? [`${path.join(" ")}: ${fallback}`] : [fallback];
}

function formatStructuredBlock(value: unknown) {
  const lines = formatStructuredLines(value);
  return lines.length ? lines.join("\n\n") : "";
}

function collectNestedTemplateValues(prefix: string, value: unknown, values: Record<string, string>) {
  const displayValue = toTemplateValue(value);
  if (displayValue != null) {
    values[prefix] = displayValue;
    return;
  }

  if (Array.isArray(value)) {
    const block = formatStructuredBlock(value);
    if (block) values[prefix] = block;
    return;
  }

  if (!isRecord(value)) return;

  Object.entries(value).forEach(([key, entry]) => {
    collectNestedTemplateValues(`${prefix}.${key}`, entry, values);
  });
}

function buildTemplateValues(sampleLead: LeadRow | null, productValue: string, sourceLabel: string) {
  const sampleHousingData = isRecord(sampleLead?.housing_data)
    ? sampleLead.housing_data
    : buildSampleHousingData(productValue);
  const sampleTrackingData = isRecord(sampleLead?.tracking_data)
    ? sampleLead.tracking_data
    : {
      utm_campaign: "voorjaar-vocht",
      platform: "meta",
    };
  const sampleSourcePayload = isRecord(sampleLead?.source_payload)
    ? sampleLead.source_payload
    : {
      adres: "Voorbeeldstraat 14",
      city: "Gent",
      custom_field: "Waarde uit Zap",
    };

  const values: Record<string, string> = {
    campaign_source: sampleLead?.campaign_source ?? "Campagne Voorjaar",
    email: sampleLead?.email ?? "jan@example.be",
    external_lead_id: sampleLead?.external_lead_id ?? "zap_123456",
    first_name: sampleLead?.first_name ?? "Jan",
    housing_data: formatStructuredBlock(sampleHousingData),
    last_name: sampleLead?.last_name ?? "Jansen",
    lead_id: sampleLead?.id ?? "68a1b159-123c-4f6b-a274-ffc5d025efda",
    lead_source: sourceLabel || "VastgoedMatch OS",
    name: sampleLead?.name ?? "Jan Jansen",
    partner: "Voorbeeldpartner",
    phone: sampleLead?.phone ?? "+32494906330",
    postcode: sampleLead?.postcode ?? "9000",
    product: productValue,
    source_payload: formatStructuredBlock(sampleSourcePayload),
    tracking_data: formatStructuredBlock(sampleTrackingData),
  };

  collectNestedTemplateValues("housing_data", sampleHousingData, values);
  collectNestedTemplateValues("tracking_data", sampleTrackingData, values);
  collectNestedTemplateValues("source_payload", sampleSourcePayload, values);

  return values;
}

function collectTemplateVariableItems(prefix: string, value: unknown) {
  const items = new Map<string, { description: string; sampleValue?: string }>();

  const walk = (path: string, entry: unknown) => {
    const displayValue = toTemplateValue(entry);
    if (displayValue != null) {
      items.set(`{{${path}}}`, {
        description: humanizeFieldLabel(path.split(".").slice(1).join(" ")),
        sampleValue: displayValue,
      });
      return;
    }

    if (Array.isArray(entry)) {
      const block = formatStructuredBlock(entry);
      if (block) {
        items.set(`{{${path}}}`, {
          description: humanizeFieldLabel(path.split(".").slice(1).join(" ")),
          sampleValue: block.replace(/\n+/g, " ").trim(),
        });
      }
      return;
    }

    if (!isRecord(entry)) return;

    Object.entries(entry).forEach(([key, nestedValue]) => {
      walk(`${path}.${key}`, nestedValue);
    });
  };

  if (value !== undefined && value !== null) {
    walk(prefix, value);
  }

  return Array.from(items.entries())
    .map(([placeholder, item]) => ({
      placeholder,
      description: item.description,
      sampleValue: item.sampleValue,
    }))
    .sort((a, b) => a.placeholder.localeCompare(b.placeholder));
}

function buildSyntheticCustomFieldDefinition(mapping: TeamleaderCustomFieldMapping): TeamleaderCustomFieldDefinition {
  return {
    context: mapping.definition_context || mapping.target,
    id: mapping.definition_id,
    label: mapping.definition_label || mapping.definition_id,
    type: mapping.definition_type || "single_line",
  };
}

function getCustomFieldTargetLabel(target: "contact" | "deal") {
  return target === "contact" ? "Contact" : "Deal";
}

function getCustomFieldTypeLabel(type: string) {
  switch (type) {
    case "boolean":
      return "Ja/Nee";
    case "date":
      return "Datum";
    case "email":
      return "E-mail";
    case "integer":
      return "Geheel getal";
    case "money":
      return "Bedrag";
    case "multi_line":
      return "Meerdere regels";
    case "multi_select":
      return "Meerdere keuzes";
    case "number":
      return "Nummer";
    case "single_line":
      return "Tekst";
    case "single_select":
      return "Keuze";
    case "telephone":
      return "Telefoon";
    case "url":
      return "URL";
    default:
      return type;
  }
}

function getCustomFieldValueHint(definition: TeamleaderCustomFieldDefinition | undefined) {
  if (!definition) return "Gebruik placeholders of vaste tekst.";

  switch (definition.type) {
    case "boolean":
      return "Gebruik `ja` / `nee`, `true` / `false` of `1` / `0`.";
    case "integer":
    case "number":
    case "money":
      return "Gebruik een numerieke waarde of een placeholder die een getal rendert.";
    case "multi_select":
      return "Gebruik komma's tussen meerdere waarden of JSON zoals `[\"A\",\"B\"]`.";
    case "company":
    case "contact":
    case "product":
    case "user":
      return "Gebruik een Teamleader referentie als JSON zoals `{\"type\":\"user\",\"id\":\"...\"}`.";
    default:
      return "Gebruik placeholders of vaste tekst.";
  }
}

function TeamleaderStatusBadge({ form }: { form: TeamleaderConfigForm }) {
  if (!form.enabled) {
    return <Badge variant="secondary">Uit</Badge>;
  }
  if (form.health_status === "account_conflict") {
    return <Badge variant="destructive">Accountconflict</Badge>;
  }
  if (form.health_status === "reauth_required") {
    return <Badge variant="destructive">Opnieuw verbinden</Badge>;
  }
  if (form.health_status === "refresh_failed") {
    return <Badge variant="outline">Refresh fout</Badge>;
  }
  if (form.access_token) {
    return <Badge>Verbonden</Badge>;
  }
  return <Badge variant="outline">Nog niet verbonden</Badge>;
}

export function TeamleaderConfigDialog({
  limitedMode = false,
  onOpenChange,
  open,
  product,
}: {
  limitedMode?: boolean;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  product: PartnerProductWithPartner | null;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<TeamleaderConfigForm>(() => parseConfig({} as Json));
  const [auditConflicts, setAuditConflicts] = useState<TeamleaderAuditConflictGroup[]>([]);
  const [metadata, setMetadata] = useState<TeamleaderMetadata | null>(null);
  const [lastTestResult, setLastTestResult] = useState<TeamleaderTestResult | null>(null);
  const [latestOnboardingLink, setLatestOnboardingLink] = useState("");
  const dealTitleInputRef = useRef<HTMLInputElement | null>(null);
  const remarksTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const includesDeals = form.scopes.includes("deals");
  const includesContacts = form.scopes.includes("contacts");
  const invalidateTeamleaderQueries = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
    queryClient.invalidateQueries({ queryKey: ["portal-partner-products", product?.partner_id] });
    queryClient.invalidateQueries({ queryKey: ["partner", product?.partner_id] });
    queryClient.invalidateQueries({ queryKey: ["portal-partner", product?.partner_id] });
  }, [product?.partner_id, queryClient]);

  const redirectUri = useMemo(
    () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/teamleader-oauth?action=callback`,
    [],
  );
  const { data: leadSources } = useQuery({
    queryKey: ["teamleader-template-lead-sources", product?.product],
    enabled: open && !!product?.product && !limitedMode,
    queryFn: async () => {
      if (!product?.product) return [];
      const { data, error } = await supabase
        .from("lead_sources")
        .select("id, name, default_product, extra_config")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("default_product", product.product)
        .order("name");

      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: sampleLead } = useQuery({
    queryKey: ["teamleader-template-sample", product?.product],
    enabled: open && !!product?.product && !limitedMode,
    queryFn: async () => {
      if (!product?.product) return null;
      const { data, error } = await supabase
        .from("leads")
        .select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, external_lead_id, housing_data, tracking_data, source_payload")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("product", product.product)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });
  const previewSampleLead = useMemo(
    () => getLatestPreviewSource(leadSources)?.sampleLead ?? null,
    [leadSources],
  );
  const resolvedSampleLead = previewSampleLead ?? sampleLead;
  const templateValues = useMemo(
    () => buildTemplateValues(resolvedSampleLead, product?.product ?? "product", form.source_label),
    [form.source_label, product?.product, resolvedSampleLead],
  );
  const templatePreview = useMemo(() => {
    const template = form.deal_title_template || "{{product}} lead - {{name}} - {{postcode}}";
    return renderTemplatePreview(template, templateValues);
  }, [form.deal_title_template, templateValues]);
  const remarksPreview = useMemo(() => {
    return renderTemplatePreview(form.remarks_template, templateValues);
  }, [form.remarks_template, templateValues]);

  const variableSections = useMemo<TemplateVariableSection[]>(() => {
    const coreSection: TemplateVariableSection = {
      title: "Basisvelden",
      description: "Altijd beschikbaar voor Teamleader templates.",
      items: [
        { placeholder: "{{name}}", description: "Volledige naam", sampleValue: templateValues.name },
        { placeholder: "{{first_name}}", description: "Voornaam", sampleValue: templateValues.first_name },
        { placeholder: "{{last_name}}", description: "Achternaam", sampleValue: templateValues.last_name },
        { placeholder: "{{email}}", description: "E-mailadres", sampleValue: templateValues.email },
        { placeholder: "{{phone}}", description: "Telefoonnummer", sampleValue: templateValues.phone },
        { placeholder: "{{postcode}}", description: "Postcode", sampleValue: templateValues.postcode },
        { placeholder: "{{product}}", description: "Product", sampleValue: templateValues.product },
        { placeholder: "{{campaign_source}}", description: "Campagnebron", sampleValue: templateValues.campaign_source },
        { placeholder: "{{lead_source}}", description: "Vrij label / bron", sampleValue: templateValues.lead_source },
        { placeholder: "{{lead_id}}", description: "Interne lead-ID", sampleValue: templateValues.lead_id },
        { placeholder: "{{external_lead_id}}", description: "Externe lead-ID", sampleValue: templateValues.external_lead_id },
        { placeholder: "{{partner}}", description: "Partnernaam", sampleValue: templateValues.partner },
      ],
    };

    const sections: TemplateVariableSection[] = [coreSection];

    const housingItems = [
      { placeholder: "{{housing_data}}", description: "Volledig blok woningdata", sampleValue: templateValues.housing_data },
      ...collectTemplateVariableItems("housing_data", resolvedSampleLead?.housing_data ?? {
        ...buildSampleHousingData(product?.product ?? "product"),
      }),
    ];
    sections.push({
      title: "Woningdata",
      description: "Velden uit `housing_data` of genormaliseerde webhookvelden.",
      items: housingItems,
    });

    const trackingItems = [
      { placeholder: "{{tracking_data}}", description: "Volledig blok tracking", sampleValue: templateValues.tracking_data },
      ...collectTemplateVariableItems("tracking_data", resolvedSampleLead?.tracking_data ?? { utm_campaign: "voorjaar-vocht" }),
    ];
    sections.push({
      title: "Tracking",
      description: "Attributievelden die we apart capteren.",
      items: trackingItems,
    });

    const sourcePayloadItems = [
      { placeholder: "{{source_payload}}", description: "Volledige ruwe webhookpayload", sampleValue: templateValues.source_payload },
      ...collectTemplateVariableItems("source_payload", resolvedSampleLead?.source_payload ?? {
        adres: "Voorbeeldstraat 14",
        city: "Gent",
        custom_field: "Waarde uit Zap",
      }),
    ];
    sections.push({
      title: "Webhook bronvelden",
      description: previewSampleLead
        ? "Dit zijn velden uit de laatst opgeslagen webhook preview voor dit product."
        : resolvedSampleLead
          ? "Dit zijn velden uit de meest recente lead voor dit product."
          : "Dit zijn voorbeeldvelden. Zodra er leads of een webhook preview zijn, tonen we hier echte webhookvelden.",
      items: sourcePayloadItems,
    });

    return sections;
  }, [previewSampleLead, product?.product, resolvedSampleLead, templateValues]);
  const customFieldDefinitions = useMemo(() => {
    const definitions = [...(metadata?.custom_fields ?? [])];

    form.custom_field_mappings.forEach((mapping) => {
      if (!definitions.some((definition) => definition.id === mapping.definition_id)) {
        definitions.push(buildSyntheticCustomFieldDefinition(mapping));
      }
    });

    return definitions.sort((left, right) => left.label.localeCompare(right.label, "nl-BE"));
  }, [form.custom_field_mappings, metadata?.custom_fields]);
  const customFieldDefinitionsByTarget = useMemo(() => ({
    contact: customFieldDefinitions.filter((definition) => definition.context === "contact"),
    deal: customFieldDefinitions.filter((definition) => definition.context === "deal"),
  }), [customFieldDefinitions]);

  const updateField = <K extends keyof TeamleaderConfigForm>(key: K, value: TeamleaderConfigForm[K]) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const toggleScope = (scope: "contacts" | "deals", checked: boolean) => {
    setForm((current) => {
      const currentScopes = normalizeScopes(current.scopes);

      if (scope === "contacts") {
        return {
          ...current,
          scopes: checked ? normalizeScopes([...currentScopes, "contacts"]) : [],
        };
      }

      return {
        ...current,
        scopes: checked
          ? normalizeScopes([...currentScopes, "contacts", "deals"])
          : currentScopes.filter((entry) => entry !== "deals"),
      };
    });
  };

  const insertPlaceholder = (field: "deal_title_template" | "remarks_template", placeholder: string) => {
    const target = field === "deal_title_template" ? dealTitleInputRef.current : remarksTextareaRef.current;

    setForm((current) => {
      const currentValue = current[field];
      const start = target?.selectionStart ?? currentValue.length;
      const end = target?.selectionEnd ?? currentValue.length;
      const nextValue = `${currentValue.slice(0, start)}${placeholder}${currentValue.slice(end)}`;

      return {
        ...current,
        [field]: nextValue,
      };
    });

    requestAnimationFrame(() => {
      if (!target) return;
      const cursor = (target.selectionStart ?? 0) + placeholder.length;
      target.focus();
      target.setSelectionRange(cursor, cursor);
    });
  };

  const addCustomFieldMapping = (target: "contact" | "deal") => {
    const [definition] = customFieldDefinitionsByTarget[target];
    if (!definition) return;

    setForm((current) => ({
      ...current,
      custom_field_mappings: [
        ...current.custom_field_mappings,
        {
          definition_context: definition.context,
          definition_id: definition.id,
          definition_label: definition.label,
          definition_type: definition.type,
          id: crypto.randomUUID(),
          target,
          value_template: "",
        },
      ],
    }));
  };

  const updateCustomFieldMapping = (
    mappingId: string,
    updater: (mapping: TeamleaderCustomFieldMapping) => TeamleaderCustomFieldMapping,
  ) => {
    setForm((current) => ({
      ...current,
      custom_field_mappings: current.custom_field_mappings.map((mapping) => (
        mapping.id === mappingId ? updater(mapping) : mapping
      )),
    }));
  };

  const removeCustomFieldMapping = (mappingId: string) => {
    setForm((current) => ({
      ...current,
      custom_field_mappings: current.custom_field_mappings.filter((mapping) => mapping.id !== mappingId),
    }));
  };

  const loadCurrentConfig = useCallback(async () => {
    if (!product) throw new Error("Geen partnerproduct geselecteerd");
    const { data, error } = await supabase
      .from("partner_products")
      .select("teamleader_config, partners!inner(id, name, teamleader_connection_config)")
      .eq("id", product.id)
      .single();

    if (error) throw error;
    const sharedConfig = resolveTeamleaderSharedConfig(data.partners.teamleader_connection_config, data.teamleader_config);
    return {
      form: parseConfigFromParts(data.partners.teamleader_connection_config, data.teamleader_config),
      partner: data.partners as PartnerRow,
      sharedConfig,
    };
  }, [product]);

  const persistConfig = async () => {
    if (!product) throw new Error("Geen partnerproduct geselecteerd");
    const { form: latestConfig, sharedConfig } = await loadCurrentConfig();
    const nextConfig = mergeEditableFields(latestConfig, form);

    const { error: partnerError } = await supabase
      .from("partners")
      .update({
        teamleader_connection_config: serializeTeamleaderSharedConfig({
          access_token: nextConfig.access_token,
          account_email: nextConfig.account_email,
          account_name: nextConfig.account_name,
          account_uuid: sharedConfig.account_uuid,
          client_id: nextConfig.client_id,
          client_secret: nextConfig.client_secret,
          conflict_account_uuid: sharedConfig.conflict_account_uuid,
          conflict_detected_at: sharedConfig.conflict_detected_at,
          conflict_partner_id: sharedConfig.conflict_partner_id,
          conflict_partner_name: sharedConfig.conflict_partner_name,
          conflict_partner_product: sharedConfig.conflict_partner_product,
          connected_at: nextConfig.connected_at,
          health_status: sharedConfig.health_status,
          last_token_check_at: sharedConfig.last_token_check_at,
          last_token_error: sharedConfig.last_token_error,
          last_token_error_at: sharedConfig.last_token_error_at,
          last_token_refresh_at: sharedConfig.last_token_refresh_at,
          oauth_state: sharedConfig.oauth_state,
          oauth_state_created_at: sharedConfig.oauth_state_created_at,
          reauth_required_at: sharedConfig.reauth_required_at,
          refresh_token: nextConfig.refresh_token,
          token_expires_at: nextConfig.token_expires_at,
          user_uuid: sharedConfig.user_uuid,
        }),
      })
      .eq("id", product.partner_id)
      .eq("app_namespace", APP_RECORD_NAMESPACE);

    if (partnerError) throw partnerError;

    const { error: productError } = await supabase
      .from("partner_products")
      .update({
        teamleader_config: serializeTeamleaderDeliveryConfig({
          custom_field_mappings: nextConfig.custom_field_mappings,
          deal_title_template: nextConfig.deal_title_template,
          department_id: nextConfig.department_id,
          enabled: nextConfig.enabled,
          phase_id: nextConfig.phase_id,
          remarks_template: nextConfig.remarks_template,
          responsible_user_id: nextConfig.responsible_user_id,
          scopes: normalizeScopes(nextConfig.scopes),
          source_id: nextConfig.source_id,
          source_label: nextConfig.source_label,
        }),
      })
      .eq("id", product.id);

    if (productError) throw productError;

    setForm(nextConfig);
    return nextConfig;
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");
      if (form.enabled && (!form.client_id.trim() || !form.client_secret.trim())) {
        throw new Error("Client ID en Client Secret zijn verplicht zodra Teamleader actief is");
      }
      if (form.enabled && !form.scopes.includes("contacts")) {
        throw new Error("Selecteer minstens de scope Contacts. Zet Deals alleen aan als je ook een deal wilt aanmaken.");
      }

      await persistConfig();
    },
    onSuccess: () => {
      invalidateTeamleaderQueries();
      toast({ title: "Teamleader instellingen opgeslagen" });
    },
    onError: (error) => {
      toast({ title: "Opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  const metadataMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");

      await persistConfig();

      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "metadata",
          partnerProductId: product.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as TeamleaderMetadata;
    },
    onSuccess: (data) => {
      setMetadata(data);
      void loadCurrentConfig().then((result) => setForm(result.form)).catch(() => undefined);
      invalidateTeamleaderQueries();
      toast({ title: "Teamleader opties geladen" });
    },
    onError: (error) => {
      toast({ title: "Teamleader opties laden mislukt", description: error.message, variant: "destructive" });
    },
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");

      await persistConfig();

      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "start",
          partnerProductId: product.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.authorize_url) throw new Error("Geen autorisatie-URL ontvangen");
      return data.authorize_url as string;
    },
    onSuccess: (authorizeUrl) => {
      window.open(authorizeUrl, "teamleader-oauth", "popup=yes,width=720,height=820");
    },
    onError: (error) => {
      toast({ title: "Teamleader koppeling starten mislukt", description: error.message, variant: "destructive" });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");
      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "disconnect",
          partnerProductId: product.id,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      setForm((current) => ({
        ...current,
        access_token: "",
        account_email: "",
        account_name: "",
        account_uuid: "",
        connected_at: "",
        conflict_detected_at: "",
        conflict_partner_name: "",
        conflict_partner_product: "",
        health_status: "",
        last_token_error: "",
        refresh_token: "",
        token_expires_at: "",
      }));
      setMetadata(null);
      invalidateTeamleaderQueries();
      toast({ title: "Teamleader koppeling verbroken" });
    },
    onError: (error) => {
      toast({ title: "Loskoppelen mislukt", description: error.message, variant: "destructive" });
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");

      await persistConfig();

      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "test_delivery",
          partnerProductId: product.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as TeamleaderTestResult;
    },
    onSuccess: (data) => {
      setLastTestResult(data);
      toast({
        title: data.deal_id ? "Teamleader testlead + deal aangemaakt" : "Teamleader testcontact aangemaakt",
        description: data.deal_id ? `Contact ${data.contact_id} en deal ${data.deal_id}` : `Contact ${data.contact_id}`,
      });
    },
    onError: (error) => {
      toast({ title: "Teamleader test mislukt", description: error.message, variant: "destructive" });
    },
  });

  const onboardingMutation = useMutation({
    mutationFn: async () => {
      if (!product?.partners?.id) throw new Error("Geen partner geselecteerd");
      const { data, error } = await supabase.functions.invoke("generate-partner-onboarding-link", {
        body: {
          partner_id: product.partners.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as OnboardingResponse;
    },
    onSuccess: (data) => {
      setLatestOnboardingLink(data.onboarding_link);
      invalidateTeamleaderQueries();
      toast({ title: "Onboarding link klaar om door te sturen" });
    },
    onError: (error) => {
      toast({ title: "Onboarding link genereren mislukt", description: error.message, variant: "destructive" });
    },
  });

  const auditConflictsMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "audit_conflicts",
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return (Array.isArray(data?.conflicts) ? data.conflicts : []) as TeamleaderAuditConflictGroup[];
    },
    onSuccess: async (conflicts) => {
      setAuditConflicts(conflicts);
      await loadCurrentConfig().then((result) => setForm(result.form)).catch(() => undefined);
      invalidateTeamleaderQueries();
      toast({
        title: conflicts.length ? "Dubbele Teamleader-accounts gevonden" : "Geen dubbele Teamleader-accounts gevonden",
      });
    },
    onError: (error) => {
      toast({ title: "Teamleader accountcontrole mislukt", description: error.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (!product) return;
    setForm(parseConfigFromParts(product.partners?.teamleader_connection_config ?? ({} as Json), product.teamleader_config));
    setMetadata(null);
    setLastTestResult(null);
    setLatestOnboardingLink("");
    setAuditConflicts([]);
  }, [product]);

  useEffect(() => {
    if (!open) return;

    const handleMessage = (event: MessageEvent) => {
      if (!event.data || event.data.source !== "teamleader-oauth") return;
      if (event.data.status === "success") {
        toast({ title: "Teamleader verbonden" });
        queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
        queryClient.invalidateQueries({ queryKey: ["portal-partner-products", product?.partner_id] });
        queryClient.invalidateQueries({ queryKey: ["partner", product?.partner_id] });
        queryClient.invalidateQueries({ queryKey: ["portal-partner", product?.partner_id] });
        metadataMutation.mutate();
      } else if (event.data.status === "error") {
        if (event.data.code === "account_conflict") {
          void loadCurrentConfig().then((result) => setForm(result.form)).catch(() => undefined);
          invalidateTeamleaderQueries();
        }
        toast({ title: "Teamleader koppeling mislukt", description: event.data.message ?? "Onbekende fout", variant: "destructive" });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [invalidateTeamleaderQueries, loadCurrentConfig, metadataMutation, open, product?.partner_id, queryClient]);

  if (!product) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Teamleader delivery voor {product.product.replaceAll("_", " ")}
            <TeamleaderStatusBadge form={form} />
          </DialogTitle>
          <DialogDescription>
            De Teamleader login is gedeeld voor deze partner. Per sector kies je alleen nog welke delivery-instellingen we gebruiken.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {!limitedMode && product.partners ? (
            <div className="rounded-lg border bg-muted/20 p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-medium">Partner onboardinglink</p>
                  <p className="text-sm text-muted-foreground">
                    Maak hier een algemene onboardinglink voor {product.partners.name}. De klant opent die link en klikt daar zelf op `Verbinden met Teamleader`.
                  </p>
                </div>
                <Badge variant="secondary">Algemene link</Badge>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onboardingMutation.mutate()}
                  disabled={onboardingMutation.isPending}
                >
                  {onboardingMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Maak algemene onboardinglink
                </Button>
              </div>
              {latestOnboardingLink ? (
                <div className="mt-3 flex gap-2">
                  <Input readOnly value={latestOnboardingLink} className="font-mono text-xs" />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={async () => {
                      await navigator.clipboard.writeText(latestOnboardingLink);
                      toast({ title: "Onboarding link gekopieerd" });
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Er wordt niets automatisch gemaild. Jij kopieert deze link en stuurt die zelf door naar de klant.
              </p>
            </div>
          ) : null}

          <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
            <div className="space-y-1">
              <p className="font-medium">Teamleader delivery activeren voor deze sector</p>
              <p className="text-sm text-muted-foreground">
                Als dit aanstaat, proberen we naast webhook/mail ook de geselecteerde Teamleader acties uit te voeren voor {product.product.replaceAll("_", " ")}.
              </p>
            </div>
            <Switch checked={form.enabled} onCheckedChange={(checked) => updateField("enabled", checked)} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Client ID (gedeelde partnerkoppeling)</Label>
              <Input value={form.client_id} onChange={(event) => updateField("client_id", event.target.value)} placeholder="901cb96e..." />
            </div>
            <div className="space-y-2">
              <Label>Client Secret (gedeelde partnerkoppeling)</Label>
              <Input
                type="password"
                value={form.client_secret}
                onChange={(event) => updateField("client_secret", event.target.value)}
                placeholder="••••••••••••"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">OAuth redirect URI</p>
                <p className="text-sm text-muted-foreground">Gebruik exact deze URL in de Teamleader integratie-instellingen.</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(redirectUri);
                  toast({ title: "Redirect URI gekopieerd" });
                }}
              >
                <Copy className="mr-2 h-4 w-4" /> Kopieer
              </Button>
            </div>
            <Input readOnly value={redirectUri} className="font-mono text-xs" />
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              Let op: deze Teamleader-login geldt meteen voor alle sectoren van deze partner.
              Teamleader koppelt met de account die op dat moment in de Teamleader-browser ingelogd is. Gebruik bij twijfel een privévenster of log eerst uit bij andere Teamleader accounts.
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <Label>Scopes</Label>
              <p className="text-sm text-muted-foreground">Contacts is verplicht. Zet Deals alleen aan als je naast het contact ook een deal wilt aanmaken.</p>
              <p className="text-xs text-muted-foreground">Pas je deze scopes aan na het koppelen, verbind dan opnieuw met Teamleader zodat de juiste permissies opgehaald worden.</p>
            </div>
            <div className="flex flex-wrap gap-4">
              {TEAMLEADER_SCOPES.map((scope) => {
                const checked = form.scopes.includes(scope);
                return (
                  <label key={scope} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(next) => toggleScope(scope, next === true)}
                    />
                    {scope === "contacts" ? "Contacts" : "Deals"}
                  </label>
                );
              })}
            </div>
          </div>

          {form.health_status === "account_conflict" ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <p className="font-medium">Deze Teamleader-koppeling staat in conflict</p>
              <p className="mt-2">
                {form.conflict_partner_name
                  ? `Deze Teamleader-account is ook gekoppeld aan ${form.conflict_partner_name}${form.conflict_partner_product ? ` (${form.conflict_partner_product.replaceAll("_", " ")})` : ""}.`
                  : "Deze Teamleader-account is ook gekoppeld aan een andere partner."}
              </p>
              <p className="mt-2 text-destructive/90">
                Leads worden bewust geblokkeerd tot de verkeerde partner opnieuw met de juiste Teamleader-account verbonden is.
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 rounded-lg border p-4">
            <Button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Opslaan
            </Button>
            <Button type="button" variant="outline" onClick={() => connectMutation.mutate()} disabled={connectMutation.isPending}>
              {connectMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-2 h-4 w-4" />}
              Verbinden met Teamleader
            </Button>
            <Button type="button" variant="outline" onClick={() => metadataMutation.mutate()} disabled={metadataMutation.isPending}>
              {metadataMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Teamleader opties laden
            </Button>
            {!limitedMode ? (
              <Button type="button" variant="outline" onClick={() => auditConflictsMutation.mutate()} disabled={auditConflictsMutation.isPending}>
                {auditConflictsMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Controleer dubbele accounts
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => testMutation.mutate()}
              disabled={testMutation.isPending || !form.enabled || !form.access_token || !includesContacts}
            >
              {testMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TestTube2 className="mr-2 h-4 w-4" />}
              Test met dummy lead
            </Button>
            <Button type="button" variant="outline" onClick={() => disconnectMutation.mutate()} disabled={disconnectMutation.isPending}>
              {disconnectMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unplug className="mr-2 h-4 w-4" />}
              Loskoppelen
            </Button>
          </div>

          {!limitedMode && auditConflicts.length > 0 ? (
            <div className="rounded-lg border bg-muted/30 p-4 text-sm">
              <p className="font-medium">Gedetecteerde dubbele Teamleader-accounts</p>
              <div className="mt-3 space-y-3">
                {auditConflicts.map((conflict) => (
                  <div key={conflict.account_uuid} className="rounded-md border bg-background p-3">
                    <p className="font-mono text-xs text-muted-foreground">{conflict.account_uuid}</p>
                    <div className="mt-2 space-y-2">
                      {conflict.partners.map((partnerConflict) => (
                        <div key={`${conflict.account_uuid}-${partnerConflict.partner_id}`} className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium">
                              {partnerConflict.partner_name ?? partnerConflict.partner_id}
                              {partnerConflict.is_current_partner ? " (huidige partner)" : ""}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {partnerConflict.products.length ? partnerConflict.products.join(", ") : "Geen sector gevonden"}
                            </p>
                          </div>
                          <Badge variant={partnerConflict.health_status === "account_conflict" ? "destructive" : "outline"}>
                            {partnerConflict.health_status ?? "onbekend"}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {lastTestResult && (
            <div className="rounded-lg border bg-muted/30 p-4 text-sm">
              <p className="font-medium">Laatste Teamleader test</p>
              <p className="mt-1 text-muted-foreground">
                Neutrale dummydata om te controleren of Teamleader correct een contact en eventueel een deal aanmaakt.
              </p>
              <p className="mt-2">
                Aangemaakte scopes: {lastTestResult.created_scopes.join(", ")}
              </p>
              <p className="text-muted-foreground">
                Contact ID: {lastTestResult.contact_id ?? "niet aangemaakt"} · Deal ID: {lastTestResult.deal_id ?? "niet aangemaakt"}
              </p>
              <div className="mt-3 grid gap-2 text-muted-foreground md:grid-cols-2">
                <p>Lead: {lastTestResult.test_lead.name}</p>
                <p>E-mail: {lastTestResult.test_lead.email ?? "—"}</p>
                <p>Telefoon: {lastTestResult.test_lead.phone ?? "—"}</p>
                <p>Adres: {lastTestResult.test_lead.address ?? "—"}</p>
                <p>Postcode: {lastTestResult.test_lead.postcode}</p>
                <p>Plaats: {lastTestResult.test_lead.city ?? "—"}</p>
              </div>
              {lastTestResult.test_lead.extra_information ? (
                <p className="mt-2 text-muted-foreground">
                  Extra informatie: {lastTestResult.test_lead.extra_information}
                </p>
              ) : null}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Account</p>
              <p className="font-medium">{form.account_name || "Nog niet gekoppeld"}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">E-mail</p>
              <p className="font-medium">{form.account_email || "—"}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Verbonden sinds</p>
              <p className="font-medium">{form.connected_at ? new Date(form.connected_at).toLocaleString("nl-BE") : "—"}</p>
            </div>
          </div>
          {(form.account_name || form.account_email) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              Controleer altijd of dit echt de juiste Teamleader-account voor deze partner is.
              Komt een testlead in een andere Teamleader-omgeving terecht, klik dan eerst op `Loskoppelen` en verbind opnieuw terwijl alleen de juiste Teamleader-account ingelogd is.
            </div>
          )}

          {!limitedMode ? (
            <>
              <Separator />

              <div className="grid gap-4 md:grid-cols-2">
            {includesDeals ? (
              <div className="space-y-2 md:col-span-2">
                <div className="flex items-center justify-between gap-3">
                  <Label>Deal titel template</Label>
                  <TemplateVariablePicker
                    buttonLabel="Deal titel velden tonen"
                    sections={variableSections}
                    onSelect={(placeholder) => insertPlaceholder("deal_title_template", placeholder)}
                  />
                </div>
                <Input
                  ref={dealTitleInputRef}
                  value={form.deal_title_template}
                  onChange={(event) => updateField("deal_title_template", event.target.value)}
                  placeholder="{{product}} lead - {{name}} - {{postcode}}"
                />
                <p className="text-xs text-muted-foreground">
                  Klik op het icoon rechts om placeholders in te voegen, inclusief velden uit webhookdata.
                </p>
                <p className="text-xs text-muted-foreground">Preview: <span className="font-medium text-foreground">{templatePreview || "—"}</span></p>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground md:col-span-2">
                Deals staat uit. Er wordt alleen een contact in Teamleader aangemaakt, dus dealtitel, fase en bron zijn nu niet van toepassing.
              </div>
            )}

            <div className="space-y-2 md:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <Label>Opmerkingen template</Label>
                <TemplateVariablePicker
                  buttonLabel="Opmerkingen velden tonen"
                  sections={variableSections}
                  onSelect={(placeholder) => insertPlaceholder("remarks_template", placeholder)}
                />
              </div>
              <Textarea
                ref={remarksTextareaRef}
                value={form.remarks_template}
                onChange={(event) => updateField("remarks_template", event.target.value)}
                className="min-h-[220px] font-mono text-xs"
                placeholder={"Lead: {{name}}\nE-mail: {{email}}\nTelefoon: {{phone}}"}
              />
              <p className="text-xs text-muted-foreground">
                Je kunt hier nu ook specifieke velden gebruiken zoals <code>{`{{housing_data.straatnaam_en_nummer}}`}</code>, <code>{`{{tracking_data.utm_campaign}}`}</code> of <code>{`{{source_payload.adres}}`}</code>.
              </p>
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                <p className="text-xs font-medium text-muted-foreground">Preview opmerkingen</p>
                <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">{remarksPreview || "—"}</pre>
              </div>
            </div>

            <div className="space-y-4 rounded-lg border p-4 md:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Label className="text-base">Extra Teamleader custom fields</Label>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Gebruik dit voor partner-specifieke velden zoals `Herkomst`, `Kanaal` of andere vaste Teamleader custom fields.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addCustomFieldMapping("contact")}
                    disabled={!customFieldDefinitionsByTarget.contact.length}
                  >
                    Contact veld toevoegen
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addCustomFieldMapping("deal")}
                    disabled={!customFieldDefinitionsByTarget.deal.length}
                  >
                    Deal veld toevoegen
                  </Button>
                </div>
              </div>

              {!metadata?.custom_fields?.length ? (
                <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  Klik eerst op `Teamleader opties laden` om de beschikbare Teamleader custom fields op te halen.
                </div>
              ) : null}

              {!form.custom_field_mappings.length ? (
                <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  Nog geen extra mappings ingesteld. Gebruik dit bijvoorbeeld om `Herkomst = VastgoedMatch OS` mee te sturen.
                </div>
              ) : null}

              {(["contact", "deal"] as const).map((target) => {
                const targetMappings = form.custom_field_mappings.filter((mapping) => mapping.target === target);
                const targetDefinitions = customFieldDefinitionsByTarget[target];

                return (
                  <div key={target} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{getCustomFieldTargetLabel(target)} custom fields</p>
                      {target === "deal" && !includesDeals ? <Badge variant="outline">Deals-scope staat uit</Badge> : null}
                    </div>

                    {!targetDefinitions.length ? (
                      <p className="text-xs text-muted-foreground">
                        Geen Teamleader custom fields gevonden voor {getCustomFieldTargetLabel(target).toLowerCase()}.
                      </p>
                    ) : null}

                    {!targetMappings.length ? (
                      <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                        Nog geen mappings voor {getCustomFieldTargetLabel(target).toLowerCase()}.
                      </div>
                    ) : null}

                    {targetMappings.map((mapping) => {
                      const definition = targetDefinitions.find((entry) => entry.id === mapping.definition_id)
                        ?? customFieldDefinitions.find((entry) => entry.id === mapping.definition_id)
                        ?? buildSyntheticCustomFieldDefinition(mapping);
                      const previewValue = renderTemplatePreview(mapping.value_template, templateValues);

                      return (
                        <div key={mapping.id} className="rounded-lg border bg-muted/20 p-4">
                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2">
                              <Label>Teamleader veld</Label>
                              <Select
                                value={mapping.definition_id}
                                onValueChange={(value) => {
                                  const nextDefinition = targetDefinitions.find((entry) => entry.id === value);
                                  if (!nextDefinition) return;

                                  updateCustomFieldMapping(mapping.id, (current) => ({
                                    ...current,
                                    definition_context: nextDefinition.context,
                                    definition_id: nextDefinition.id,
                                    definition_label: nextDefinition.label,
                                    definition_type: nextDefinition.type,
                                  }));
                                }}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies Teamleader veld" />
                                </SelectTrigger>
                                <SelectContent>
                                  {targetDefinitions.map((definitionOption) => (
                                    <SelectItem key={definitionOption.id} value={definitionOption.id}>
                                      {definitionOption.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                                <Badge variant="secondary">{getCustomFieldTypeLabel(definition.type)}</Badge>
                                {definition.group ? <Badge variant="outline">{definition.group}</Badge> : null}
                                {definition.required ? <Badge variant="outline">Verplicht in Teamleader</Badge> : null}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-3">
                                <Label>Waarde template</Label>
                                <TemplateVariablePicker
                                  buttonLabel="Velden tonen"
                                  sections={variableSections}
                                  onSelect={(placeholder) => {
                                    updateCustomFieldMapping(mapping.id, (current) => ({
                                      ...current,
                                      value_template: `${current.value_template}${placeholder}`,
                                    }));
                                  }}
                                />
                              </div>
                              <Textarea
                                value={mapping.value_template}
                                onChange={(event) => {
                                  const nextValue = event.target.value;
                                  updateCustomFieldMapping(mapping.id, (current) => ({
                                    ...current,
                                    value_template: nextValue,
                                  }));
                                }}
                                className="min-h-[88px] font-mono text-xs"
                                placeholder="Bijvoorbeeld VastgoedMatch OS of {{campaign_source}}"
                              />
                              <p className="text-xs text-muted-foreground">{getCustomFieldValueHint(definition)}</p>
                              {definition.configuration?.options?.length ? (
                                <p className="text-xs text-muted-foreground">
                                  Beschikbare opties: {definition.configuration.options.map((option) => option.value).join(", ")}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          <div className="mt-3 flex items-start justify-between gap-3 rounded-md border bg-background p-3">
                            <div className="space-y-1 text-sm">
                              <p className="text-xs font-medium text-muted-foreground">Preview waarde</p>
                              <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">
                                {previewValue || "—"}
                              </pre>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeCustomFieldMapping(mapping.id)}
                            >
                              Verwijderen
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {includesDeals && (
              <>
                <div className="space-y-2">
                  <Label>Deal fase</Label>
                  <Select value={form.phase_id || "none"} onValueChange={(value) => updateField("phase_id", value === "none" ? "" : value)}>
                    <SelectTrigger><SelectValue placeholder="Kies fase" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Geen vaste fase</SelectItem>
                      {(metadata?.phases ?? []).map((phase) => (
                        <SelectItem key={phase.id} value={phase.id}>{phase.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Lead source</Label>
                  <Select value={form.source_id || "none"} onValueChange={(value) => updateField("source_id", value === "none" ? "" : value)}>
                    <SelectTrigger><SelectValue placeholder="Kies bron" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Geen vaste bron</SelectItem>
                      {(metadata?.sources ?? []).map((source) => (
                        <SelectItem key={source.id} value={source.id}>{source.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">Kies hier een bestaande Teamleader bron als die al in Teamleader bestaat.</p>
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label>Vrije lead source label</Label>
              <Input
                value={form.source_label}
                onChange={(event) => updateField("source_label", event.target.value)}
                placeholder="VastgoedMatch OS"
              />
              <p className="text-xs text-muted-foreground">Vrije tekst die we meenemen in de deal/contact summary en als <code>{`{{lead_source}}`}</code> in de titeltemplate.</p>
            </div>

            {includesDeals && (
              <>
                <div className="space-y-2">
                  <Label>Afdeling</Label>
                  <Select value={form.department_id || "none"} onValueChange={(value) => updateField("department_id", value === "none" ? "" : value)}>
                    <SelectTrigger><SelectValue placeholder="Kies afdeling" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Geen vaste afdeling</SelectItem>
                      {(metadata?.departments ?? []).map((department) => (
                        <SelectItem key={department.id} value={department.id}>{department.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Verantwoordelijke gebruiker</Label>
                  <Select value={form.responsible_user_id || "none"} onValueChange={(value) => updateField("responsible_user_id", value === "none" ? "" : value)}>
                    <SelectTrigger><SelectValue placeholder="Kies gebruiker" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Geen vaste gebruiker</SelectItem>
                      {(metadata?.users ?? []).map((user) => (
                        <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              Deze self-service onboarding laat de partner veilig Teamleader verbinden en de basisinstellingen kiezen.
              Geavanceerde templates en mapping blijven voorlopig in beheer van VastgoedMatch OS.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
