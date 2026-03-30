import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildTeamleaderAccountConflictMessage,
  buildTeamleaderTestConfig,
  buildTeamleaderTestLead,
  buildTeamleaderAuthorizeUrl,
  deliverLeadToTeamleader,
  exchangeTeamleaderCode,
  extractTeamleaderConnectionConfig,
  findTeamleaderAccountConflict,
  fetchTeamleaderMetadata,
  getTeamleaderAccountConflictPublicMessage,
  listTeamleaderAccountConflictGroups,
  markTeamleaderConnectionHealthy,
  markTeamleaderConnectionConflict,
  markTeamleaderConnectionIssue,
  mergeTeamleaderConfigs,
  mergeTeamleaderTokenData,
  parseTeamleaderConfig,
  refreshTeamleaderToken,
  resolveTeamleaderConnectionConfig,
  serializeTeamleaderConfig,
  withTeamleaderTokenIdentity,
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

function htmlResponse(html: string, status = 200) {
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderCallbackPage({
  status,
  title,
  message,
  detail,
  postMessagePayload,
}: {
  status: "success" | "error";
  title: string;
  message: string;
  detail?: string;
  postMessagePayload?: Record<string, unknown>;
}) {
  const badgeLabel = status === "success" ? "Koppeling gelukt" : "Koppeling mislukt";
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeDetail = detail ? escapeHtml(detail) : "";
  const payload = JSON.stringify(postMessagePayload ?? null);
  const accentColor = status === "success" ? "#16a34a" : "#dc2626";
  const accentSoft = status === "success" ? "rgba(22, 163, 74, 0.12)" : "rgba(220, 38, 38, 0.12)";
  const accentBorder = status === "success" ? "rgba(22, 163, 74, 0.24)" : "rgba(220, 38, 38, 0.24)";

  return `<!DOCTYPE html>
<html lang="nl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <style>
      :root {
        color-scheme: light;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }

      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background:
          radial-gradient(circle at top, rgba(15, 118, 110, 0.12), transparent 34%),
          linear-gradient(180deg, #f8fafc 0%, #ecfdf5 100%);
        color: #0f172a;
      }

      main {
        width: min(100%, 560px);
        padding: 24px;
      }

      .card {
        border-radius: 20px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(255, 255, 255, 0.96);
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.12);
        overflow: hidden;
      }

      .hero {
        padding: 24px 24px 0;
      }

      .badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        border-radius: 999px;
        background: ${accentSoft};
        border: 1px solid ${accentBorder};
        color: ${accentColor};
        font-size: 13px;
        font-weight: 600;
      }

      .dot {
        width: 9px;
        height: 9px;
        border-radius: 999px;
        background: ${accentColor};
      }

      h1 {
        margin: 18px 0 0;
        font-size: clamp(28px, 5vw, 36px);
        line-height: 1.1;
      }

      p {
        margin: 14px 0 0;
        font-size: 16px;
        line-height: 1.65;
        color: #334155;
      }

      .detail {
        margin-top: 18px;
        padding: 14px 16px;
        border-radius: 14px;
        background: #f8fafc;
        border: 1px solid rgba(148, 163, 184, 0.18);
        font-size: 14px;
        color: #475569;
      }

      .footer {
        margin-top: 24px;
        padding: 20px 24px 24px;
        background: rgba(248, 250, 252, 0.85);
        border-top: 1px solid rgba(148, 163, 184, 0.16);
      }

      .button {
        appearance: none;
        border: 0;
        border-radius: 999px;
        padding: 12px 18px;
        background: #0f766e;
        color: white;
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }

      .button:hover {
        background: #0d9488;
      }

      .hint {
        margin-top: 14px;
        font-size: 14px;
        color: #64748b;
      }
    </style>
  </head>
  <body>
    <main>
      <section class="card">
        <div class="hero">
          <div class="badge"><span class="dot"></span>${badgeLabel}</div>
          <h1>${safeTitle}</h1>
          <p>${safeMessage}</p>
          ${safeDetail ? `<div class="detail">${safeDetail}</div>` : ""}
        </div>
        <div class="footer">
          <button class="button" type="button" onclick="window.close()">Sluit venster</button>
          <p class="hint">Je mag nu gewoon terug naar de onboardingpagina. Als dit venster vanuit de popup geopend werd, proberen we het ook automatisch te sluiten.</p>
        </div>
      </section>
    </main>
    <script>
      const payload = ${payload};
      if (payload && window.opener) {
        window.opener.postMessage(payload, "*");
        window.setTimeout(() => window.close(), 1200);
      }
    </script>
  </body>
</html>`;
}

function createUserClient(req: Request) {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: {
        headers: {
          Authorization: req.headers.get("Authorization") ?? "",
        },
      },
    },
  );
}

function createServiceClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

function randomState() {
  return crypto.randomUUID().replace(/-/g, "");
}

async function getAuthorizedProduct(req: Request, partnerProductId: string) {
  const userClient = createUserClient(req);
  const { data, error } = await userClient
    .from("partner_products")
    .select("id, partner_id, product, teamleader_config, partners!inner(id, name, contact_email, user_id, app_namespace, teamleader_connection_config)")
    .eq("id", partnerProductId)
    .eq("partners.app_namespace", APP_RECORD_NAMESPACE)
    .single();

  if (error || !data) {
    throw new Error("Partnerproduct niet gevonden of geen toegang");
  }

  return data;
}

function getPartnerConnectionConfig(product: Awaited<ReturnType<typeof getAuthorizedProduct>>) {
  return resolveTeamleaderConnectionConfig(
    product.partners?.teamleader_connection_config,
    product.teamleader_config,
  );
}

async function updatePartnerConnectionConfig(
  serviceClient: ReturnType<typeof createServiceClient>,
  partnerId: string,
  config: ReturnType<typeof parseTeamleaderConfig>,
) {
  const { error } = await serviceClient
    .from("partners")
    .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(config)) })
    .eq("id", partnerId)
    .eq("app_namespace", APP_RECORD_NAMESPACE);

  if (error) throw error;
}

async function isAdminRequester(
  req: Request,
  serviceClient: ReturnType<typeof createServiceClient>,
) {
  const userClient = createUserClient(req);
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) {
    return false;
  }

  const { data: isAdmin, error: adminError } = await serviceClient.rpc("is_admin", { _user_id: data.user.id });
  if (adminError) throw adminError;
  return isAdmin === true;
}

function formatAuditConflictGroups(
  groups: Awaited<ReturnType<typeof listTeamleaderAccountConflictGroups>>,
  currentPartnerId?: string,
) {
  return groups.map((group) => ({
    account_uuid: group[0].account_uuid,
    partners: group.map((entry) => ({
      connected_at: entry.config.connected_at ?? null,
      health_status: entry.config.health_status ?? null,
      is_current_partner: currentPartnerId ? entry.partner_id === currentPartnerId : false,
      partner_id: entry.partner_id,
      partner_name: entry.partner_name,
      products: entry.products,
    })),
  }));
}

async function flagDuplicateTeamleaderAccounts(serviceClient: ReturnType<typeof createServiceClient>) {
  const groups = await listTeamleaderAccountConflictGroups(serviceClient);

  for (const group of groups) {
    for (const entry of group) {
      const conflictingEntry = group.find((candidate) => candidate.partner_id !== entry.partner_id);
      if (!conflictingEntry) continue;

      const nextConfig = markTeamleaderConnectionConflict(entry.config, {
        account_uuid: entry.account_uuid,
        conflicting_partner_id: conflictingEntry.partner_id,
        conflicting_partner_name: conflictingEntry.partner_name,
        conflicting_product: conflictingEntry.products[0] ?? null,
      });

      await updatePartnerConnectionConfig(serviceClient, entry.partner_id, nextConfig);
    }
  }

  return groups;
}

