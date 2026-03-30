import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildTeamleaderTestConfig,
  buildTeamleaderTestLead,
  buildTeamleaderAuthorizeUrl,
  deliverLeadToTeamleader,
  extractTeamleaderConnectionConfig,
  getTeamleaderAccountConflictPublicMessage,
  getTeamleaderRedirectUri,
  markTeamleaderConnectionHealthy,
  markTeamleaderConnectionIssue,
  mergeTeamleaderConfigs,
  mergeTeamleaderTokenData,
  parseTeamleaderConfig,
  refreshTeamleaderToken,
  resolveTeamleaderConnectionConfig,
  serializeTeamleaderConfig,
} from "../_shared/teamleader.ts";
import { reportAppError } from "../_shared/error-monitoring.ts";
import { APP_RECORD_NAMESPACE } from "../../../src/lib/supabase-namespace.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function randomState() {
  return crypto.randomUUID().replace(/-/g, "");
}

function normalizeScopes(scopes: string[]) {
  const normalized = scopes.map((scope) => scope.trim().toLowerCase()).filter(Boolean);
  if (normalized.includes("deals") && !normalized.includes("contacts")) {
    normalized.unshift("contacts");
  }
  if (!normalized.length) {
    return ["contacts", "deals"];
  }
  return Array.from(new Set(normalized));
}

async function updatePartnerConnectionConfig(
  supabase: ReturnType<typeof createClient>,
  partnerId: string,
  config: ReturnType<typeof parseTeamleaderConfig>,
) {
  const { error } = await supabase
    .from("partners")
    .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(config)) })
    .eq("id", partnerId)
    .eq("app_namespace", APP_RECORD_NAMESPACE);

  if (error) throw error;
}

async function refreshIfNeeded(
  supabase: ReturnType<typeof createClient>,
  partnerId: string,
  partnerConnectionConfig: unknown,
  legacyProductConfig?: unknown,
) {
  let config = resolveTeamleaderConnectionConfig(partnerConnectionConfig, legacyProductConfig);
  if (config.health_status === "account_conflict") {
    throw new Error(getTeamleaderAccountConflictPublicMessage());
  }

  const checkedAt = new Date().toISOString();
  const expiresAt = config.token_expires_at ? new Date(config.token_expires_at).getTime() : 0;
  const needsRefresh = Boolean(config.refresh_token) && (!config.access_token || !expiresAt || expiresAt <= Date.now() + 60_000);

  if (needsRefresh) {
    try {
      const refreshedAt = new Date().toISOString();
      const refreshed = await refreshTeamleaderToken(config);
      config = markTeamleaderConnectionHealthy(
        {
          ...mergeTeamleaderTokenData(config, refreshed),
          connected_at: config.connected_at ?? refreshedAt,
        },
        { checkedAt, refreshedAt },
      );
      await updatePartnerConnectionConfig(supabase, partnerId, config);
    } catch (error) {
      const nextConfig = markTeamleaderConnectionIssue(config, error, checkedAt);
      await updatePartnerConnectionConfig(supabase, partnerId, nextConfig);
      throw error;
    }
  }

  if (!config.access_token) {
    throw new Error("Teamleader is nog niet verbonden voor deze partner.");
  }

  const healthyConfig = markTeamleaderConnectionHealthy(config, { checkedAt });
  if (
    healthyConfig.health_status !== config.health_status ||
    healthyConfig.last_token_check_at !== config.last_token_check_at ||
    healthyConfig.last_token_error !== config.last_token_error ||
    healthyConfig.last_token_error_at !== config.last_token_error_at ||
    healthyConfig.last_token_refresh_at !== config.last_token_refresh_at ||
    healthyConfig.reauth_required_at !== config.reauth_required_at
  ) {
    await updatePartnerConnectionConfig(supabase, partnerId, healthyConfig);
  }

  return healthyConfig;
}

