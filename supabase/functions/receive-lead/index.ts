import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getPortalTestMode } from "../_shared/portal-test-mode.ts";
import { screenLeadQuality } from "../_shared/lead-quality.ts";
import { reportAppError } from "../_shared/error-monitoring.ts";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "../../../src/lib/supabase-namespace.ts";
import { resolveWebhookAddressParts } from "../../../src/lib/lead-address.ts";
import { formEntriesToJson, isWebhookBodyRecord, parseStructuredWebhookBody, type JsonRecord } from "../../../src/lib/webhook-body.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-api-key, x-source-key, x-source-slug",
};

const VALID_PRODUCTS = [
  "thuisbatterijen_zonnepanelen",
  "gevelwerken",
  "dakwerken",
  "ramen_en_deuren",
  "vochtbestrijding",
  "vastgoed",
];

const TRACKING_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "fbclid",
  "gclid",
  "ttclid",
  "msclkid",
  "campaign_id",
  "campaign_name",
  "adset_id",
  "adset_name",
  "ad_id",
  "ad_name",
  "form_id",
  "form_name",
  "creative_id",
  "creative_name",
  "placement",
  "hook_id",
  "hook_name",
  "platform",
];

const EXTERNAL_LEAD_ID_KEYS = [
  "external_lead_id",
  "leadgen_id",
  "meta_lead_id",
  "form_response_id",
  "submission_id",
];

const RESERVED_HOUSING_KEYS = new Set([
  "api_key",
  "authorization",
  "campaign_source",
  "consent_at",
  "consent_given",
  "consent_ip",
  "consent_source",
  "consent_text",
  "data",
  "email",
  "external_lead_id",
  "firstname",
  "first_name",
  "firstName",
  "fistname",
  "form_data",
  "full_name",
  "housing_data",
  "last_name",
  "lastName",
  "lastname",
  "legal_basis",
  "max_distributions",
  "meta",
  "mobile",
  "name",
  "phone",
  "platform",
  "postal_code",
  "postcode",
  "product",
  "source",
  "source_key",
  "source_slug",
  "surname",
  "telephone",
  "tracking",
  "tracking_data",
  "utm",
  "voornaam",
  "zipcode",
]);

for (const key of [...TRACKING_KEYS, ...EXTERNAL_LEAD_ID_KEYS]) {
  RESERVED_HOUSING_KEYS.add(key);
}

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "tempmail.com", "throwaway.email",
  "yopmail.com", "sharklasers.com", "guerrillamailblock.com", "grr.la",
  "dispostable.com", "trashmail.com", "10minutemail.com", "temp-mail.org",
  "fakeinbox.com", "mailnesia.com", "maildrop.cc", "discard.email",
]);

const HOUSING_KEY_ALIASES: Record<string, string> = {
  adres: "straatnaam_en_nummer",
  address: "straatnaam_en_nummer",
  city: "city",
  gemeente: "city",
  municipality: "city",
  stad: "city",
  straat: "straatnaam_en_nummer",
  straatnaam: "straatnaam_en_nummer",
  straatnaam_en_nummer: "straatnaam_en_nummer",
  street: "straatnaam_en_nummer",
  street_address: "straatnaam_en_nummer",
  streetaddress: "straatnaam_en_nummer",
  town: "city",
  woonplaats: "city",
};

const FORWARD_WEBHOOK_TIMEOUT_MS = 8000;
const DISTRIBUTE_LEAD_TIMEOUT_MS = 15000;

type LeadSourceConfig = {
  api_key: string;
  capture_raw_payload: boolean;
  default_campaign_source: string | null;
  default_consent_source: string | null;
  default_consent_text: string | null;
  default_max_distributions: number;
  default_product: string | null;
  extra_config: JsonRecord | null;
  forward_auth_header: string | null;
  forward_auth_token: string | null;
  forward_include_raw_payload: boolean;
  forward_include_tracking: boolean;
  forward_lead_enabled: boolean;
  forward_webhook_url: string | null;
  id: string;
  ingest_key: string;
  is_active: boolean;
  name: string;
  platform: string;
  slug: string;
};

type LeadPreviewLead = {
  campaign_source: string | null;
  consent_at: string | null;
  consent_given: boolean;
  consent_ip: string | null;
  consent_source: string | null;
  consent_text: string | null;
  email: string | null;
  external_lead_id: string | null;
  first_name: string | null;
  housing_data: JsonRecord | null;
  lead_source_id: string | null;
  last_name: string | null;
  legal_basis: string | null;
  max_distributions: number;
  name: string;
  phone: string | null;
  postcode: string;
  product: string;
  source_payload: JsonRecord;
  tracking_data: JsonRecord;
};

