import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildTeamleaderAuthorizeUrl,
  exchangeTeamleaderCode,
  fetchTeamleaderMetadata,
  mergeTeamleaderTokenData,
  parseTeamleaderConfig,
  refreshTeamleaderToken,
  serializeTeamleaderConfig,
} from "../_shared/teamleader.ts";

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
    .select("id, partner_id, product, teamleader_config")
    .eq("id", partnerProductId)
    .single();

  if (error || !data) {
    throw new Error("Partnerproduct niet gevonden of geen toegang");
  }

  return data;
}

async function refreshIfNeeded(serviceClient: ReturnType<typeof createServiceClient>, product: { id: string; teamleader_config: unknown }) {
  let config = parseTeamleaderConfig(product.teamleader_config);

  const expiresAt = config.token_expires_at ? new Date(config.token_expires_at).getTime() : 0;
  const needsRefresh = Boolean(config.refresh_token) && (!config.access_token || !expiresAt || expiresAt <= Date.now() + 60_000);

  if (needsRefresh) {
    const refreshed = await refreshTeamleaderToken(config);
    config = {
      ...mergeTeamleaderTokenData(config, refreshed),
      connected_at: config.connected_at ?? new Date().toISOString(),
    };

    const { error } = await serviceClient
      .from("partner_products")
      .update({ teamleader_config: serializeTeamleaderConfig(config) })
      .eq("id", product.id);

    if (error) throw error;
  }

  if (!config.access_token) {
    throw new Error("Teamleader is nog niet verbonden");
  }

  return config;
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
        return htmlResponse(`
          <script>
            if (window.opener) {
              window.opener.postMessage({ source: "teamleader-oauth", status: "error", message: ${JSON.stringify(authError)} }, "*");
            }
            window.close();
          </script>
          <p>Teamleader autorisatie mislukt: ${authError}</p>
        `, 400);
      }

      if (!code || !state) {
        return htmlResponse("<p>Ongeldige Teamleader callback.</p>", 400);
      }

      const { data: product, error } = await serviceClient
        .from("partner_products")
        .select("id, teamleader_config")
        .filter("teamleader_config->>oauth_state", "eq", state)
        .single();

      if (error || !product) {
        return htmlResponse("<p>Onbekende OAuth state.</p>", 400);
      }

      let config = parseTeamleaderConfig(product.teamleader_config);
      const tokenData = await exchangeTeamleaderCode(config, code);
      config = {
        ...mergeTeamleaderTokenData(config, tokenData),
        connected_at: new Date().toISOString(),
        oauth_state: null,
        oauth_state_created_at: null,
      };

      const metadata = await fetchTeamleaderMetadata(config.access_token!);
      config.account_email = metadata.account.email;
      config.account_name = metadata.account.name;

      const { error: updateError } = await serviceClient
        .from("partner_products")
        .update({ teamleader_config: serializeTeamleaderConfig(config) })
        .eq("id", product.id);

      if (updateError) throw updateError;

      return htmlResponse(`
        <script>
          if (window.opener) {
            window.opener.postMessage({ source: "teamleader-oauth", status: "success" }, "*");
          }
          window.close();
        </script>
        <p>Teamleader is verbonden. Dit venster mag gesloten worden.</p>
      `);
    }

    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const body = await req.json().catch(() => ({}));
    const requestedAction = typeof body?.action === "string" ? body.action : null;
    const partnerProductId = typeof body?.partnerProductId === "string" ? body.partnerProductId : null;

    if (!requestedAction || !partnerProductId) {
      return jsonResponse({ error: "action en partnerProductId zijn verplicht" }, 400);
    }

    const product = await getAuthorizedProduct(req, partnerProductId);
    const config = parseTeamleaderConfig(product.teamleader_config);

    if (requestedAction === "start") {
      if (!config.client_id || !config.client_secret) {
        return jsonResponse({ error: "Vul eerst Teamleader client ID en secret in" }, 400);
      }

      const state = randomState();
      const nextConfig = {
        ...config,
        oauth_state: state,
        oauth_state_created_at: new Date().toISOString(),
      };

      const { error } = await serviceClient
        .from("partner_products")
        .update({ teamleader_config: serializeTeamleaderConfig(nextConfig) })
        .eq("id", product.id);

      if (error) throw error;

      return jsonResponse({
        authorize_url: buildTeamleaderAuthorizeUrl(nextConfig, state),
      });
    }

    if (requestedAction === "metadata") {
      const validConfig = await refreshIfNeeded(serviceClient, product);
      const metadata = await fetchTeamleaderMetadata(validConfig.access_token!);

      const nextConfig = {
        ...validConfig,
        account_email: metadata.account.email,
        account_name: metadata.account.name,
      };

      await serviceClient
        .from("partner_products")
        .update({ teamleader_config: serializeTeamleaderConfig(nextConfig) })
        .eq("id", product.id);

      return jsonResponse(metadata);
    }

    if (requestedAction === "disconnect") {
      const nextConfig = {
        ...config,
        access_token: null,
        account_email: null,
        account_name: null,
        connected_at: null,
        oauth_state: null,
        oauth_state_created_at: null,
        refresh_token: null,
        token_expires_at: null,
      };

      const { error } = await serviceClient
        .from("partner_products")
        .update({ teamleader_config: serializeTeamleaderConfig(nextConfig) })
        .eq("id", product.id);

      if (error) throw error;

      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: "Onbekende actie" }, 400);
  } catch (error) {
    console.error("Teamleader OAuth error:", error);
    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
