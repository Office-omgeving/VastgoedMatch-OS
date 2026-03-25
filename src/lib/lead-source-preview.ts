import type { Json, Tables } from "@/integrations/supabase/types";

export type LeadTemplateSample = Pick<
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

export type LeadSourcePreviewSample = {
  input_errors?: string[];
  mode?: string;
  normalized_lead?: Partial<LeadTemplateSample> | null;
  payload?: Record<string, unknown>;
  preview_version?: number;
  recent_lead_id?: string | null;
  tested_at?: string;
  tested_by?: string;
  validation_errors?: string[];
};

type LeadSourcePreviewCarrier = Pick<Tables<"lead_sources">, "default_product" | "extra_config" | "id" | "name">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function getJsonRecord(value: unknown) {
  return isRecord(value) ? value : null;
}

export function getLeadSourcePreviewSample(extraConfig: Json | null | undefined): LeadSourcePreviewSample | null {
  if (!isRecord(extraConfig)) return null;

  const sample = extraConfig.webhook_preview_sample;
  if (!isRecord(sample)) return null;

  return {
    input_errors: Array.isArray(sample.input_errors)
      ? sample.input_errors.filter((value): value is string => typeof value === "string")
      : undefined,
    mode: getString(sample.mode) ?? undefined,
    normalized_lead: getJsonRecord(sample.normalized_lead) as Partial<LeadTemplateSample> | null,
    payload: getJsonRecord(sample.payload) ?? undefined,
    preview_version: typeof sample.preview_version === "number" ? sample.preview_version : undefined,
    recent_lead_id: getString(sample.recent_lead_id),
    tested_at: getString(sample.tested_at) ?? undefined,
    tested_by: getString(sample.tested_by) ?? undefined,
    validation_errors: Array.isArray(sample.validation_errors)
      ? sample.validation_errors.filter((value): value is string => typeof value === "string")
      : undefined,
  };
}

export function getLeadSampleFromPreview(source: LeadSourcePreviewCarrier | null | undefined): LeadTemplateSample | null {
  const preview = source ? getLeadSourcePreviewSample(source.extra_config) : null;
  const lead = preview?.normalized_lead;
  if (!lead || !isRecord(lead)) return null;

  return {
    campaign_source: getString(lead.campaign_source),
    email: getString(lead.email),
    external_lead_id: getString(lead.external_lead_id),
    first_name: getString(lead.first_name),
    housing_data: getJsonRecord(lead.housing_data) ?? null,
    id: getString(lead.id) ?? preview?.recent_lead_id ?? `${source?.id ?? "preview"}-preview`,
    last_name: getString(lead.last_name),
    lead_source_id: getString(lead.lead_source_id) ?? source?.id ?? null,
    name: getString(lead.name) ?? "Preview lead",
    phone: getString(lead.phone),
    postcode: getString(lead.postcode) ?? "0000",
    product: getString(lead.product) ?? source?.default_product ?? "vochtbestrijding",
    source_payload: getJsonRecord(lead.source_payload) ?? {},
    tracking_data: getJsonRecord(lead.tracking_data) ?? {},
  };
}

export function getLatestPreviewSource(
  sources: LeadSourcePreviewCarrier[] | null | undefined,
) {
  if (!sources?.length) return null;

  return sources
    .map((source) => ({
      preview: getLeadSourcePreviewSample(source.extra_config),
      sampleLead: getLeadSampleFromPreview(source),
      source,
    }))
    .filter((entry) => entry.preview && entry.sampleLead)
    .sort((a, b) => {
      const aTime = a.preview?.tested_at ? new Date(a.preview.tested_at).getTime() : 0;
      const bTime = b.preview?.tested_at ? new Date(b.preview.tested_at).getTime() : 0;
      return bTime - aTime;
    })[0] ?? null;
}