type LeadPreviewResult = {
  campaignSource: string | null;
  clientIp: string | null;
  consentGiven: boolean;
  consentSource: string | null;
  consentText: string | null;
  email: string | null;
  externalLeadId: string | null;
  firstName: string | null;
  housingData: JsonRecord | null;
  inputErrors: string[];
  lastName: string | null;
  lead: LeadPreviewLead;
  legalBasis: string | null;
  maxDistributions: number;
  name: string | null;
  phone: string | null;
  postcode: string | null;
  product: string | null;
  sourcePayload: JsonRecord;
  trackingData: JsonRecord;
  validationErrors: string[];
};

type ReplayLeadRow = Pick<
  LeadMatch,
  | "campaign_source"
  | "email"
  | "external_lead_id"
  | "first_name"
  | "housing_data"
  | "id"
  | "last_name"
  | "name"
  | "phone"
  | "postcode"
  | "product"
  | "source_payload"
  | "tracking_data"
>;

const isRecord = isWebhookBodyRecord;

function getString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function getNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function getBoolean(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}

function getBooleanOrDefault(value: unknown, fallback: boolean): boolean {
  return value === undefined || value === null || value === "" ? fallback : getBoolean(value);
}

function compactObject(input: JsonRecord): JsonRecord {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined && value !== null && value !== "")
  );
}

async function fetchWithTimeout(
  input: string | URL | Request,
  init: RequestInit,
  timeoutMs: number,
) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(`Timed out after ${timeoutMs}ms`), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

function mergeJsonValues(existing: unknown, incoming: unknown): JsonRecord | null {
  const existingRecord = isRecord(existing) ? existing : null;
  const incomingRecord = isRecord(incoming) ? incoming : null;

  if (existingRecord && incomingRecord) {
    return { ...existingRecord, ...incomingRecord };
  }

  return incomingRecord ?? existingRecord;
}

function stripValidationErrors(value: unknown): JsonRecord | null {
  if (!isRecord(value)) return null;
  const next = { ...value };
  delete next.validation_errors;
  return next;
}

function normalizeHousingKey(rawKey: string) {
  const normalized = rawKey.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const canonical = HOUSING_KEY_ALIASES[normalized];

  return {
    canonicalKey: canonical ?? rawKey,
    isAlias: Boolean(canonical && canonical !== rawKey),
  };
}

function assignHousingValue(target: JsonRecord, rawKey: string, value: unknown) {
  const { canonicalKey, isAlias } = normalizeHousingKey(rawKey);
  const existingValue = target[canonicalKey];

  if (isAlias && existingValue !== undefined && existingValue !== null && existingValue !== "") {
    return;
  }

  target[canonicalKey] = value;
}

function resolvePostcode(body: JsonRecord): string | null {
  return resolveWebhookAddressParts(body).postcode;
}

function extractHousingData(body: JsonRecord): JsonRecord | null {
  const base: JsonRecord = {};

  const nestedHousingData = isRecord(body.housing_data)
    ? body.housing_data
    : isRecord(body.form_data)
      ? body.form_data
      : null;

  if (nestedHousingData) {
    for (const [key, value] of Object.entries(nestedHousingData)) {
      if (value === undefined || value === null || value === "") continue;
      assignHousingValue(base, key, value);
    }
  }

  const resolvedAddress = resolveWebhookAddressParts(body);
  const city = resolvedAddress.city;
  const postcode = resolvedAddress.postcode;
  const normalizedStreetAddress = resolvedAddress.streetAddress;

  if (normalizedStreetAddress) {
    assignHousingValue(base, "straatnaam_en_nummer", normalizedStreetAddress);
  }

  if (city) {
    assignHousingValue(base, "city", city);
  }

  if (postcode) {
    assignHousingValue(base, "postcode", postcode);
  }

  for (const [key, value] of Object.entries(body)) {
    if (RESERVED_HOUSING_KEYS.has(key)) continue;
    if (value === undefined || value === null || value === "") continue;
    assignHousingValue(base, key, value);
  }

  return Object.keys(base).length > 0 ? base : null;
}

function normalizePhone(phone: string): string {
  let p = phone.replace(/[\s\-().]/g, "");
  if (p.startsWith("+32")) p = "0" + p.slice(3);
  if (p.startsWith("0032")) p = "0" + p.slice(4);
  if (p.startsWith("+31")) p = "0" + p.slice(3);
  if (p.startsWith("0031")) p = "0" + p.slice(4);
  return p;
}

function validatePhone(phone: string | null | undefined): string | null {
  if (!phone || phone.trim() === "") return null;
  const normalized = normalizePhone(phone);
  if (!/^0\d+$/.test(normalized)) return "Ongeldig telefoonnummer: moet beginnen met 0 of landcode (+31/+32)";
  if (normalized.startsWith("04") && normalized.length === 10) return null;
  if (/^0[2-9]/.test(normalized) && !normalized.startsWith("04") && (normalized.length === 9 || normalized.length === 10)) return null;
  if (normalized.startsWith("06") && normalized.length === 10) return null;
  if (/^0[1-9]\d/.test(normalized) && normalized.length === 10) return null;
  return "Ongeldig telefoonnummer: geen geldig BE/NL nummer";
}