async function ensureUniqueTeamleaderAccount(
  serviceClient: ReturnType<typeof createServiceClient>,
  product: Awaited<ReturnType<typeof getAuthorizedProduct>>,
  config: ReturnType<typeof parseTeamleaderConfig>,
) {
  const resolvedConfig = withTeamleaderTokenIdentity(config);
  const accountUuid = resolvedConfig.account_uuid;

  if (!accountUuid) {
    return resolvedConfig;
  }

  if (resolvedConfig.account_uuid !== config.account_uuid || resolvedConfig.user_uuid !== config.user_uuid) {
    await updatePartnerConnectionConfig(serviceClient, product.partner_id, resolvedConfig);
  }

  const conflict = await findTeamleaderAccountConflict(serviceClient, product.partner_id, accountUuid);
  if (conflict) {
    const conflictedConfig = markTeamleaderConnectionConflict(resolvedConfig, conflict);
    await updatePartnerConnectionConfig(serviceClient, product.partner_id, conflictedConfig);
    throw new Error(buildTeamleaderAccountConflictMessage(conflict));
  }

  return resolvedConfig;
}

async function refreshIfNeeded(
  serviceClient: ReturnType<typeof createServiceClient>,
  product: Awaited<ReturnType<typeof getAuthorizedProduct>>,
) {
  let config = getPartnerConnectionConfig(product);
  if (config.health_status === "account_conflict") {
    throw new Error(config.last_token_error ?? getTeamleaderAccountConflictPublicMessage());
  }
  const checkedAt = new Date().toISOString();
  let refreshedAt: string | null = null;

  const expiresAt = config.token_expires_at ? new Date(config.token_expires_at).getTime() : 0;
  const needsRefresh = Boolean(config.refresh_token) && (!config.access_token || !expiresAt || expiresAt <= Date.now() + 60_000);

  if (needsRefresh) {
    try {
      const refreshed = await refreshTeamleaderToken(config);
      refreshedAt = new Date().toISOString();
      config = markTeamleaderConnectionHealthy(
        {
          ...mergeTeamleaderTokenData(config, refreshed),
          connected_at: config.connected_at ?? refreshedAt,
        },
        { checkedAt, refreshedAt },
      );
      await updatePartnerConnectionConfig(serviceClient, product.partner_id, config);
    } catch (error) {
      await updatePartnerConnectionConfig(
        serviceClient,
        product.partner_id,
        markTeamleaderConnectionIssue(config, error, checkedAt),
      );
      throw error;
    }
  }

  if (!config.access_token) {
    throw new Error("Teamleader is nog niet verbonden");
  }

  const resolvedConfig = withTeamleaderTokenIdentity(config);

  if (resolvedConfig.account_uuid !== config.account_uuid || resolvedConfig.user_uuid !== config.user_uuid) {
    await updatePartnerConnectionConfig(serviceClient, product.partner_id, resolvedConfig);
  }

  const healthyConfig = markTeamleaderConnectionHealthy(resolvedConfig, { checkedAt, refreshedAt });
  if (
    healthyConfig.health_status !== resolvedConfig.health_status ||
    healthyConfig.last_token_check_at !== resolvedConfig.last_token_check_at ||
    healthyConfig.last_token_error !== resolvedConfig.last_token_error ||
    healthyConfig.last_token_error_at !== resolvedConfig.last_token_error_at ||
    healthyConfig.last_token_refresh_at !== resolvedConfig.last_token_refresh_at ||
    healthyConfig.reauth_required_at !== resolvedConfig.reauth_required_at
  ) {
    await updatePartnerConnectionConfig(serviceClient, product.partner_id, healthyConfig);
  }

  return healthyConfig;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const serviceClient = createServiceClient();

  try {
    if (req.method === "GET" && action === "callback") {
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const authError = url.searchParams.get("error");

      if (authError) {
        return htmlResponse(renderCallbackPage({
          status: "error",
          title: "Teamleader autorisatie mislukt",
          message: "De koppeling werd niet afgerond in Teamleader.",
          detail: authError,
          postMessagePayload: { source: "teamleader-oauth", status: "error", message: authError },
        }), 400);
      }

      if (!code || !state) {
        return htmlResponse(renderCallbackPage({
          status: "error",
          title: "Ongeldige Teamleader callback",
          message: "De bevestiging uit Teamleader is onvolledig aangekomen.",
          detail: "Open de onboarding opnieuw en probeer daarna Verbinden met Teamleader nog eens.",
        }), 400);
      }

      const { data: product, error } = await serviceClient
        .from("partners")
        .select("id, teamleader_connection_config")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .filter("teamleader_connection_config->>oauth_state", "eq", state)
        .single();

      if (error || !product) {
        return htmlResponse(renderCallbackPage({
          status: "error",
          title: "Deze Teamleader-sessie is verlopen",
          message: "We konden deze koppelpoging niet meer aan de juiste partner koppelen.",
          detail: "Ga terug naar de onboardingpagina en klik opnieuw op Verbinden met Teamleader.",
        }), 400);
      }

      const storedConfig = parseTeamleaderConfig(product.teamleader_connection_config);
      const tokenData = await exchangeTeamleaderCode(storedConfig, code);
      const connectedAt = new Date().toISOString();
      const candidateConfig = withTeamleaderTokenIdentity({
        ...mergeTeamleaderTokenData(storedConfig, tokenData),
        connected_at: connectedAt,
        oauth_state: null,
        oauth_state_created_at: null,
      });
      const conflict = candidateConfig.account_uuid
        ? await findTeamleaderAccountConflict(serviceClient, product.id, candidateConfig.account_uuid)
        : null;

      if (conflict) {
        const shouldPreserveExistingConnection = Boolean(
          storedConfig.access_token &&
            storedConfig.account_uuid &&
            storedConfig.account_uuid !== candidateConfig.account_uuid,
        );

        const nextConfig = shouldPreserveExistingConnection
          ? {
              ...storedConfig,
              oauth_state: null,
              oauth_state_created_at: null,
            }
          : markTeamleaderConnectionConflict(
              {
                ...storedConfig,
                oauth_state: null,
                oauth_state_created_at: null,
              },
              conflict,
              connectedAt,
            );

        await updatePartnerConnectionConfig(serviceClient, product.id, nextConfig);

        return htmlResponse(renderCallbackPage({
          status: "error",
          title: "Deze Teamleader-account kan hier niet gebruikt worden",
          message: getTeamleaderAccountConflictPublicMessage(),
          detail: "Gebruik de juiste Teamleader-account voor deze partner en start daarna de koppeling opnieuw.",
          postMessagePayload: {
            source: "teamleader-oauth",
            status: "error",
            code: "account_conflict",
            message: getTeamleaderAccountConflictPublicMessage(),
          },
        }), 409);
      }

      const nextConfig = markTeamleaderConnectionHealthy(candidateConfig, {
        checkedAt: connectedAt,
        refreshedAt: connectedAt,
      });

      await updatePartnerConnectionConfig(serviceClient, product.id, nextConfig);

      return htmlResponse(renderCallbackPage({
        status: "success",
        title: "Teamleader is verbonden",
        message: "De koppeling is gelukt. Je kunt nu terug naar de onboardingpagina om meteen op Test je koppeling te klikken.",
        detail: "Zie je deze pagina nog even openstaan? Dat is normaal. Dit venster sluit meestal automatisch binnen enkele seconden.",
        postMessagePayload: { source: "teamleader-oauth", status: "success" },
      }));
    }

    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const body = await req.json().catch(() => ({}));
    const requestedAction = typeof body?.action === "string" ? body.action : null;
    const partnerProductId = typeof body?.partnerProductId === "string" ? body.partnerProductId : null;

    if (!requestedAction) {
      return jsonResponse({ error: "action is verplicht" }, 400);
    }

    if (requestedAction === "audit_conflicts") {
      const isAdmin = await isAdminRequester(req, serviceClient);
      if (!isAdmin) {
        return jsonResponse({ error: "Forbidden" }, 403);
      }

      const groups = await flagDuplicateTeamleaderAccounts(serviceClient);
      return jsonResponse({
        conflicts: formatAuditConflictGroups(groups),
        success: true,
      });
    }

    if (!partnerProductId) {
      return jsonResponse({ error: "action en partnerProductId zijn verplicht" }, 400);
    }

    const product = await getAuthorizedProduct(req, partnerProductId);
    const deliveryConfig = parseTeamleaderConfig(product.teamleader_config);
    const connectionConfig = getPartnerConnectionConfig(product);
    const config = mergeTeamleaderConfigs(connectionConfig, deliveryConfig);

    if (requestedAction === "start") {
      if (!config.client_id || !config.client_secret) {
        return jsonResponse({ error: "Vul eerst Teamleader client ID en secret in" }, 400);
      }

      const state = randomState();
      const nextConfig = {
        ...connectionConfig,
        oauth_state: state,
        oauth_state_created_at: new Date().toISOString(),
      };
      await updatePartnerConnectionConfig(serviceClient, product.partner_id, nextConfig);

      return jsonResponse({
        authorize_url: buildTeamleaderAuthorizeUrl(mergeTeamleaderConfigs(nextConfig, deliveryConfig), state),
      });
    }

    if (requestedAction === "metadata") {
      const validConnection = await ensureUniqueTeamleaderAccount(serviceClient, product, await refreshIfNeeded(serviceClient, product));
      const mergedConfig = mergeTeamleaderConfigs(validConnection, deliveryConfig);
      const metadata = await fetchTeamleaderMetadata(mergedConfig.access_token!, mergedConfig.scopes);

      const nextConnectionConfig = {
        ...validConnection,
        account_email: metadata.account.email,
        account_name: metadata.account.name,
      };

      await updatePartnerConnectionConfig(serviceClient, product.partner_id, nextConnectionConfig);

      return jsonResponse(metadata);
    }

    if (requestedAction === "disconnect") {
      const nextConfig = {
        ...connectionConfig,
        access_token: null,
        account_email: null,
        account_name: null,
        account_uuid: null,
        connected_at: null,
        conflict_account_uuid: null,
        conflict_detected_at: null,
        conflict_partner_id: null,
        conflict_partner_name: null,
        conflict_partner_product: null,
        health_status: null,
        last_token_check_at: null,
        last_token_error: null,
        last_token_error_at: null,
        last_token_refresh_at: null,
        oauth_state: null,
        oauth_state_created_at: null,
        reauth_required_at: null,
        refresh_token: null,
        token_expires_at: null,
        user_uuid: null,
      };
      await updatePartnerConnectionConfig(serviceClient, product.partner_id, nextConfig);

      return jsonResponse({ success: true });
    }

    if (requestedAction === "test_delivery") {
      if (!deliveryConfig.enabled) {
        return jsonResponse({ error: "Teamleader delivery staat uit voor dit partnerproduct" }, 400);
      }

      const validConnection = await ensureUniqueTeamleaderAccount(serviceClient, product, await refreshIfNeeded(serviceClient, product));
      const { data: partner } = await serviceClient
        .from("partners")
        .select("name")
        .eq("id", product.partner_id)
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .maybeSingle();

      const lead = buildTeamleaderTestLead(product.product);
      const delivery = await deliverLeadToTeamleader({
        accessToken: validConnection.access_token!,
        config: buildTeamleaderTestConfig(mergeTeamleaderConfigs(validConnection, deliveryConfig)),
        lead,
        partnerName: partner?.name ?? product.partner_id,
      });

      return jsonResponse({
        success: true,
        created_scopes: delivery.created_scopes,
        contact_id: delivery.contact_id,
        deal_id: delivery.deal_id,
        test_lead: {
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
          address: typeof (lead.housing_data as Record<string, unknown> | null)?.adres === "string"
            ? (lead.housing_data as Record<string, unknown>).adres as string
            : null,
          postcode: lead.postcode,
          city: typeof (lead.housing_data as Record<string, unknown> | null)?.plaats === "string"
            ? (lead.housing_data as Record<string, unknown>).plaats as string
            : null,
          extra_information: typeof (lead.housing_data as Record<string, unknown> | null)?.extra_informatie === "string"
            ? (lead.housing_data as Record<string, unknown>).extra_informatie as string
            : null,
        },
      });
    }

    return jsonResponse({ error: "Onbekende actie" }, 400);
  } catch (error) {
    console.error("Teamleader OAuth error:", error);
    await reportAppError(serviceClient, {
      error,
      functionName: "teamleader-oauth",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "teamleader-oauth crashte onverwacht",
    });
    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