async function getActiveOnboardingLink(
  supabase: ReturnType<typeof createClient>,
  token: string,
) {
  const { data, error } = await supabase
    .from("partner_onboarding_links")
    .select("id, partner_id, expires_at, revoked_at, partners(id, name, app_namespace, teamleader_connection_config)")
    .eq("token", token)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new Error("Onboardinglink niet gevonden");
  }
  if (data.revoked_at) {
    throw new Error("Deze onboardinglink is niet meer geldig");
  }
  if ((data.partners as { app_namespace?: string } | null)?.app_namespace !== APP_RECORD_NAMESPACE) {
    throw new Error("Deze onboardinglink hoort niet bij VastgoedMatch OS");
  }

  return data;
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
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "";
    const token = typeof body?.token === "string" ? body.token.trim() : "";

    if (!action || !token) {
      return jsonResponse({ error: "action en token zijn verplicht" }, 400);
    }

    const onboarding = await getActiveOnboardingLink(supabase, token);
    const partner = onboarding.partners as { id: string; name: string; teamleader_connection_config: unknown } | null;
    const { data: products, error: productsError } = await supabase
      .from("partner_products")
      .select("id, product, teamleader_config")
      .eq("partner_id", onboarding.partner_id)
      .order("product");

    if (productsError) throw productsError;

    if (!partner) {
      return jsonResponse({ error: "Partner niet gevonden" }, 404);
    }

    const partnerProducts = products ?? [];

    if (action === "details") {
      const sharedConfig = resolveTeamleaderConnectionConfig(
        partner.teamleader_connection_config,
        partnerProducts[0]?.teamleader_config,
      );
      const recommendedScopes = normalizeScopes(
        partnerProducts.flatMap((product) => parseTeamleaderConfig(product.teamleader_config).scopes ?? [])
      );

      return jsonResponse({
        partner: {
          id: partner.id,
          name: partner.name,
        },
        products: partnerProducts.map((product) => {
          const deliveryConfig = parseTeamleaderConfig(product.teamleader_config);
          return {
            id: product.id,
            product: product.product,
            enabled: deliveryConfig.enabled === true,
          };
        }),
        teamleader: {
          account_email: sharedConfig.account_email ?? null,
          account_name: sharedConfig.account_name ?? null,
          client_id: sharedConfig.client_id ?? null,
          connected_at: sharedConfig.connected_at ?? null,
          health_status: sharedConfig.health_status ?? null,
          has_credentials: Boolean(sharedConfig.client_id && sharedConfig.client_secret),
          has_client_secret: Boolean(sharedConfig.client_secret),
          has_token: Boolean(sharedConfig.access_token),
          public_status_message: sharedConfig.health_status === "account_conflict"
            ? getTeamleaderAccountConflictPublicMessage()
            : null,
        },
        teamleader_setup: {
          developer_portal_url: "https://developer.focus.teamleader.eu/integrations",
          marketplace_url: "https://marketplace.focus.teamleader.eu/be/nl/ontwikkel/integraties",
          redirect_uri: getTeamleaderRedirectUri(),
          recommended_scopes: recommendedScopes,
        },
      });
    }

    if (action === "save_teamleader_credentials") {
      const clientId = typeof body?.client_id === "string" ? body.client_id.trim() : "";
      const clientSecret = typeof body?.client_secret === "string" ? body.client_secret.trim() : "";

      const sharedConfig = resolveTeamleaderConnectionConfig(
        partner.teamleader_connection_config,
        partnerProducts[0]?.teamleader_config,
      );
      const nextClientSecret = clientSecret || sharedConfig.client_secret || "";

      if (!clientId || !nextClientSecret) {
        return jsonResponse({ error: "Client ID en Client Secret zijn verplicht." }, 400);
      }

      const nextConfig = {
        ...sharedConfig,
        client_id: clientId,
        client_secret: nextClientSecret,
      };

      const { error } = await supabase
        .from("partners")
        .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(nextConfig)) })
        .eq("id", partner.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (error) throw error;

      return jsonResponse({ success: true });
    }

    if (action === "start_teamleader") {
      if (!partnerProducts.length) {
        return jsonResponse({ error: "Er zijn nog geen sectoren gekoppeld aan deze partner." }, 400);
      }

      const sharedConfig = resolveTeamleaderConnectionConfig(
        partner.teamleader_connection_config,
        partnerProducts[0]?.teamleader_config,
      );
      const scopeUnion = normalizeScopes(
        partnerProducts.flatMap((product) => parseTeamleaderConfig(product.teamleader_config).scopes ?? [])
      );
      const config = mergeTeamleaderConfigs(sharedConfig, { scopes: scopeUnion });

      if (!config.client_id || !config.client_secret) {
        return jsonResponse({ error: "Teamleader client ID en secret ontbreken nog voor deze partner." }, 400);
      }

      const state = randomState();
      const nextConfig = {
        ...sharedConfig,
        oauth_state: state,
        oauth_state_created_at: new Date().toISOString(),
        scopes: scopeUnion,
      };

      const { error } = await supabase
        .from("partners")
        .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(nextConfig)) })
        .eq("id", partner.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (error) throw error;

      return jsonResponse({
        authorize_url: buildTeamleaderAuthorizeUrl({ ...config, scopes: scopeUnion }, state),
      });
    }

    if (action === "test_teamleader_delivery") {
      const requestedProductId = typeof body?.partner_product_id === "string" ? body.partner_product_id : "";
      const enabledProducts = partnerProducts.filter((product) => parseTeamleaderConfig(product.teamleader_config).enabled === true);

      if (!enabledProducts.length) {
        return jsonResponse({ error: "Er is nog geen actieve Teamleader-sector om te testen." }, 400);
      }

      const targetProduct = requestedProductId
        ? enabledProducts.find((product) => product.id === requestedProductId)
        : enabledProducts[0];

      if (!targetProduct) {
        return jsonResponse({ error: "Gekozen Teamleader-sector niet gevonden of niet actief." }, 400);
      }

      const deliveryConfig = parseTeamleaderConfig(targetProduct.teamleader_config);
      const connectionConfig = await refreshIfNeeded(
        supabase,
        partner.id,
        partner.teamleader_connection_config,
        targetProduct.teamleader_config,
      );

      const lead = buildTeamleaderTestLead(targetProduct.product);
      const delivery = await deliverLeadToTeamleader({
        accessToken: connectionConfig.access_token!,
        config: buildTeamleaderTestConfig(mergeTeamleaderConfigs(connectionConfig, deliveryConfig)),
        lead,
        partnerName: partner.name,
      });

      return jsonResponse({
        contact_id: delivery.contact_id,
        created_scopes: delivery.created_scopes,
        deal_id: delivery.deal_id,
        product: targetProduct.product,
        success: true,
        test_lead: {
          email: lead.email ?? null,
          name: lead.name,
          phone: lead.phone ?? null,
          postcode: lead.postcode,
        },
      });
    }

    return jsonResponse({ error: "Onbekende actie" }, 400);
  } catch (error) {
    await reportAppError(supabase, {
      error,
      functionName: "partner-onboarding",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "partner-onboarding crashte onverwacht",
    });

    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