function validateEmail(email: string | null | undefined): string | null {
  if (!email || email.trim() === "") return null;
  const trimmed = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return "Ongeldig e-mailadres formaat";
  const domain = trimmed.split("@")[1];
  if (DISPOSABLE_DOMAINS.has(domain)) return `Wegwerp e-mailadres niet toegestaan (${domain})`;
  return null;
}

function validatePostcode(postcode: string | null | undefined): string | null {
  if (!postcode || postcode.trim() === "") return null;
  const trimmed = postcode.trim().toUpperCase().replace(/\s/g, "");
  if (/^\d{4}$/.test(trimmed)) {
    const num = parseInt(trimmed);
    if (num >= 1000 && num <= 9999) return null;
    return "Ongeldige Belgische postcode (1000-9999)";
  }
  if (/^\d{4}[A-Z]{2}$/.test(trimmed)) {
    const num = parseInt(trimmed.slice(0, 4));
    if (num >= 1000 && num <= 9999) return null;
    return "Ongeldige Nederlandse postcode";
  }
  return "Ongeldige postcode: gebruik BE (1234) of NL (1234AB) formaat";
}

function hasUsablePostcode(postcode: string | null | undefined) {
  return Boolean(postcode && postcode.trim() && postcode.trim() !== "0000");
}

function extractAuthorizationToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [scheme, token] = auth.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token.trim() : null;
}

async function requireAdminUserId(
  supabase: ReturnType<typeof createClient>,
  req: Request,
) {
  const accessToken = extractAuthorizationToken(req);
  if (!accessToken) return null;

  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) return null;

  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin", { _user_id: authData.user.id });
  if (adminError || !isAdmin) return null;

  return authData.user.id;
}

function resolveName(body: JsonRecord): string | null {
  const direct = getString(body.name) || getString(body.full_name);
  if (direct) return direct;
  const firstName = resolveFirstName(body);
  const lastName = resolveLastName(body);
  const joined = [firstName, lastName].filter(Boolean).join(" ").trim();
  return joined.length > 0 ? joined : null;
}

function resolveFirstName(body: JsonRecord): string | null {
  return (
    getString(body.first_name) ||
    getString(body.firstname) ||
    getString(body.fistname) ||
    getString(body.firstName) ||
    getString(body.voornaam)
  );
}

function resolveLastName(body: JsonRecord): string | null {
  return (
    getString(body.last_name) ||
    getString(body.lastname) ||
    getString(body.lastName) ||
    getString(body.surname) ||
    getString(body.family_name) ||
    getString(body.achternaam)
  );
}

function extractTrackingData(body: JsonRecord, source: LeadSourceConfig | null): JsonRecord {
  const tracking: JsonRecord = {};
  const extraConfig = isRecord(source?.extra_config) ? source.extra_config : {};
  const captureFields = Array.isArray(extraConfig.capture_fields)
    ? extraConfig.capture_fields.filter((value): value is string => typeof value === "string")
    : [];

  for (const key of [...TRACKING_KEYS, ...captureFields]) {
    const value = body[key];
    if (value !== undefined && value !== null && value !== "") tracking[key] = value;
  }

  if (isRecord(body.tracking_data)) Object.assign(tracking, body.tracking_data);
  if (isRecord(body.tracking)) Object.assign(tracking, body.tracking);
  if (isRecord(body.utm)) {
    Object.entries(body.utm).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") tracking[`utm_${key}`] = value;
    });
  }
  if (isRecord(body.meta)) tracking.meta = body.meta;

  if (source) {
    tracking.source = compactObject({
      id: source.id,
      slug: source.slug,
      name: source.name,
      platform: source.platform,
    });
  }

  return compactObject(tracking);
}

function extractExternalLeadId(body: JsonRecord): string | null {
  for (const key of EXTERNAL_LEAD_ID_KEYS) {
    const value = getString(body[key]);
    if (value) return value;
  }
  return null;
}

