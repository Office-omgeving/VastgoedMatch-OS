import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

type JsonRecord = Record<string, unknown>;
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

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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

function extractHousingData(body: JsonRecord): JsonRecord | null {
  const base = isRecord(body.housing_data)
    ? { ...body.housing_data }
    : isRecord(body.form_data)
      ? { ...body.form_data }
      : {};

  for (const [key, value] of Object.entries(body)) {
    if (RESERVED_HOUSING_KEYS.has(key)) continue;
    if (value === undefined || value === null || value === "") continue;
    base[key] = value;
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
  if (!postcode || postcode.trim() === "") return "Postcode is verplicht";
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

function extractAuthorizationToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [scheme, token] = auth.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token.trim() : null;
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

  let query = supabase.from("lead_sources").select("*").eq("is_active", true);
  if (sourceKey) {
    query = query.eq("ingest_key", sourceKey);
  } else if (sourceSlug) {
    query = query.eq("slug", sourceSlug);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;

  return { source: (data as LeadSourceConfig | null), attempted: true };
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
    const response = await fetch(source.forward_webhook_url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const responseBody = await response.text().catch(() => null);

    await supabase.from("lead_source_forward_logs").insert({
      lead_source_id: leadSourceId,
      lead_id: leadId,
      target_url: source.forward_webhook_url,
      status: response.ok ? "success" : "failed",
      status_code: response.status,
      response_body: response.ok ? responseBody : null,
      error_message: response.ok ? null : responseBody || `HTTP ${response.status}`,
    });
  } catch (error) {
    await supabase.from("lead_source_forward_logs").insert({
      lead_source_id: leadSourceId,
      lead_id: leadId,
      target_url: source.forward_webhook_url,
      status: "failed",
      error_message: String(error),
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

  try {
    const parsedBody = await req.json();
    if (!isRecord(parsedBody)) {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = isRecord(parsedBody.data)
      ? { ...parsedBody, ...parsedBody.data }
      : parsedBody;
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

    const firstName = resolveFirstName(body);
    const lastName = resolveLastName(body);
    const name = resolveName(body);
    const postcode = getString(body.postcode) || getString(body.zipcode) || getString(body.postal_code);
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

    if (!name) {
      return new Response(JSON.stringify({ error: "Field 'name' is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!product || !VALID_PRODUCTS.includes(product)) {
      return new Response(
        JSON.stringify({ error: `Field 'product' must be one of: ${VALID_PRODUCTS.join(", ")}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const validationErrors: string[] = [];
    const emailError = validateEmail(email);
    if (emailError) validationErrors.push(emailError);
    const postcodeError = validatePostcode(postcode);
    if (postcodeError) validationErrors.push(postcodeError);

    const leadBase = {
      name,
      first_name: firstName,
      last_name: lastName,
      postcode: postcode?.trim() || "0000",
      product,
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
    };

    if (validationErrors.length > 0) {
      const validationMessage = `Lead rejected due to validation errors: ${validationErrors.join("; ")}`;
      const { data: rejectedLead, error } = await supabase.from("leads").insert({
        ...leadBase,
        housing_data: {
          ...(housingData ?? {}),
          validation_errors: validationErrors,
        },
        status: "rejected",
      }).select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, housing_data, tracking_data, source_payload, status, created_at, lead_source_id, external_lead_id").single();

      if (error) {
        console.error("Insert error:", error);
        return new Response(JSON.stringify({ error: "Failed to create lead" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (source) {
        await logForwardAttempt(supabase, source.id, rejectedLead.id, compactObject({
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
        }), source);
      }

      return new Response(JSON.stringify({
        success: false,
        error: validationMessage,
        lead: rejectedLead,
        validation_errors: validationErrors,
        message: validationMessage,
      }), {
        status: 422,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const dupeWindow = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const existingLead = await findExistingLeadForSameProduct(supabase, {
      dupeWindow,
      email,
      phone,
      postcode: postcode!.trim(),
      product,
    });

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
          postcode: postcode!.trim(),
          source_payload: nextSourcePayload,
          status: nextStatus,
          tracking_data: mergedTrackingData,
        })
        .eq("id", existingLead.id)
        .select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, housing_data, tracking_data, source_payload, status, created_at, updated_at, lead_source_id, external_lead_id")
        .single();

      if (updateError || !updatedLead) {
        console.error("Update error:", updateError);
        return new Response(JSON.stringify({ error: "Failed to update existing lead" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let distribution = null;
      const { count: existingDistributionCount, error: distCountError } = await supabase
        .from("distributions")
        .select("id", { count: "exact", head: true })
        .eq("lead_id", existingLead.id);

      if (distCountError) {
        console.error("Distribution count error:", distCountError);
      }

      if (nextStatus === "new" && !distCountError && (existingDistributionCount ?? 0) === 0) {
        try {
          const distributeUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/distribute-lead`;
          const distRes = await fetch(distributeUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            },
            body: JSON.stringify({ lead_id: existingLead.id }),
          });
          distribution = await distRes.json().catch(() => null);
        } catch (distributionError) {
          console.error("Auto-distribute update failed:", distributionError);
        }
      }

      if (source) {
        await logForwardAttempt(supabase, source.id, updatedLead.id, compactObject({
          event: "lead.updated",
          source: {
            id: source.id,
            name: source.name,
            slug: source.slug,
            platform: source.platform,
          },
          lead: updatedLead,
          distribution,
          tracking_data: source.forward_include_tracking ? trackingData : undefined,
          raw_payload: source.forward_include_raw_payload ? parsedBody : undefined,
        }), source);
      }

      return new Response(JSON.stringify({
        success: true,
        lead: updatedLead,
        distribution,
        updated_existing: true,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: lead, error } = await supabase.from("leads").insert({
      ...leadBase,
      status: "new",
    }).select("id, name, first_name, last_name, email, phone, postcode, product, campaign_source, housing_data, tracking_data, source_payload, status, created_at, lead_source_id, external_lead_id").single();

    if (error) {
      console.error("Insert error:", error);
      return new Response(JSON.stringify({ error: "Failed to create lead" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let distribution = null;
    try {
      const distributeUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/distribute-lead`;
      const distRes = await fetch(distributeUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({ lead_id: lead.id }),
      });
      distribution = await distRes.json().catch(() => null);
    } catch (distributionError) {
      console.error("Auto-distribute failed:", distributionError);
    }

    if (source) {
      await logForwardAttempt(supabase, source.id, lead.id, compactObject({
        event: "lead.received",
        source: {
          id: source.id,
          name: source.name,
          slug: source.slug,
          platform: source.platform,
        },
        lead,
        distribution,
        tracking_data: source.forward_include_tracking ? trackingData : undefined,
        raw_payload: source.forward_include_raw_payload ? sourcePayload : undefined,
      }), source);
    }

    return new Response(JSON.stringify({ success: true, lead, distribution }), {
      status: 201,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Parse error:", error);
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
