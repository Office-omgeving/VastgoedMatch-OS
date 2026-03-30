import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Json, Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TemplateVariablePicker, type TemplateVariableSection } from "@/components/partners/TemplateVariablePicker";
import { toast } from "@/hooks/use-toast";
import { getLeadSampleFromPreview } from "@/lib/lead-source-preview";
import { Mail, Save } from "lucide-react";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type PartnerProductRow = Tables<"partner_products">;
type LeadRow = Pick<
  Tables<"leads">,
  | "id"
  | "name"
  | "first_name"
  | "last_name"
  | "email"
  | "phone"
  | "postcode"
  | "product"
  | "campaign_source"
  | "external_lead_id"
  | "housing_data"
  | "tracking_data"
  | "source_payload"
  | "lead_source_id"
>;

type EmailTemplateConfigForm = {
  body_template: string;
  subject_template: string;
};

type EmailTemplateConfigState = {
  by_source: Record<string, EmailTemplateConfigForm>;
  default_template: EmailTemplateConfigForm;
};

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen & Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const DEFAULT_TEMPLATE_SOURCE_ID = "__default__";
const DEFAULT_EMAIL_SUBJECT_TEMPLATE = "Nieuwe lead: {{name}} — {{product}}";
const DEFAULT_EMAIL_BODY_TEMPLATE = [
  "Naam: {{name}}",
  "",
  "E-mail: {{email}}",
  "",
  "Telefoon: {{phone}}",
  "",
  "Adres: {{address}}",
  "",
  "Postcode: {{postcode}}",
  "",
  "Product: {{product}}",
  "",
  "Gegevens:",
  "",
  "{{housing_data}}",
].join("\n");