async function resolveLeadSource(supabase: ReturnType<typeof createClient>, req: Request, body: JsonRecord) {
  const url = new URL(req.url);
  const sourceKey = getString(body.source_key) || req.headers.get("x-source-key") || url.searchParams.get("source_key");
  const sourceSlug = getString(body.source_slug) || getString(body.source) || req.headers.get("x-source-slug") || url.searchParams.get("source");

  if (!sourceKey && !sourceSlug) {
    return { source: null, attempted: false };
  }

  let query = supabase.from("lead_sources").select("*").eq("app_namespace", APP_RECORD_NAMESPACE).eq("is_active", true);
  if (sourceKey) {
    query = query.eq("ingest_key", sourceKey);
  } else if (sourceSlug) {
    query = query.eq("slug", sourceSlug);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;

  return { source: (data as LeadSourceConfig | null), attempted: true };
}

function buildLeadPreview(params: {
  body: JsonRecord;
  parsedBody: JsonRecord;
  req: Request;
  source: LeadSourceConfig | null;
}): LeadPreviewResult {
  const { body, parsedBody, req, source } = params;
  const firstName = resolveFirstName(body);
  const lastName = resolveLastName(body);
  const name = resolveName(body);
  const postcode = resolvePostcode(body);
  const product = source?.default_product || getString(body.product) || null;
  const email = getString(body.email)?.toLowerCase() || null;
  const phone = getString(body.phone) || getString(body.telephone) || getString(body.mobile);
  const campaignSource = getString(body.campaign_source) || source?.default_campaign_source || source?.name || null;
  const housingData = extractHousingData(body);
  const maxDistributions = getNumber(body.max_distributions) ?? source?.default_max_distributions ?? 3;
  const consentGiven = getBooleanOrDefault(body.consent_given, true);
  const consentSource = getString(body.consent_source) || source?.default_consent_source || source?.name || null;
  const consentText = getString(body.consent_text) || source?.default_consent_text || null;
  const legalBasis = getString(body.legal_basis) || "explicit_consent";
  const trackingData = extractTrackingData(body, source);
  const externalLeadId = extractExternalLeadId(body);
  const sourcePayload = source?.capture_raw_payload ? parsedBody : {};
  const clientIp = getString(body.consent_ip) ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip") ||
    null;

  const inputErrors: string[] = [];
  if (!name) {
    inputErrors.push("Field 'name' is required");
  }

  if (!product || !VALID_PRODUCTS.includes(product)) {
    inputErrors.push(product
      ? `Field 'product' must be one of: ${VALID_PRODUCTS.join(", ")}`
      : "Field 'product' is required");
  }

  const validationErrors: string[] = [];
  const emailError = validateEmail(email);
  if (emailError) validationErrors.push(emailError);
  const postcodeError = validatePostcode(postcode);
  if (postcodeError) validationErrors.push(postcodeError);

  return {
    campaignSource,
    clientIp,
    consentGiven,
    consentSource,
    consentText,
    email,
    externalLeadId,
    firstName,
    housingData,
    inputErrors,
    lastName,
    lead: {
      name: name ?? "",
      first_name: firstName,
      last_name: lastName,
      postcode: postcode?.trim() || "0000",
      product: product ?? "",
      email,
      phone: phone?.trim() || null,
      campaign_source: campaignSource,
      housing_data: housingData,
      max_distributions: maxDistributions,
      consent_given: consentGiven,
      consent_source: consentSource,
      consent_text: consentText,
      consent_at: consentGiven ? new Date().toISOString() : null,
      consent_ip: clientIp,
      legal_basis: legalBasis,
      lead_source_id: source?.id ?? null,
      external_lead_id: externalLeadId,
      tracking_data: trackingData,
      source_payload: sourcePayload,
    },
    legalBasis,
    maxDistributions,
    name,
    phone,
    postcode,
    product,
    sourcePayload,
    trackingData,
    validationErrors,
  };
}

function buildReplayPayloadFromLead(lead: ReplayLeadRow): JsonRecord {
  if (isRecord(lead.source_payload) && Object.keys(lead.source_payload).length > 0) {
    return lead.source_payload;
  }

  return compactObject({
    campaign_source: lead.campaign_source,
    email: lead.email,
    external_lead_id: lead.external_lead_id,
    first_name: lead.first_name,
    housing_data: isRecord(lead.housing_data) ? lead.housing_data : undefined,
    last_name: lead.last_name,
    name: lead.name,
    phone: lead.phone,
    postcode: lead.postcode,
    product: lead.product,
    tracking_data: isRecord(lead.tracking_data) ? lead.tracking_data : undefined,
  });
}

async function logForwardAttempt(
  supabase: ReturnType<typeof createClient>,
  leadSourceId: string,
  leadId: string,
  payload: JsonRecord,
  source: LeadSourceConfig,
) {
  if (!source?.forward_lead_enabled || !source?.forward_webhook_url) return;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (source.forward_auth_header && source.forward_auth_token) {
    headers[source.forward_auth_header] = source.forward_auth_token;
  }

  try {
    const response = await fetchWithTimeout(source.forward_webhook_url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    }, FORWARD_WEBHOOK_TIMEOUT_MS);
    const responseBody = await response.text().catch(() => null);

    await supabase.from("lead_source_forward_logs").insert(withAppNamespace({
      lead_source_id: leadSourceId,
      lead_id: leadId,
      target_url: source.forward_webhook_url,
      status: response.ok ? "success" : "failed",
      status_code: response.status,
      response_body: response.ok ? responseBody : null,
      error_message: response.ok ? null : responseBody || `HTTP ${response.status}`,
    }));

    if (!response.ok) {
      await reportAppError(supabase, {
        context: {
          lead_id: leadId,
          lead_source_id: leadSourceId,
          response_status: response.status,
          source_name: source.name,
          target_url: source.forward_webhook_url,
        },
        functionName: "receive-lead",
        severity: "error",
        source: "delivery",
        tags: { channel: "lead_source_forward" },
        title: "Lead source forwarding gaf geen successtatus",
      });
    }
  } catch (error) {
    await supabase.from("lead_source_forward_logs").insert(withAppNamespace({
      lead_source_id: leadSourceId,
      lead_id: leadId,
      target_url: source.forward_webhook_url,
      status: "failed",
      error_message: String(error),
    }));
    await reportAppError(supabase, {
      context: {
        lead_id: leadId,
        lead_source_id: leadSourceId,
        source_name: source.name,
        target_url: source.forward_webhook_url,
      },
      error,
      functionName: "receive-lead",
      severity: "error",
      source: "delivery",
      tags: { channel: "lead_source_forward" },
      title: "Lead source forwarding crashte",
    });
  }
}

