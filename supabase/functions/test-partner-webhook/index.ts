import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportAppError } from "../_shared/error-monitoring.ts";
import {
  buildDeliveryLeadPayload,
  buildExampleDeliveryLeadPayload,
  getProductDisplayName,
} from "../_shared/delivery-payload.ts";
import { filterWebhookLeadPayload } from "../../../src/lib/webhook-config.ts";
import { APP_RECORD_NAMESPACE } from "../../../src/lib/supabase-namespace.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type JsonRecord = Record<string, unknown>;

type LeadPreviewCarrier = {
  tested_at?: unknown;
  normalized_lead?: unknown;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function extractAuthorizationToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [scheme, token] = auth.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token.trim() : null;
}

async function requireActor(
  supabase: ReturnType<typeof createClient>,
  req: Request,
  partnerUserId: string | null,
) {
  const accessToken = extractAuthorizationToken(req);
  if (!accessToken) return null;

  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) return null;

  const userId = authData.user.id;
  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin", { _user_id: userId });
  if (adminError) throw adminError;

  if (isAdmin || partnerUserId === userId) {
    return userId;
  }

  return null;
}

function parsePreviewLead(extraConfig: unknown) {
  if (!isRecord(extraConfig)) return null;
  const preview = extraConfig.webhook_preview_sample;
  if (!isRecord(preview)) return null;
  return preview as LeadPreviewCarrier;
}

function getPreviewTimestamp(preview: LeadPreviewCarrier | null) {
  const testedAt = getString(preview?.tested_at);
  if (!testedAt) return 0;
  const timestamp = new Date(testedAt).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function buildRecognizableTestLead(baseLead: Record<string, unknown>, product: string) {
  const productName = getProductDisplayName(product);
  const slug = product.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  const payload = buildDeliveryLeadPayload(baseLead);

  return {
    ...payload,
    id: `webhook-test-${crypto.randomUUID()}`,
    name: `Webhook Test ${productName}`,
    first_name: "Webhook",
    last_name: `Test ${productName}`,
    email: `webhook-test+${slug}@greenflow.local`,
    phone: payload.phone ?? "0470123456",
    campaign_source: `Webhook test ${productName}`,
    external_lead_id: `webhook_test_${slug}_${Date.now()}`,
    product,
  };
}

async function resolveSampleLead(
  supabase: ReturnType<typeof createClient>,
  product: string,
) {
  const { data: recentLead, error: recentLeadError } = await supabase
    .from("leads")
    .select("id, name, first_name, last_name, email, phone, postcode, product, housing_data, campaign_source, external_lead_id, source_payload, tracking_data, lead_source_id")
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .eq("product", product)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recentLeadError) throw recentLeadError;

  if (recentLead) {
    return {
      lead: buildRecognizableTestLead(recentLead as Record<string, unknown>, product),
      sample_lead_id: recentLead.id,
      sample_mode: "recent_lead",
      sample_source_name: null,
    };
  }

  const { data: leadSources, error: leadSourcesError } = await supabase
    .from("lead_sources")
    .select("id, name, extra_config")
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .eq("default_product", product);

  if (leadSourcesError) throw leadSourcesError;

  const latestPreview = (leadSources ?? [])
    .map((source) => ({
      name: source.name,
      preview: parsePreviewLead(source.extra_config),
    }))
    .filter((entry) => entry.preview && isRecord(entry.preview.normalized_lead))
    .sort((a, b) => getPreviewTimestamp(b.preview) - getPreviewTimestamp(a.preview))[0];

  if (latestPreview?.preview && isRecord(latestPreview.preview.normalized_lead)) {
    return {
      lead: buildRecognizableTestLead(latestPreview.preview.normalized_lead, product),
      sample_lead_id: null,
      sample_mode: "lead_source_preview",
      sample_source_name: latestPreview.name,
    };
  }

  return {
    lead: buildExampleDeliveryLeadPayload(product),
    sample_lead_id: null,
    sample_mode: "product_example",
    sample_source_name: null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));
    const partnerProductId = getString(isRecord(body) ? body.partner_product_id : null);

    if (!partnerProductId) {
      return new Response(JSON.stringify({ error: "partner_product_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: partnerProduct, error: partnerProductError } = await supabase
      .from("partner_products")
      .select("id, partner_id, product, webhook_url, webhook_config, partners:partner_id(id, name, user_id, app_namespace)")
      .eq("id", partnerProductId)
      .eq("partners.app_namespace", APP_RECORD_NAMESPACE)
      .maybeSingle();

    if (partnerProductError) throw partnerProductError;
    if (!partnerProduct) {
      return new Response(JSON.stringify({ error: "Partnerproduct niet gevonden" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const actorUserId = await requireActor(
      supabase,
      req,
      getString(isRecord(partnerProduct.partners) ? partnerProduct.partners.user_id : null),
    );

    if (!actorUserId) {
      return new Response(JSON.stringify({ error: "Niet gemachtigd om deze webhook te testen" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!partnerProduct.webhook_url) {
      return new Response(JSON.stringify({ error: "Voor deze sector is geen webhook URL ingesteld" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const sample = await resolveSampleLead(supabase, partnerProduct.product);
    const requestBody = {
      lead: filterWebhookLeadPayload(sample.lead, partnerProduct.webhook_config),
    };

    try {
      const response = await fetch(partnerProduct.webhook_url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Greenflow-Test": "true",
          "X-Greenflow-Test-Product": partnerProduct.product,
        },
        body: JSON.stringify(requestBody),
      });
      const responseText = await response.text().catch(() => "");

      return new Response(JSON.stringify({
        partner_name: isRecord(partnerProduct.partners) ? partnerProduct.partners.name ?? null : null,
        partner_product_id: partnerProduct.id,
        product: partnerProduct.product,
        product_label: getProductDisplayName(partnerProduct.product),
        receiver_response_preview: responseText.slice(0, 4000) || null,
        sample_lead_id: sample.sample_lead_id,
        sample_mode: sample.sample_mode,
        sample_source_name: sample.sample_source_name,
        sent_payload: requestBody,
        status_code: response.status,
        success: response.ok,
        target_url: partnerProduct.webhook_url,
        tested_at: new Date().toISOString(),
        tested_by: actorUserId,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (error) {
      await reportAppError(supabase, {
        context: {
          actor_user_id: actorUserId,
          partner_id: partnerProduct.partner_id,
          partner_product_id: partnerProduct.id,
          product: partnerProduct.product,
          target_url: partnerProduct.webhook_url,
        },
        error,
        functionName: "test-partner-webhook",
        request: req,
        severity: "error",
        source: "delivery",
        tags: { channel: "webhook", mode: "test" },
        title: "Partner webhook test crashte",
      });

      return new Response(JSON.stringify({
        error: error instanceof Error ? error.message : "Webhook test mislukt",
        partner_product_id: partnerProduct.id,
        product: partnerProduct.product,
        product_label: getProductDisplayName(partnerProduct.product),
        sample_lead_id: sample.sample_lead_id,
        sample_mode: sample.sample_mode,
        sample_source_name: sample.sample_source_name,
        sent_payload: requestBody,
        success: false,
        target_url: partnerProduct.webhook_url,
        tested_at: new Date().toISOString(),
        tested_by: actorUserId,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    await reportAppError(supabase, {
      error,
      functionName: "test-partner-webhook",
      request: req,
      severity: "error",
      source: "delivery",
      tags: { channel: "webhook", mode: "test" },
      title: "test-partner-webhook crashte onverwacht",
    });

    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : "Onbekende fout",
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
