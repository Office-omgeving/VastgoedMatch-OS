import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportAppError } from "../_shared/error-monitoring.ts";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "../../../src/lib/supabase-namespace.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type MetaIntegration = {
  access_token: string;
  ad_account_id: string;
  id: string;
  is_active: boolean;
};

type MetaSourceMapping = {
  campaignId: string;
  leadSourceId: string;
  product: string;
  sourceName: string;
};

type MetaInsightRow = {
  account_currency?: string;
  campaign_id?: string;
  campaign_name?: string;
  date_start?: string;
  date_stop?: string;
  spend?: string;
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function createServiceClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

function getBearerToken(req: Request) {
  const authHeader = req.headers.get("authorization") ?? req.headers.get("Authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return null;
  }

  return authHeader.slice(7).trim() || null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getMetaCampaignId(extraConfig: unknown) {
  if (!isRecord(extraConfig)) return null;
  const value = extraConfig.meta_campaign_id;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function normalizeAdAccountId(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("act_") ? trimmed : `act_${trimmed.replace(/^act_/i, "")}`;
}

async function ensureAuthorizedUser(serviceClient: ReturnType<typeof createServiceClient>, req: Request) {
  const accessToken = getBearerToken(req);
  if (!accessToken) {
    throw new Error("Unauthorized");
  }

  const { data: authData, error: authError } = await serviceClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    throw new Error("Unauthorized");
  }

  const { data: roles, error: rolesError } = await serviceClient
    .from("user_roles")
    .select("role")
    .eq("user_id", authData.user.id);

  if (rolesError) throw rolesError;

  const allowedRoles = new Set(["super_admin", "account_manager", "finance"]);
  const isAllowed = (roles ?? []).some((row) => allowedRoles.has(row.role));
  if (!isAllowed) {
    throw new Error("Forbidden");
  }

  return authData.user;
}

async function getPrimaryIntegration(serviceClient: ReturnType<typeof createServiceClient>) {
  const { data, error } = await serviceClient
    .from("meta_ad_integrations")
    .select("id, ad_account_id, access_token, is_active")
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as MetaIntegration | null;
}

async function getMappedSources(serviceClient: ReturnType<typeof createServiceClient>) {
  const { data, error } = await serviceClient
    .from("lead_sources")
    .select("id, name, default_product, extra_config")
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .not("default_product", "is", null)
    .order("created_at", { ascending: true });

  if (error) throw error;

  const mappedSources: MetaSourceMapping[] = [];
  const unmappedSources: string[] = [];

  for (const source of data ?? []) {
    const campaignId = getMetaCampaignId(source.extra_config);
    if (!campaignId) {
      unmappedSources.push(source.name);
      continue;
    }

    mappedSources.push({
      campaignId,
      leadSourceId: source.id,
      product: source.default_product!,
      sourceName: source.name,
    });
  }

  return { mappedSources, unmappedSources };
}

async function fetchMetaJson(url: URL, accessToken: string) {
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url);
  const payload = await response.json().catch(() => null);

  if (!response.ok || (payload && typeof payload.error?.message === "string")) {
    const message = typeof payload?.error?.message === "string"
      ? payload.error.message
      : `Meta request mislukt (${response.status})`;
    throw new Error(message);
  }

  return payload;
}

async function validateMetaConnection(integration: MetaIntegration) {
  const url = new URL(`https://graph.facebook.com/v23.0/${normalizeAdAccountId(integration.ad_account_id)}`);
  url.searchParams.set("fields", "id,name,account_status,currency");
  return fetchMetaJson(url, integration.access_token);
}

async function fetchInsightsForCampaigns(
  integration: MetaIntegration,
  campaignIds: string[],
  startDate: string,
  endDate: string,
) {
  const insights: MetaInsightRow[] = [];
  let nextUrl: string | null = `https://graph.facebook.com/v23.0/${normalizeAdAccountId(integration.ad_account_id)}/insights`;

  while (nextUrl) {
    const url = new URL(nextUrl);
    if (!url.searchParams.has("fields")) {
      url.searchParams.set("fields", "campaign_id,campaign_name,spend,account_currency,date_start,date_stop");
      url.searchParams.set("level", "campaign");
      url.searchParams.set("time_increment", "1");
      url.searchParams.set("time_range", JSON.stringify({ since: startDate, until: endDate }));
      url.searchParams.set(
        "filtering",
        JSON.stringify([
          {
            field: "campaign.id",
            operator: "IN",
            value: campaignIds,
          },
        ]),
      );
      url.searchParams.set("limit", "200");
    }

    const payload = await fetchMetaJson(url, integration.access_token);
    if (Array.isArray(payload?.data)) {
      insights.push(...payload.data);
    }

    nextUrl = typeof payload?.paging?.next === "string" ? payload.paging.next : null;
  }

  return insights;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const serviceClient = createServiceClient();

  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    await ensureAuthorizedUser(serviceClient, req);

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "sync";
    const adAccountOverride = typeof body?.ad_account_id === "string" ? body.ad_account_id.trim() : null;
    const accessTokenOverride = typeof body?.access_token === "string" ? body.access_token.trim() : null;

    const integration = await getPrimaryIntegration(serviceClient);
    const resolvedIntegration = action === "test_connection" && adAccountOverride && accessTokenOverride
      ? {
        id: integration?.id ?? crypto.randomUUID(),
        ad_account_id: adAccountOverride,
        access_token: accessTokenOverride,
        is_active: true,
      }
      : integration;

    if (!resolvedIntegration || !resolvedIntegration.access_token || !resolvedIntegration.ad_account_id) {
      return jsonResponse({ error: "Meta Ads is nog niet gekoppeld" }, 400);
    }

    if (!resolvedIntegration.is_active) {
      return jsonResponse({ error: "Meta Ads koppeling staat momenteel uit" }, 400);
    }

    if (action === "test_connection") {
      const account = await validateMetaConnection(resolvedIntegration);
      return jsonResponse({
        success: true,
        account,
      });
    }

    const startDate = typeof body?.start_date === "string" ? body.start_date : null;
    const endDate = typeof body?.end_date === "string" ? body.end_date : null;

    if (!startDate || !endDate) {
      return jsonResponse({ error: "start_date en end_date zijn verplicht" }, 400);
    }

    const { mappedSources, unmappedSources } = await getMappedSources(serviceClient);
    if (!mappedSources.length) {
      return jsonResponse({ error: "Er zijn nog geen leadbronnen gekoppeld aan een Meta campaign ID" }, 400);
    }

    const uniqueCampaignIds = Array.from(new Set(mappedSources.map((source) => source.campaignId)));
    const sourceByCampaignId = new Map(mappedSources.map((source) => [source.campaignId, source]));
    const insights = await fetchInsightsForCampaigns(resolvedIntegration, uniqueCampaignIds, startDate, endDate);

    const rows = insights
      .map((row) => {
        const campaignId = typeof row.campaign_id === "string" ? row.campaign_id : null;
        const spendDate = typeof row.date_start === "string" ? row.date_start : null;
        const spend = Number(row.spend ?? "0");
        const mapping = campaignId ? sourceByCampaignId.get(campaignId) : null;

        if (!campaignId || !spendDate || !mapping || !Number.isFinite(spend)) {
          return null;
        }

        return withAppNamespace({
          meta_integration_id: resolvedIntegration.id,
          lead_source_id: mapping.leadSourceId,
          campaign_id: campaignId,
          campaign_name: typeof row.campaign_name === "string" ? row.campaign_name : mapping.sourceName,
          product: mapping.product,
          spend_date: spendDate,
          spend_cents: Math.round(spend * 100),
          currency: typeof row.account_currency === "string" ? row.account_currency : null,
          synced_at: new Date().toISOString(),
        });
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    const leadSourceIds = Array.from(new Set(mappedSources.map((source) => source.leadSourceId)));

    const deleteQuery = serviceClient
      .from("meta_campaign_spend")
      .delete()
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .eq("meta_integration_id", resolvedIntegration.id)
      .gte("spend_date", startDate)
      .lte("spend_date", endDate);

    const { error: deleteError } = leadSourceIds.length > 0
      ? await deleteQuery.in("lead_source_id", leadSourceIds)
      : await deleteQuery;

    if (deleteError) throw deleteError;

    if (rows.length > 0) {
      const { error: insertError } = await serviceClient
        .from("meta_campaign_spend")
        .upsert(rows, {
          onConflict: "meta_integration_id,lead_source_id,campaign_id,spend_date",
        });

      if (insertError) throw insertError;
    }

    const totalsByProduct = rows.reduce<Record<string, number>>((accumulator, row) => {
      accumulator[row.product] = (accumulator[row.product] ?? 0) + row.spend_cents;
      return accumulator;
    }, {});

    await serviceClient
      .from("meta_ad_integrations")
      .update({
        last_sync_at: new Date().toISOString(),
        last_sync_status: "success",
        last_sync_error: null,
      })
      .eq("id", resolvedIntegration.id)
      .eq("app_namespace", APP_RECORD_NAMESPACE);

    return jsonResponse({
      success: true,
      imported_rows: rows.length,
      mapped_sources: mappedSources.length,
      unmapped_sources: unmappedSources,
      totals_by_product: totalsByProduct,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;

    const integration = await getPrimaryIntegration(serviceClient).catch(() => null);
    if (integration?.id) {
      await serviceClient
        .from("meta_ad_integrations")
        .update({
          last_sync_status: "failed",
          last_sync_error: message,
        })
        .eq("id", integration.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);
    }

    console.error("sync-meta-ad-spend error:", error);
    await reportAppError(serviceClient, {
      error,
      functionName: "sync-meta-ad-spend",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "sync-meta-ad-spend crashte onverwacht",
    });

    return jsonResponse({ error: message }, status);
  }
});