type LeadMatch = {
  campaign_source: string | null;
  consent_at: string | null;
  consent_given: boolean;
  consent_ip: string | null;
  consent_source: string | null;
  consent_text: string | null;
  created_at: string;
  email: string | null;
  external_lead_id: string | null;
  first_name: string | null;
  housing_data: unknown;
  id: string;
  last_name: string | null;
  lead_source_id: string | null;
  legal_basis: string | null;
  max_distributions: number;
  name: string;
  phone: string | null;
  postcode: string;
  product: string;
  source_payload: unknown;
  status: string;
  tracking_data: unknown;
  updated_at: string;
};

type StoredLeadRow = LeadMatch & {
  quality_block_distribution?: boolean | null;
  quality_status?: string | null;
  quality_summary?: string | null;
};

async function findExistingLeadForSameProduct(
  supabase: ReturnType<typeof createClient>,
  params: {
    dupeWindow: string;
    email: string | null;
    phone: string | null;
    postcode: string;
    product: string;
  },
): Promise<LeadMatch | null> {
  const { dupeWindow, email, phone, postcode, product } = params;
  const matches = new Map<string, LeadMatch>();
  const selectFields = "id, name, first_name, last_name, postcode, product, email, phone, campaign_source, housing_data, max_distributions, consent_given, consent_source, consent_text, consent_at, consent_ip, legal_basis, lead_source_id, external_lead_id, tracking_data, source_payload, status, created_at, updated_at";

  if (email) {
    const { data: emailMatches, error } = await supabase
      .from("leads")
      .select(selectFields)
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .eq("email", email)
      .eq("postcode", postcode)
      .eq("product", product)
      .gte("created_at", dupeWindow)
      .order("updated_at", { ascending: false })
      .limit(5);

    if (error) throw error;
    emailMatches?.forEach((lead) => matches.set(lead.id, lead as LeadMatch));
  }

  if (phone) {
    const normalizedPhone = normalizePhone(phone);
    const { data: phoneCandidates, error } = await supabase
      .from("leads")
      .select(selectFields)
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .eq("postcode", postcode)
      .eq("product", product)
      .not("phone", "is", null)
      .gte("created_at", dupeWindow)
      .order("updated_at", { ascending: false });

    if (error) throw error;
    phoneCandidates
      ?.filter((lead) => lead.phone && normalizePhone(lead.phone) === normalizedPhone)
      .forEach((lead) => matches.set(lead.id, lead as LeadMatch));
  }

  return [...matches.values()].sort((a, b) => {
    const aTime = new Date(a.updated_at || a.created_at).getTime();
    const bTime = new Date(b.updated_at || b.created_at).getTime();
    return bTime - aTime;
  })[0] ?? null;
}

