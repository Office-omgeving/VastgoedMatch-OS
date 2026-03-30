import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  extractTeamleaderConnectionConfig,
  findTeamleaderAccountConflict,
  markTeamleaderConnectionHealthy,
  markTeamleaderConnectionConflict,
  markTeamleaderConnectionIssue,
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

type PartnerProductRow = {
  id: string;
  partner_id: string;
  product: string;
  teamleader_config: unknown;
  partners?: {
    id: string;
    name: string | null;
    teamleader_connection_config: unknown;
  } | null;
};

type HealResult = {
  partner_id: string;
  partner_name: string | null;
  refresh_status: "healthy" | "not_connected" | "refresh_failed" | "reauth_required" | "account_conflict";
  retried_distribution_ids: string[];
  retry_failures: Array<{ distribution_id: string; error: string }>;
};

function createServiceClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

function isAuthorized(req: Request) {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const authHeader = req.headers.get("Authorization")?.trim() ?? "";
  const apikey = req.headers.get("apikey")?.trim() ?? "";

  return authHeader === `Bearer ${serviceRoleKey}` || authHeader === serviceRoleKey || apikey === serviceRoleKey;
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

function pickEnabledProducts(rows: PartnerProductRow[]) {
  const grouped = new Map<string, PartnerProductRow[]>();

  rows
    .filter((row) => parseTeamleaderConfig(row.teamleader_config).enabled)
    .forEach((row) => {
      const current = grouped.get(row.partner_id) ?? [];
      current.push(row);
      grouped.set(row.partner_id, current);
    });

  return grouped;
}

async function refreshPartnerConnection(
  serviceClient: ReturnType<typeof createServiceClient>,
  product: PartnerProductRow,
): Promise<HealResult["refresh_status"]> {
  let config = resolveTeamleaderConnectionConfig(
    product.partners?.teamleader_connection_config,
    product.teamleader_config,
  );
  if (config.health_status === "account_conflict") {
    return "account_conflict";
  }

  config = withTeamleaderTokenIdentity(config);
  const checkedAt = new Date().toISOString();

  if (config.account_uuid) {
    const conflict = await findTeamleaderAccountConflict(serviceClient, product.partner_id, config.account_uuid);
    if (conflict) {
      const conflictConfig = markTeamleaderConnectionConflict(config, conflict, checkedAt);
      await updatePartnerConnectionConfig(serviceClient, product.partner_id, conflictConfig);
      return "account_conflict";
    }
  }

  const expiresAt = config.token_expires_at ? new Date(config.token_expires_at).getTime() : 0;
  const needsRefresh = Boolean(config.refresh_token) && (!config.access_token || !expiresAt || expiresAt <= Date.now() + 60_000);

  if (needsRefresh) {
    try {
      const refreshedAt = new Date().toISOString();
      const refreshed = await refreshTeamleaderToken(config);
      config = withTeamleaderTokenIdentity({
        ...mergeTeamleaderTokenData(config, refreshed),
        connected_at: config.connected_at ?? refreshedAt,
      });

      if (config.account_uuid) {
        const conflict = await findTeamleaderAccountConflict(serviceClient, product.partner_id, config.account_uuid);
        if (conflict) {
          const conflictConfig = markTeamleaderConnectionConflict(config, conflict, checkedAt);
          await updatePartnerConnectionConfig(serviceClient, product.partner_id, conflictConfig);
          return "account_conflict";
        }
      }

      config = markTeamleaderConnectionHealthy(config, { checkedAt, refreshedAt });
      await updatePartnerConnectionConfig(serviceClient, product.partner_id, config);
      return "healthy";
    } catch (error) {
      const failedConfig = markTeamleaderConnectionIssue(config, error, checkedAt);
      await updatePartnerConnectionConfig(serviceClient, product.partner_id, failedConfig);
      return failedConfig.health_status === "reauth_required" ? "reauth_required" : "refresh_failed";
    }
  }

  if (!config.access_token) {
    return "not_connected";
  }

  const healthyConfig = markTeamleaderConnectionHealthy(config, { checkedAt });
  if (
    healthyConfig.health_status !== config.health_status ||
    healthyConfig.last_token_check_at !== config.last_token_check_at ||
    healthyConfig.last_token_error !== config.last_token_error ||
    healthyConfig.last_token_error_at !== config.last_token_error_at ||
    healthyConfig.reauth_required_at !== config.reauth_required_at
  ) {
    await updatePartnerConnectionConfig(serviceClient, product.partner_id, healthyConfig);
  }

  return "healthy";
}

async function getRetryCandidates(
  serviceClient: ReturnType<typeof createServiceClient>,
  partnerId: string,
  limit: number,
  distributionIds?: string[],
) {
  let distributionsQuery = serviceClient
    .from("distributions")
    .select("id, created_at")
    .eq("partner_id", partnerId)
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .order("created_at", { ascending: false });

  if (distributionIds?.length) {
    distributionsQuery = distributionsQuery.in("id", distributionIds);
  } else {
    distributionsQuery = distributionsQuery.limit(Math.max(limit * 4, 20));
  }

  const { data: distributions, error: distributionsError } = await distributionsQuery;
  if (distributionsError) throw distributionsError;

  const ids = (distributions ?? []).map((entry) => entry.id);
  if (ids.length === 0) return [];

  const { data: logs, error: logsError } = await serviceClient
    .from("delivery_logs")
    .select("distribution_id, status, created_at")
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .eq("channel", "teamleader")
    .in("distribution_id", ids)
    .order("created_at", { ascending: false });

  if (logsError) throw logsError;

  const latestStatus = new Map<string, string>();
  for (const log of logs ?? []) {
    if (!latestStatus.has(log.distribution_id)) {
      latestStatus.set(log.distribution_id, log.status);
    }
  }

  return ids
    .filter((distributionId) => latestStatus.get(distributionId) === "failed")
    .slice(0, limit);
}

async function retryTeamleaderDistribution(distributionId: string) {
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/retry-delivery`;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify({
      channels: ["teamleader"],
      distribution_id: distributionId,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.error) {
    throw new Error(
      typeof payload?.error === "string"
        ? payload.error
        : `retry-delivery gaf status ${response.status}`
    );
  }

  if (payload?.success !== true) {
    throw new Error("retry-delivery kon Teamleader niet succesvol herstellen");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (!isAuthorized(req)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const serviceClient = createServiceClient();

  try {
    const body = await req.json().catch(() => ({}));
    const partnerId = typeof body?.partner_id === "string" ? body.partner_id : null;
    const distributionIds = Array.isArray(body?.distribution_ids)
      ? body.distribution_ids.filter((entry: unknown): entry is string => typeof entry === "string" && entry.length > 0)
      : undefined;
    const retryFailedDeliveries = body?.retry_failed_deliveries !== false;
    const limit = typeof body?.limit === "number" && Number.isFinite(body.limit)
      ? Math.max(1, Math.min(50, Math.trunc(body.limit)))
      : 10;

    let query = serviceClient
      .from("partner_products")
      .select("id, partner_id, product, teamleader_config, partners!inner(id, name, app_namespace, teamleader_connection_config)")
      .eq("partners.app_namespace", APP_RECORD_NAMESPACE);

    if (partnerId) {
      query = query.eq("partner_id", partnerId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const productsByPartner = pickEnabledProducts((data ?? []) as PartnerProductRow[]);
    const results: HealResult[] = [];

    for (const [currentPartnerId, products] of productsByPartner.entries()) {
      const primaryProduct = products[0];
      const refreshStatus = await refreshPartnerConnection(serviceClient, primaryProduct);

      const result: HealResult = {
        partner_id: currentPartnerId,
        partner_name: primaryProduct.partners?.name ?? null,
        refresh_status: refreshStatus,
        retried_distribution_ids: [],
        retry_failures: [],
      };

      if (retryFailedDeliveries && refreshStatus === "healthy") {
        const candidates = await getRetryCandidates(serviceClient, currentPartnerId, limit, distributionIds);

        for (const distributionId of candidates) {
          try {
            await retryTeamleaderDistribution(distributionId);
            result.retried_distribution_ids.push(distributionId);
          } catch (error) {
            result.retry_failures.push({
              distribution_id: distributionId,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }
      }

      results.push(result);
    }

    return new Response(JSON.stringify({
      success: true,
      processed_partners: results.length,
      results,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("teamleader-self-heal error:", error);
    await reportAppError(serviceClient, {
      error,
      functionName: "teamleader-self-heal",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "teamleader-self-heal crashte onverwacht",
    });
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