const ADDRESS_KEYS = new Set(["straatnaam_en_nummer", "adres", "address", "street_address", "street"]);
const CITY_KEYS = new Set(["city", "stad", "gemeente", "woonplaats", "town"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getDefaultTemplateForm(): EmailTemplateConfigForm {
  return {
    body_template: DEFAULT_EMAIL_BODY_TEMPLATE,
    subject_template: DEFAULT_EMAIL_SUBJECT_TEMPLATE,
  };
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

function getRecordValue(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }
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

function renderTemplatePreview(template: string, values: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`{{\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*}}`, "gi"), value);
  }
  return result
    .replace(/{{\s*[^}]+\s*}}/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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

  Object.entries(value).forEach(([key, nestedValue]) => {
    collectNestedTemplateValues(`${prefix}.${key}`, nestedValue, values);
  });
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

function parseVariant(value: unknown): EmailTemplateConfigForm {
  const record = isRecord(value) ? value : {};
  return {
    body_template: typeof record.body_template === "string" ? record.body_template : DEFAULT_EMAIL_BODY_TEMPLATE,
    subject_template: typeof record.subject_template === "string" ? record.subject_template : DEFAULT_EMAIL_SUBJECT_TEMPLATE,
  };
}

function parseConfig(value: Json): EmailTemplateConfigState {
  const record = isRecord(value) ? value : {};
  const bySourceRaw = isRecord(record.by_source) ? record.by_source : {};
  const by_source = Object.fromEntries(
    Object.entries(bySourceRaw).map(([sourceId, entry]) => [sourceId, parseVariant(entry)])
  );

  return {
    by_source,
    default_template: parseVariant(record),
  };
}

function serializeConfig(config: EmailTemplateConfigState): Json {
  return {
    body_template: config.default_template.body_template.trim() || null,
    subject_template: config.default_template.subject_template.trim() || null,
    by_source: Object.keys(config.by_source).length > 0
      ? Object.fromEntries(
        Object.entries(config.by_source).map(([sourceId, variant]) => [
          sourceId,
          {
            body_template: variant.body_template.trim() || null,
            subject_template: variant.subject_template.trim() || null,
          },
        ])
      )
      : null,
  };
}

function getSampleDataForProduct(productValue: string) {
  switch (productValue) {
    case "gevelwerken":
      return {
        housingData: {
          straatnaam_en_nummer: "Voorbeeldlaan 24",
          city: "Antwerpen",
          "Hoeveel gevels wil je laten renoveren": "2",
          "Op welke termijn wil je de werken laten uitvoeren": "Binnen 3 maanden",
          "Gaat het om een herstelling, onderhoud of renovatie": "Renovatie",
        },
        trackingData: {
          utm_campaign: "gevel-lente",
          platform: "meta",
        },
        sourcePayload: {
          adres: "Voorbeeldlaan 24",
          city: "Antwerpen",
          aantal_gevels: "2",
        },
      };
    case "dakwerken":
      return {
        housingData: {
          straatnaam_en_nummer: "Dakstraat 11",
          city: "Mechelen",
          "Wat wil je laten uitvoeren": "Dakrenovatie",
          "Gaat het om een hellend of plat dak": "Hellend dak",
        },
        trackingData: {
          utm_campaign: "dak-renovatie",
          platform: "meta",
        },
        sourcePayload: {
          adres: "Dakstraat 11",
          city: "Mechelen",
          dak_type: "hellend",
        },
      };
    case "ramen_en_deuren":
      return {
        housingData: {
          straatnaam_en_nummer: "Raamweg 5",
          city: "Gent",
          "Wat wil je laten vervangen": "Ramen",
          "Hoeveel ramen of deuren gaat het om": "6",
        },
        trackingData: {
          utm_campaign: "ramen-offerte",
          platform: "meta",
        },
        sourcePayload: {
          adres: "Raamweg 5",
          city: "Gent",
          aantal_openingen: "6",
        },
      };
    case "thuisbatterijen_zonnepanelen":
      return {
        housingData: {
          straatnaam_en_nummer: "Zonnestraat 8",
          city: "Leuven",
          "Wat is je huidige verbruik": "3500 kWh",
          "Op Welke Termijn Zou Je Een Thuisbatterij Laten Installeren": "Binnen 3 maanden",
        },
        trackingData: {
          utm_campaign: "thuisbatterij-actie",
          platform: "meta",
        },
        sourcePayload: {
          adres: "Zonnestraat 8",
          city: "Leuven",
          verbruik: "3500 kWh",
        },
      };
    case "vastgoed":
      return {
        housingData: {
          straatnaam_en_nummer: "Markt 2",
          city: "Brugge",
          "Type pand": "Appartement",
          "Doel": "Verkoop",
        },
        trackingData: {
          utm_campaign: "vastgoed-leads",
          platform: "meta",
        },
        sourcePayload: {
          adres: "Markt 2",
          city: "Brugge",
          pand_type: "Appartement",
        },
      };
    case "vochtbestrijding":
    default:
      return {
        housingData: {
          straatnaam_en_nummer: "Voorbeeldstraat 14",
          city: "Gent",
          "Waar zit het vochtprobleem": "Kelder",
          "Wat is het meest zichtbare symptoom": "Vochtplekken",
        },
        trackingData: {
          utm_campaign: "voorjaar-vocht",
          platform: "meta",
        },
        sourcePayload: {
          adres: "Voorbeeldstraat 14",
          city: "Gent",
          custom_field: "Waarde uit Zap",
        },
      };
  }
}

function buildTemplateValues(sampleLead: LeadRow | null, fallbackProduct: string, fallbackSourceName: string) {
  const sampleData = getSampleDataForProduct(fallbackProduct);
  const housingData = isRecord(sampleLead?.housing_data) ? sampleLead.housing_data : sampleData.housingData;
  const trackingData = isRecord(sampleLead?.tracking_data) ? sampleLead.tracking_data : sampleData.trackingData;
  const sourcePayload = isRecord(sampleLead?.source_payload) ? sampleLead.source_payload : sampleData.sourcePayload;
  const streetAddress = toTemplateValue(
    getRecordValue(housingData, ["straatnaam_en_nummer", "adres", "address", "street_address", "street"])
  ) || "";
  const city = toTemplateValue(
    getRecordValue(housingData, ["city", "stad", "gemeente", "woonplaats", "town"])
  ) || "";
  const address = [streetAddress, city].filter(Boolean).join(", ");
  const filteredHousingData = Object.fromEntries(
    Object.entries(housingData).filter(([key]) => !ADDRESS_KEYS.has(key) && !CITY_KEYS.has(key))
  );

  const values: Record<string, string> = {
    address,
    campaign_source: sampleLead?.campaign_source ?? (fallbackSourceName || "Campagne Voorjaar"),
    city,
    email: sampleLead?.email ?? "jan@example.be",
    external_lead_id: sampleLead?.external_lead_id ?? "zap_123456",
    first_name: sampleLead?.first_name ?? "Jan",
    housing_data: formatStructuredBlock(filteredHousingData),
    housing_data_all: formatStructuredBlock(housingData),
    last_name: sampleLead?.last_name ?? "Jansen",
    lead_id: sampleLead?.id ?? "68a1b159-123c-4f6b-a274-ffc5d025efda",
    lead_source_id: sampleLead?.lead_source_id ?? "",
    name: sampleLead?.name ?? "Jan Jansen",
    phone: sampleLead?.phone ?? "+32494906330",
    postcode: sampleLead?.postcode ?? "9000",
    product: productLabels[sampleLead?.product ?? fallbackProduct] ?? sampleLead?.product ?? fallbackProduct,
    source_payload: formatStructuredBlock(sourcePayload),
    street_address: streetAddress,
    tracking_data: formatStructuredBlock(trackingData),
  };

  collectNestedTemplateValues("housing_data", filteredHousingData, values);
  collectNestedTemplateValues("housing_data_all", housingData, values);
  collectNestedTemplateValues("tracking_data", trackingData, values);
  collectNestedTemplateValues("source_payload", sourcePayload, values);

  return { values, housingData, trackingData, sourcePayload };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildEmailBodyHtml(renderedBody: string) {
  const bodyContent = renderedBody
    .split("\n")
    .map((line) => line.trim())
    .map((line) => {
      if (!line) {
        return '<div style="height: 12px;"></div>';
      }

      const colonIndex = line.indexOf(":");
      if (colonIndex > 0 && colonIndex < line.length - 1) {
        const label = line.slice(0, colonIndex + 1);
        const value = line.slice(colonIndex + 1).trim();
        return `<p style="margin: 0; color: #1f2937; line-height: 1.65;"><strong>${escapeHtml(label)}</strong> ${escapeHtml(value)}</p>`;
      }

      return `<p style="margin: 0; color: #1f2937; line-height: 1.65;">${escapeHtml(line)}</p>`;
    })
    .join("");

  return `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #111827;">
      <h2 style="margin: 0 0 20px; color: #111827; border-bottom: 2px solid #f86832; padding-bottom: 10px;">Nieuwe Lead Ontvangen</h2>
      <div style="border: 1px solid #e5e7eb; border-radius: 18px; background: #ffffff; padding: 20px;">
        ${bodyContent}
      </div>
      <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">
        Dit bericht is automatisch verzonden. Je kan niet antwoorden op dit e-mailadres.
      </p>
    </div>
  `;
}

export function EmailTemplateConfigDialog({
  onOpenChange,
  open,
  product,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  product: PartnerProductRow | null;
}) {
  const queryClient = useQueryClient();
  const [configState, setConfigState] = useState<EmailTemplateConfigState>({
    by_source: {},
    default_template: getDefaultTemplateForm(),
  });
  const [selectedSourceId, setSelectedSourceId] = useState<string>(DEFAULT_TEMPLATE_SOURCE_ID);
  const subjectInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setConfigState(parseConfig(product?.email_template_config ?? ({} as Json)));
    setSelectedSourceId(DEFAULT_TEMPLATE_SOURCE_ID);
  }, [product]);

  const { data: leadSources } = useQuery({
    queryKey: ["email-template-lead-sources", product?.product],
    enabled: open && !!product?.product,
    queryFn: async () => {
      if (!product?.product) return [];
      const { data, error } = await supabase
        .from("lead_sources")
        .select("id, name, slug, default_product, extra_config")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("default_product", product.product)
        .order("name");

      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: sampleLead } = useQuery({
    queryKey: ["email-template-sample", product?.product, selectedSourceId],
    enabled: open && !!product?.product,
    queryFn: async () => {
      if (!product?.product) return null;

      let query = supabase
        .from("leads")
        .select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, external_lead_id, housing_data, tracking_data, source_payload, lead_source_id")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("product", product.product)
        .order("created_at", { ascending: false })
        .limit(1);

      if (selectedSourceId !== DEFAULT_TEMPLATE_SOURCE_ID) {
        query = query.eq("lead_source_id", selectedSourceId);
      }

      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const activeTemplate = useMemo(() => {
    if (selectedSourceId === DEFAULT_TEMPLATE_SOURCE_ID) {
      return configState.default_template;
    }

    return configState.by_source[selectedSourceId] ?? configState.default_template;
  }, [configState, selectedSourceId]);

  const selectedLeadSource = useMemo(
    () => leadSources?.find((source) => source.id === selectedSourceId) ?? null,
    [leadSources, selectedSourceId],
  );
  const previewSampleLead = useMemo(
    () => (selectedSourceId === DEFAULT_TEMPLATE_SOURCE_ID ? null : getLeadSampleFromPreview(selectedLeadSource)),
    [selectedLeadSource, selectedSourceId],
  );
  const resolvedSampleLead = useMemo(() => {
    if (previewSampleLead) {
      return previewSampleLead;
    }

    if (!sampleLead) return null;
    if (product?.product && sampleLead.product !== product.product) return null;
    if (selectedSourceId !== DEFAULT_TEMPLATE_SOURCE_ID && sampleLead.lead_source_id !== selectedSourceId) {
      return null;
    }
    return sampleLead;
  }, [previewSampleLead, product?.product, sampleLead, selectedSourceId]);
  const previewProduct = selectedLeadSource?.default_product ?? product?.product ?? "vochtbestrijding";
  const previewSourceName = selectedLeadSource?.name ?? "Campagne Voorjaar";
  const templateContext = useMemo(
    () => buildTemplateValues(resolvedSampleLead, previewProduct, previewSourceName),
    [previewProduct, previewSourceName, resolvedSampleLead],
  );
  const subjectPreview = useMemo(
    () => renderTemplatePreview(activeTemplate.subject_template || DEFAULT_EMAIL_SUBJECT_TEMPLATE, templateContext.values),
    [activeTemplate.subject_template, templateContext.values],
  );
  const bodyPreview = useMemo(
    () => renderTemplatePreview(activeTemplate.body_template || DEFAULT_EMAIL_BODY_TEMPLATE, templateContext.values),
    [activeTemplate.body_template, templateContext.values],
  );
  const emailPreviewHtml = useMemo(() => buildEmailBodyHtml(bodyPreview), [bodyPreview]);

  const variableSections = useMemo<TemplateVariableSection[]>(() => {
    const sections: TemplateVariableSection[] = [
      {
        title: "Basisvelden",
        description: "Deze kun je altijd gebruiken in onderwerp en body.",
        items: [
          { placeholder: "{{name}}", description: "Volledige naam", sampleValue: templateContext.values.name },
          { placeholder: "{{first_name}}", description: "Voornaam", sampleValue: templateContext.values.first_name },
          { placeholder: "{{last_name}}", description: "Achternaam", sampleValue: templateContext.values.last_name },
          { placeholder: "{{email}}", description: "E-mailadres", sampleValue: templateContext.values.email },
          { placeholder: "{{phone}}", description: "Telefoonnummer", sampleValue: templateContext.values.phone },
          { placeholder: "{{postcode}}", description: "Postcode", sampleValue: templateContext.values.postcode },
          { placeholder: "{{product}}", description: "Product", sampleValue: templateContext.values.product },
          { placeholder: "{{campaign_source}}", description: "Campagnebron", sampleValue: templateContext.values.campaign_source },
          { placeholder: "{{lead_id}}", description: "Interne lead-ID", sampleValue: templateContext.values.lead_id },
          { placeholder: "{{external_lead_id}}", description: "Externe lead-ID", sampleValue: templateContext.values.external_lead_id },
          { placeholder: "{{address}}", description: "Volledig adres", sampleValue: templateContext.values.address },
          { placeholder: "{{street_address}}", description: "Straat en nummer", sampleValue: templateContext.values.street_address },
          { placeholder: "{{city}}", description: "Stad / gemeente", sampleValue: templateContext.values.city },
        ],
      },
      {
        title: "Woningdata",
        description: "Gestandaardiseerde vragen en antwoorden voor de lead.",
        items: [
          { placeholder: "{{housing_data}}", description: "Woningdata zonder adresvelden", sampleValue: templateContext.values.housing_data },
          { placeholder: "{{housing_data_all}}", description: "Volledige woningdata inclusief adres", sampleValue: templateContext.values.housing_data_all },
          ...collectTemplateVariableItems("housing_data", templateContext.housingData),
        ],
      },
      {
        title: "Tracking",
        description: "Attributievelden die apart zijn opgeslagen.",
        items: [
          { placeholder: "{{tracking_data}}", description: "Volledig trackingblok", sampleValue: templateContext.values.tracking_data },
          ...collectTemplateVariableItems("tracking_data", templateContext.trackingData),
        ],
      },
      {
        title: "Webhook bronvelden",
        description: previewSampleLead
          ? "Velden uit de laatst opgeslagen webhook preview voor deze bron."
          : resolvedSampleLead
            ? "Velden uit een lead van de gekozen inkomende bron."
            : "Voorbeeldvelden. Zodra er leads of een webhook preview zijn voor deze bron, tonen we hier echte webhookvelden.",
        items: [
          { placeholder: "{{source_payload}}", description: "Volledige ruwe webhookpayload", sampleValue: templateContext.values.source_payload },
          ...collectTemplateVariableItems("source_payload", templateContext.sourcePayload),
        ],
      },
    ];

    return sections;
  }, [previewSampleLead, resolvedSampleLead, templateContext]);

  const updateActiveTemplateField = <K extends keyof EmailTemplateConfigForm>(key: K, value: EmailTemplateConfigForm[K]) => {
    setConfigState((current) => {
      if (selectedSourceId === DEFAULT_TEMPLATE_SOURCE_ID) {
        return {
          ...current,
          default_template: {
            ...current.default_template,
            [key]: value,
          },
        };
      }

      return {
        ...current,
        by_source: {
          ...current.by_source,
          [selectedSourceId]: {
            ...(current.by_source[selectedSourceId] ?? current.default_template),
            [key]: value,
          },
        },
      };
    });
  };

  const insertPlaceholder = (field: keyof EmailTemplateConfigForm, placeholder: string) => {
    const target = field === "subject_template" ? subjectInputRef.current : bodyTextareaRef.current;
    const currentValue = activeTemplate[field];
    const start = target?.selectionStart ?? currentValue.length;
    const end = target?.selectionEnd ?? currentValue.length;
    const nextValue = `${currentValue.slice(0, start)}${placeholder}${currentValue.slice(end)}`;

    updateActiveTemplateField(field, nextValue);

    requestAnimationFrame(() => {
      if (!target) return;
      const cursor = start + placeholder.length;
      target.focus();
      target.setSelectionRange(cursor, cursor);
    });
  };

  const resetCurrentTemplate = () => {
    setConfigState((current) => {
      if (selectedSourceId === DEFAULT_TEMPLATE_SOURCE_ID) {
        return {
          ...current,
          default_template: getDefaultTemplateForm(),
        };
      }

      const nextBySource = { ...current.by_source };
      delete nextBySource[selectedSourceId];
      return {
        ...current,
        by_source: nextBySource,
      };
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");
      const { error } = await supabase
        .from("partner_products")
        .update({ email_template_config: serializeConfig(configState) })
        .eq("id", product.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
      toast({ title: "Mailtemplate opgeslagen" });
    },
    onError: (error) => {
      toast({ title: "Opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4" />
            Mail template
          </DialogTitle>
          <DialogDescription>
            Beheer de leadmail per inkomende bron. Zo blijven mappings voor bijvoorbeeld `Meta - Gevelwerken` los van andere bronnen binnen dezelfde sector.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,360px)]">
          <div className="space-y-5">
            <div className="grid gap-3 rounded-lg border bg-muted/20 p-4 md:grid-cols-2">
              <div>
                <p className="text-sm text-muted-foreground">Ontvanger</p>
                <p className="font-medium text-foreground">{product?.delivery_email || "Nog geen mailontvanger ingesteld"}</p>
              </div>
              <div>
                <Label className="mb-2 block">Inkomende leadbron</Label>
                <Select value={selectedSourceId} onValueChange={setSelectedSourceId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Kies leadbron" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={DEFAULT_TEMPLATE_SOURCE_ID}>Standaard voor alle bronnen</SelectItem>
                    {(leadSources ?? []).map((source) => (
                      <SelectItem key={source.id} value={source.id}>{source.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-2 text-xs text-muted-foreground">
                  Kies hier welke inkomende webhookbron je wilt mappen. Elke bron kan zijn eigen mailtemplate hebben.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label>Onderwerp template</Label>
                <TemplateVariablePicker
                  buttonLabel="Onderwerp velden tonen"
                  sections={variableSections}
                  onSelect={(placeholder) => insertPlaceholder("subject_template", placeholder)}
                />
              </div>
              <Input
                ref={subjectInputRef}
                value={activeTemplate.subject_template}
                onChange={(event) => updateActiveTemplateField("subject_template", event.target.value)}
                placeholder={DEFAULT_EMAIL_SUBJECT_TEMPLATE}
              />
              <p className="text-xs text-muted-foreground">
                Klik op het icoon rechts om placeholders in te voegen voor de gekozen leadbron.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label>Mail body template</Label>
                <TemplateVariablePicker
                  buttonLabel="Mail body velden tonen"
                  sections={variableSections}
                  onSelect={(placeholder) => insertPlaceholder("body_template", placeholder)}
                />
              </div>
              <Textarea
                ref={bodyTextareaRef}
                value={activeTemplate.body_template}
                onChange={(event) => updateActiveTemplateField("body_template", event.target.value)}
                className="min-h-[260px] font-mono text-xs"
                placeholder={DEFAULT_EMAIL_BODY_TEMPLATE}
              />
              <p className="text-xs text-muted-foreground">
                Voorbeelden: <code>{`{{address}}`}</code>, <code>{`{{housing_data.straatnaam_en_nummer}}`}</code>, <code>{`{{source_payload.adres}}`}</code>, <code>{`{{tracking_data.utm_campaign}}`}</code>
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={resetCurrentTemplate}>
                Reset huidige bron
              </Button>
              <Button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                <Save className="mr-2 h-4 w-4" />
                {saveMutation.isPending ? "Opslaan..." : "Opslaan"}
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/20 p-4">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Preview onderwerp</p>
              <p className="mt-2 text-sm font-medium text-foreground">{subjectPreview || "—"}</p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-4">
              <p className="mb-3 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Preview mail</p>
              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <div className="mb-3 rounded-xl bg-muted/20 px-3 py-2 text-sm">
                  <span className="font-medium text-foreground">Onderwerp:</span>{" "}
                  <span className="text-muted-foreground">{subjectPreview || "—"}</span>
                </div>
                <div dangerouslySetInnerHTML={{ __html: emailPreviewHtml }} />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Preview gebruikt{" "}
                {resolvedSampleLead
                  ? selectedSourceId === DEFAULT_TEMPLATE_SOURCE_ID
                    ? "de meest recente lead voor dit product"
                    : `een lead uit ${selectedLeadSource?.name ?? "de gekozen bron"}`
                  : selectedSourceId === DEFAULT_TEMPLATE_SOURCE_ID
                    ? "voorbeelddata voor dit product"
                    : `voorbeelddata omdat er nog geen lead is voor ${selectedLeadSource?.name ?? "deze bron"}`}.
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