async function invokeDistributeLead(leadId: string) {
  const distributeUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/distribute-lead`;
  const distRes = await fetchWithTimeout(distributeUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
    },
    body: JSON.stringify({ lead_id: leadId }),
  }, DISTRIBUTE_LEAD_TIMEOUT_MS);

  return await distRes.json().catch(() => null);
}

function scheduleBackgroundTask(task: Promise<unknown>, label: string) {
  const runtime = (globalThis as typeof globalThis & {
    EdgeRuntime?: { waitUntil?: (promise: Promise<unknown>) => void };
  }).EdgeRuntime;

  const guardedTask = task.catch((error) => {
    console.error(`${label} failed:`, error);
  });

  if (typeof runtime?.waitUntil === "function") {
    runtime.waitUntil(guardedTask);
    return;
  }

  void guardedTask;
}

async function runLeadPostProcessing(params: {
  forwardEvent: "lead.received" | "lead.updated";
  forwardPayload: JsonRecord;
  lead: StoredLeadRow;
  mode: "create" | "update";
  product: string;
  req: Request;
  shouldDistribute: boolean;
  source: LeadSourceConfig | null;
  supabase: ReturnType<typeof createClient>;
  testModeEnabled: boolean;
  trackingData: JsonRecord;
}) {
  const {
    forwardEvent,
    forwardPayload,
    lead,
    mode,
    product,
    req,
    shouldDistribute,
    source,
    supabase,
    testModeEnabled,
    trackingData,
  } = params;

  let screenedLead = lead;
  let distribution = null;

  try {
    const screening = await screenLeadQuality({
      lead,
      supabase,
      triggerSource: "receive_lead",
    });
    screenedLead = screening.lead as StoredLeadRow;
  } catch (screeningError) {
    screenedLead = {
      ...lead,
      quality_block_distribution: true,
      quality_status: "review",
      quality_summary: "Leadkwaliteit kon niet gecontroleerd worden.",
    };
    console.error(`Lead quality screening failed on ${mode}:`, screeningError);
    await reportAppError(supabase, {
      context: { lead_id: lead.id, mode, product },
      error: screeningError,
      functionName: "receive-lead",
      request: req,
      severity: "error",
      source: "delivery",
      tags: { channel: "lead_quality" },
      title: mode === "create"
        ? "Leadkwaliteit na nieuwe lead crashte"
        : "Leadkwaliteit na lead-update crashte",
    });
  }

  if (!testModeEnabled && shouldDistribute && !screenedLead.quality_block_distribution) {
    try {
      distribution = await invokeDistributeLead(lead.id);
    } catch (distributionError) {
      console.error(`Auto-distribute ${mode} failed:`, distributionError);
      await reportAppError(supabase, {
        context: { lead_id: lead.id, mode, product },
        error: distributionError,
        functionName: "receive-lead",
        request: req,
        severity: "error",
        source: "delivery",
        tags: { channel: "auto_distribute" },
        title: mode === "create"
          ? "Auto-distributie na nieuwe lead crashte"
          : "Auto-distributie na lead-update crashte",
      });
    }
  }

  if (source && !testModeEnabled) {
    await logForwardAttempt(supabase, source.id, lead.id, compactObject({
      event: forwardEvent,
      source: {
        id: source.id,
        name: source.name,
        slug: source.slug,
        platform: source.platform,
      },
      lead,
      distribution,
      tracking_data: source.forward_include_tracking ? trackingData : undefined,
      raw_payload: source.forward_include_raw_payload ? forwardPayload : undefined,
    }), source);
  }
}

function queueLeadPostProcessing(params: Parameters<typeof runLeadPostProcessing>[0]) {
  scheduleBackgroundTask((async () => {
    try {
      await runLeadPostProcessing(params);
    } catch (error) {
      await reportAppError(params.supabase, {
        context: { lead_id: params.lead.id, mode: params.mode, product: params.product },
        error,
        functionName: "receive-lead",
        request: params.req,
        severity: "error",
        source: "delivery",
        tags: { channel: "post_processing" },
        title: "Asynchrone lead-verwerking crashte",
      });
      throw error;
    }
  })(), `receive-lead post-processing (${params.lead.id})`);
}

async function parseIncomingRequestBody(req: Request): Promise<JsonRecord | null> {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";

  if (
    contentType.includes("multipart/form-data") ||
    contentType.includes("application/x-www-form-urlencoded")
  ) {
    const formData = await req.formData().catch(() => null);
    if (!formData) return null;

    const entries = Array.from(formData.entries())
      .filter((entry): entry is [string, string] => typeof entry[1] === "string");

    const parsed = formEntriesToJson(entries);
    return Object.keys(parsed).length > 0 ? parsed : {};
  }

  const rawBody = await req.text().catch(() => "");
  return parseStructuredWebhookBody(rawBody, contentType);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const parsedBody = await parseIncomingRequestBody(req);
  if (!isRecord(parsedBody)) {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = isRecord(parsedBody.data)
      ? { ...parsedBody, ...parsedBody.data }
      : parsedBody;
    const action = getString(parsedBody.action) || getString(body.action);

    if (action === "preview_source") {
      const actorUserId = await requireAdminUserId(supabase, req);
      if (!actorUserId) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const sourceId = getString(body.source_id);
      if (!sourceId) {
        return new Response(JSON.stringify({ error: "source_id is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: sourceRecord, error: sourceError } = await supabase
        .from("lead_sources")
        .select("*")
        .eq("id", sourceId)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .maybeSingle();

      if (sourceError) throw sourceError;
      if (!sourceRecord) {
        return new Response(JSON.stringify({ error: "Lead source not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const source = sourceRecord as LeadSourceConfig;
      const useRecentLead = getBoolean(body.use_recent_lead);
      let previewPayload: JsonRecord | null = isRecord(parsedBody.payload)
        ? parsedBody.payload
        : isRecord(body.payload)
          ? body.payload
          : null;
      let recentLeadId: string | null = null;

      if (useRecentLead) {
        const { data: recentLead, error: recentLeadError } = await supabase
          .from("leads")
          .select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, external_lead_id, housing_data, tracking_data, source_payload")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .eq("lead_source_id", source.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (recentLeadError) throw recentLeadError;
        if (!recentLead) {
          return new Response(JSON.stringify({ error: "Voor deze bron is nog geen recente lead beschikbaar." }), {
            status: 404,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        recentLeadId = recentLead.id;
        previewPayload = buildReplayPayloadFromLead(recentLead as ReplayLeadRow);
      }

      if (!previewPayload) {
        return new Response(JSON.stringify({ error: "payload is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const previewBody = isRecord(previewPayload.data)
        ? { ...previewPayload, ...previewPayload.data }
        : previewPayload;
      const preview = buildLeadPreview({
        body: previewBody,
        parsedBody: previewPayload,
        req,
        source,
      });
      const testedAt = new Date().toISOString();
      const extraConfig = isRecord(source.extra_config) ? source.extra_config : {};
      const previewSample = compactObject({
        input_errors: preview.inputErrors.length > 0 ? preview.inputErrors : undefined,
        mode: useRecentLead ? "recent_lead" : "custom_payload",
        normalized_lead: preview.lead,
        payload: previewPayload,
        preview_version: 1,
        recent_lead_id: recentLeadId ?? undefined,
        tested_at: testedAt,
        tested_by: actorUserId,
        validation_errors: preview.validationErrors.length > 0 ? preview.validationErrors : undefined,
      });

      const { error: updateError } = await supabase
        .from("lead_sources")
        .update({
          extra_config: {
            ...extraConfig,
            webhook_preview_sample: previewSample,
          },
        })
        .eq("id", source.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (updateError) throw updateError;

      return new Response(JSON.stringify({
        preview: previewSample,
        source: {
          id: source.id,
          name: source.name,
          platform: source.platform,
          slug: source.slug,
        },
        success: true,
        valid: preview.inputErrors.length === 0 && preview.validationErrors.length === 0,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const testMode = await getPortalTestMode(supabase);
    const { source, attempted } = await resolveLeadSource(supabase, req, body);

    const url = new URL(req.url);
    const providedApiKey =
      req.headers.get("x-api-key") ||
      getString(body.api_key) ||
      url.searchParams.get("api_key") ||
      extractAuthorizationToken(req);

    if (source) {
      if (providedApiKey !== source.api_key) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else {
      if (attempted) {
        return new Response(JSON.stringify({ error: "Unknown or inactive lead source" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const expectedKey = Deno.env.get("WEBHOOK_API_KEY");
      if (expectedKey && providedApiKey !== expectedKey) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const preview = buildLeadPreview({
      body,
      parsedBody,
      req,
      source,
    });
    const {
      campaignSource,
      clientIp,
      consentGiven,
      consentSource,
      consentText,
      email,
      externalLeadId,
      firstName,
      housingData,
      inputErrors,
      lastName,
      lead: leadBase,
      legalBasis,
      maxDistributions,
      name,
      phone,
      postcode,
      product,
      sourcePayload,
      trackingData,
      validationErrors,
    } = preview;

    if (inputErrors.length > 0) {
      return new Response(
        JSON.stringify({ error: inputErrors[0] }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const resolvedPostcode = leadBase.postcode;
    const resolvedProduct = leadBase.product;

    if (validationErrors.length > 0) {
      const validationMessage = `Lead rejected due to validation errors: ${validationErrors.join("; ")}`;
      const { data: rejectedLead, error } = await supabase.from("leads").insert(withAppNamespace({
        ...leadBase,
        housing_data: {
          ...(housingData ?? {}),
          validation_errors: validationErrors,
        },
        rejection_reason: validationMessage,
        status: "rejected",
      })).select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, housing_data, tracking_data, source_payload, status, created_at, lead_source_id, external_lead_id").single();

      if (error) {
        console.error("Insert error:", error);
        await reportAppError(supabase, {
          context: { lead_source_id: source?.id ?? null, product: resolvedProduct },
          error,
          functionName: "receive-lead",
          request: req,
          severity: "error",
          source: "edge-function",
          title: "Rejected lead kon niet opgeslagen worden",
        });
        return new Response(JSON.stringify({ error: "Failed to create lead" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (source && !testMode.enabled) {
        scheduleBackgroundTask(logForwardAttempt(supabase, source.id, rejectedLead.id, compactObject({
          event: "lead.received",
          source: {
            id: source.id,
            name: source.name,
            slug: source.slug,
            platform: source.platform,
          },
          lead: rejectedLead,
          tracking_data: source.forward_include_tracking ? trackingData : undefined,
          raw_payload: source.forward_include_raw_payload ? sourcePayload : undefined,
          validation_errors: validationErrors,
        }), source), `receive-lead rejected forward (${rejectedLead.id})`);
      }

      return new Response(JSON.stringify({
        success: false,
        error: validationMessage,
        lead: rejectedLead,
        test_mode: testMode.enabled,
        validation_errors: validationErrors,
        message: validationMessage,
      }), {
        status: 422,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const dupeWindow = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const existingLead = hasUsablePostcode(resolvedPostcode)
      ? await findExistingLeadForSameProduct(supabase, {
        dupeWindow,
        email,
        phone,
        postcode: resolvedPostcode,
        product: resolvedProduct,
      })
      : null;

    if (existingLead) {
      const nextStatus = existingLead.status === "rejected" || existingLead.status === "duplicate"
        ? "new"
        : existingLead.status;
      const mergedHousingData = mergeJsonValues(stripValidationErrors(existingLead.housing_data), housingData);
      const mergedTrackingData = mergeJsonValues(existingLead.tracking_data, trackingData);
      const nextSourcePayload = source?.capture_raw_payload
        ? parsedBody
        : (isRecord(existingLead.source_payload) ? existingLead.source_payload : {});

      const { data: updatedLead, error: updateError } = await supabase
        .from("leads")
        .update({
          campaign_source: campaignSource ?? existingLead.campaign_source,
          consent_at: consentGiven ? new Date().toISOString() : existingLead.consent_at,
          consent_given: consentGiven || existingLead.consent_given,
          consent_ip: clientIp ?? existingLead.consent_ip,
          consent_source: consentSource ?? existingLead.consent_source,
          consent_text: consentText ?? existingLead.consent_text,
          email: email ?? existingLead.email,
          external_lead_id: externalLeadId ?? existingLead.external_lead_id,
          first_name: firstName ?? existingLead.first_name,
          housing_data: mergedHousingData,
          last_name: lastName ?? existingLead.last_name,
          lead_source_id: source?.id ?? existingLead.lead_source_id,
          legal_basis: legalBasis ?? existingLead.legal_basis,
          max_distributions: maxDistributions ?? existingLead.max_distributions,
          name,
          phone: phone?.trim() || existingLead.phone,
          postcode: resolvedPostcode,
          source_payload: nextSourcePayload,
          status: nextStatus,
          tracking_data: mergedTrackingData,
        })
        .eq("id", existingLead.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, housing_data, tracking_data, source_payload, status, created_at, updated_at, lead_source_id, external_lead_id")
        .single();

      if (updateError || !updatedLead) {
        console.error("Update error:", updateError);
        await reportAppError(supabase, {
          context: { existing_lead_id: existingLead.id, lead_source_id: source?.id ?? null, product: resolvedProduct },
          error: updateError,
          functionName: "receive-lead",
          request: req,
          severity: "error",
          source: "edge-function",
          title: "Bestaande lead kon niet bijgewerkt worden",
        });
        return new Response(JSON.stringify({ error: "Failed to update existing lead" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { count: existingDistributionCount, error: distCountError } = await supabase
        .from("distributions")
        .select("id", { count: "exact", head: true })
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("lead_id", existingLead.id);

      if (distCountError) {
        console.error("Distribution count error:", distCountError);
      }

      queueLeadPostProcessing({
        forwardEvent: "lead.updated",
        forwardPayload: parsedBody,
        lead: updatedLead as StoredLeadRow,
        mode: "update",
        product: resolvedProduct,
        req,
        shouldDistribute: hasUsablePostcode(resolvedPostcode) && nextStatus === "new" && !distCountError && (existingDistributionCount ?? 0) === 0,
        source,
        supabase,
        testModeEnabled: testMode.enabled,
        trackingData,
      });

      return new Response(JSON.stringify({
        success: true,
        lead: updatedLead,
        lead_quality: null,
        distribution: null,
        message: testMode.enabled
          ? "Lead bijgewerkt in testmodus; kwaliteitscontrole draait op de achtergrond en er wordt niets doorgestuurd."
          : "Lead bijgewerkt; kwaliteitscontrole, distributie en eventuele forwarding draaien op de achtergrond.",
        processing_queued: true,
        test_mode: testMode.enabled,
        updated_existing: true,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: lead, error } = await supabase.from("leads").insert(withAppNamespace({
      ...leadBase,
      status: "new",
    })).select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, housing_data, tracking_data, source_payload, status, created_at, lead_source_id, external_lead_id").single();

    if (error) {
      console.error("Insert error:", error);
      await reportAppError(supabase, {
        context: { lead_source_id: source?.id ?? null, product: resolvedProduct },
        error,
        functionName: "receive-lead",
        request: req,
        severity: "error",
        source: "edge-function",
        title: "Nieuwe lead kon niet opgeslagen worden",
      });
      return new Response(JSON.stringify({ error: "Failed to create lead" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    queueLeadPostProcessing({
      forwardEvent: "lead.received",
      forwardPayload: sourcePayload,
      lead: lead as StoredLeadRow,
      mode: "create",
      product: resolvedProduct,
      req,
      shouldDistribute: hasUsablePostcode(resolvedPostcode),
      source,
      supabase,
      testModeEnabled: testMode.enabled,
      trackingData,
    });

    return new Response(JSON.stringify({
      success: true,
      lead,
      lead_quality: null,
      distribution: null,
      message: testMode.enabled
        ? "Lead opgeslagen in testmodus; kwaliteitscontrole draait op de achtergrond en er wordt niets doorgestuurd."
        : "Lead opgeslagen; kwaliteitscontrole, distributie en eventuele forwarding draaien op de achtergrond.",
      processing_queued: true,
      test_mode: testMode.enabled,
    }), {
      status: 201,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("receive-lead error:", error);
    await reportAppError(supabase, {
      error,
      functionName: "receive-lead",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "receive-lead crashte onverwacht",
    });
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
