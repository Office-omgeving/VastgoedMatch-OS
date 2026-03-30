import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildTeamleaderRequestPreview,
  buildTeamleaderAccountConflictMessage,
  deliverLeadToTeamleader,
  extractTeamleaderConnectionConfig,
  findTeamleaderAccountConflict,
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
import { buildDeliveryLeadPayload } from "../_shared/delivery-payload.ts";
import { buildLeadEmailPreview } from "../_shared/lead-email.ts";
import { getPortalTestMode } from "../_shared/portal-test-mode.ts";
import { reportAppError } from "../_shared/error-monitoring.ts";
import { getPartnerStatusBlockReason, partnerCanReceiveLeads } from "../_shared/partner-status.ts";
import { filterWebhookLeadPayload } from "../../../src/lib/webhook-config.ts";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "../../../src/lib/supabase-namespace.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DELIVERY_CHANNELS = ["webhook", "email", "teamleader"] as const;

type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number];

async function getTeamleaderAccessToken(
  supabase: ReturnType<typeof createClient>,
  partnerId: string,
  partnerConnectionConfig: unknown,
  teamleaderDeliveryConfig: unknown,
) {
  const deliveryConfig = parseTeamleaderConfig(teamleaderDeliveryConfig);
  let config = resolveTeamleaderConnectionConfig(partnerConnectionConfig, teamleaderDeliveryConfig);
  if (config.health_status === "account_conflict") {
    throw new Error(config.last_token_error ?? "Teamleader-accountconflict: deze account is al gekoppeld aan een andere partner.");
  }
  const checkedAt = new Date().toISOString();
  const expiresAt = config.token_expires_at ? new Date(config.token_expires_at).getTime() : 0;
  const needsRefresh = Boolean(config.refresh_token) && (!config.access_token || !expiresAt || expiresAt <= Date.now() + 60_000);
  let refreshedAt: string | null = null;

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

      const { error } = await supabase
        .from("partners")
        .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(config)) })
        .eq("id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (error) throw error;
    } catch (error) {
      const nextConfig = markTeamleaderConnectionIssue(config, error, checkedAt);
      const { error: updateError } = await supabase
        .from("partners")
        .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(nextConfig)) })
        .eq("id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (updateError) throw updateError;
      throw error;
    }
  }

  if (!config.access_token) {
    throw new Error("Teamleader is nog niet verbonden");
  }

  const resolvedConfig = withTeamleaderTokenIdentity(config);

  if (resolvedConfig.account_uuid !== config.account_uuid || resolvedConfig.user_uuid !== config.user_uuid) {
    const { error } = await supabase
      .from("partners")
      .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(resolvedConfig)) })
      .eq("id", partnerId)
      .eq("app_namespace", APP_RECORD_NAMESPACE);

    if (error) throw error;
  }

  if (resolvedConfig.account_uuid) {
    const conflict = await findTeamleaderAccountConflict(supabase, partnerId, resolvedConfig.account_uuid);
    if (conflict) {
      const conflictConfig = markTeamleaderConnectionConflict(resolvedConfig, conflict, checkedAt);
      const { error } = await supabase
        .from("partners")
        .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(conflictConfig)) })
        .eq("id", partnerId)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (error) throw error;
      throw new Error(buildTeamleaderAccountConflictMessage(conflict));
    }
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
    const { error } = await supabase
      .from("partners")
      .update({ teamleader_connection_config: serializeTeamleaderConfig(extractTeamleaderConnectionConfig(healthyConfig)) })
      .eq("id", partnerId)
      .eq("app_namespace", APP_RECORD_NAMESPACE);

    if (error) throw error;
  }

  return { accessToken: healthyConfig.access_token!, config: mergeTeamleaderConfigs(healthyConfig, deliveryConfig) };
}

async function insertDeliveryLog(
  supabase: ReturnType<typeof createClient>,
  payload: Record<string, unknown>,
) {
  const { error } = await supabase.from("delivery_logs").insert(withAppNamespace(payload));
  if (!error) return;

  if ("response_body" in payload && typeof error.message === "string" && error.message.includes("response_body")) {
    const fallbackPayload = { ...payload };
    delete fallbackPayload.response_body;

    const { error: fallbackError } = await supabase.from("delivery_logs").insert(withAppNamespace(fallbackPayload));
    if (!fallbackError) {
      console.warn("delivery_logs.response_body ontbreekt; log bewaard zonder response preview");
      return;
    }

    console.error("Delivery log fallback insert failed:", fallbackError);
    return;
  }

  console.error("Delivery log insert failed:", error);
}

function parseRequestedChannels(value: unknown): DeliveryChannel[] {
  if (!Array.isArray(value)) return [...DELIVERY_CHANNELS];

  const channels = value.filter((entry): entry is DeliveryChannel =>
    typeof entry === "string" && (DELIVERY_CHANNELS as readonly string[]).includes(entry)
  );

  return channels.length ? Array.from(new Set(channels)) : [...DELIVERY_CHANNELS];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  try {
    const { distribution_id, channels } = await req.json();
    if (!distribution_id) {
      return new Response(JSON.stringify({ error: "distribution_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const requestedChannels = parseRequestedChannels(channels);

    const testMode = await getPortalTestMode(supabase);
    if (testMode.enabled) {
      return new Response(
        JSON.stringify({
          success: false,
          skipped_test_mode: true,
          distribution_id,
          message: "Portaal staat in testmodus; retries worden niet naar klanten verstuurd.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get the distribution with lead and partner_products info
    const { data: dist, error: distErr } = await supabase
      .from("distributions")
      .select("*, leads:lead_id (*), partners:partner_id (id, name, status)")
      .eq("id", distribution_id)
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .single();

    if (distErr || !dist) {
      return new Response(JSON.stringify({ error: "Distribution not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const lead = dist.leads as any;
    const partner = dist.partners as any;

    if (!lead || !partner) {
      return new Response(JSON.stringify({ error: "Lead or partner not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!partnerCanReceiveLeads(partner.status)) {
      return new Response(JSON.stringify({
        success: false,
        skipped_partner_status: true,
        distribution_id,
        partner_status: partner.status,
        message: getPartnerStatusBlockReason(partner.status),
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get the partner_product config for delivery info
    const { data: pp } = await supabase
      .from("partner_products")
      .select("id, webhook_url, webhook_config, delivery_email, email_template_config, teamleader_config, partners:partner_id(id, name, teamleader_connection_config)")
      .eq("partner_id", partner.id)
      .eq("product", lead.product)
      .single();

    const leadPayload = buildDeliveryLeadPayload(lead);

    let success = false;
    let attemptedDelivery = false;
    const previousDeliveryStatus = dist.delivery_status;
    const previousDeliveredAt = dist.delivered_at ?? null;
    const channelResults: Partial<Record<DeliveryChannel, { error?: string | null; success: boolean }>> = {};

    // Retry webhook
    if (pp?.webhook_url && requestedChannels.includes("webhook")) {
      attemptedDelivery = true;
      try {
        const webhookLeadPayload = filterWebhookLeadPayload(leadPayload as Record<string, unknown>, pp.webhook_config);
        const res = await fetch(pp.webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lead: webhookLeadPayload }),
        });
        if (!res.ok) {
          await reportAppError(supabase, {
            context: {
              distribution_id,
              lead_id: lead.id,
              partner_id: partner.id,
              response_status: res.status,
              target_url: pp.webhook_url,
            },
            functionName: "retry-delivery",
            request: req,
            severity: "error",
            source: "delivery",
            tags: { channel: "webhook" },
            title: "Retry webhook delivery gaf geen successtatus",
          });
        }
        await insertDeliveryLog(supabase, {
          distribution_id,
          channel: "webhook",
          status: res.ok ? "success" : "failed",
          status_code: res.status,
          error_message: res.ok ? null : await res.text().catch(() => null),
          target_url: pp.webhook_url,
        });
        channelResults.webhook = {
          error: res.ok ? null : "Webhook gaf geen successtatus",
          success: res.ok,
        };
        if (res.ok) success = true;
      } catch (e) {
        await reportAppError(supabase, {
          context: {
            distribution_id,
            lead_id: lead.id,
            partner_id: partner.id,
            target_url: pp.webhook_url,
          },
          error: e,
          functionName: "retry-delivery",
          request: req,
          severity: "error",
          source: "delivery",
          tags: { channel: "webhook" },
          title: "Retry webhook delivery crashte",
        });
        await insertDeliveryLog(supabase, {
          distribution_id,
          channel: "webhook",
          status: "failed",
          error_message: String(e),
          target_url: pp.webhook_url,
        });
        channelResults.webhook = {
          error: e instanceof Error ? e.message : String(e),
          success: false,
        };
      }
    }

    // Retry email
    if (pp?.delivery_email && requestedChannels.includes("email")) {
      attemptedDelivery = true;
      try {
        const fromEmail = Deno.env.get("MAIL_FROM_EMAIL") || Deno.env.get("RESEND_FROM_EMAIL") || "onboarding@resend.dev";
        const fromName = Deno.env.get("MAIL_FROM_NAME") || "VastgoedMatch OS";
        const preview = buildLeadEmailPreview({
          emailTemplateConfig: pp.email_template_config,
          fromEmail,
          fromName,
          lead: leadPayload as Record<string, unknown>,
          to: pp.delivery_email,
        });
        const emailUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/send-lead-email`;
        const res = await fetch(emailUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            to: pp.delivery_email,
            lead: leadPayload,
            email_template_config: pp.email_template_config,
          }),
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) {
          await reportAppError(supabase, {
            context: {
              delivery_email: pp.delivery_email,
              distribution_id,
              lead_id: lead.id,
              partner_id: partner.id,
              send_lead_email_result: result,
              status_code: res.status,
            },
            functionName: "retry-delivery",
            request: req,
            severity: "error",
            source: "delivery",
            tags: { channel: "email" },
            title: "Retry leadmail delivery gaf geen successtatus",
          });
        }
        await insertDeliveryLog(supabase, {
          distribution_id,
          channel: "email",
          status: res.ok ? "success" : "failed",
          status_code: res.status,
          error_message: res.ok ? null : JSON.stringify(result),
          response_body: res.ok ? JSON.stringify({ ...(typeof result === "object" && result ? result : {}), preview }) : null,
          target_url: pp.delivery_email,
        });
        channelResults.email = {
          error: res.ok ? null : "Leadmail gaf geen successtatus",
          success: res.ok,
        };
        if (res.ok) success = true;
      } catch (e) {
        await reportAppError(supabase, {
          context: {
            delivery_email: pp.delivery_email,
            distribution_id,
            lead_id: lead.id,
            partner_id: partner.id,
          },
          error: e,
          functionName: "retry-delivery",
          request: req,
          severity: "error",
          source: "delivery",
          tags: { channel: "email" },
          title: "Retry leadmail delivery crashte",
        });
        await insertDeliveryLog(supabase, {
          distribution_id,
          channel: "email",
          status: "failed",
          error_message: String(e),
          target_url: pp.delivery_email,
        });
        channelResults.email = {
          error: e instanceof Error ? e.message : String(e),
          success: false,
        };
      }
    }

    const teamleaderConfig = parseTeamleaderConfig(pp?.teamleader_config);
    if (pp?.id && teamleaderConfig.enabled && requestedChannels.includes("teamleader")) {
      attemptedDelivery = true;
      try {
        const { accessToken, config } = await getTeamleaderAccessToken(
          supabase,
          partner.id,
          (pp.partners as any)?.teamleader_connection_config,
          pp.teamleader_config,
        );
        const requestPreview = buildTeamleaderRequestPreview({
          config,
          lead: leadPayload,
          partnerName: partner.name ?? partner.id,
        });
        const delivery = await deliverLeadToTeamleader({
          accessToken,
          config,
          lead: leadPayload,
          partnerName: partner.name ?? partner.id,
        });

        await insertDeliveryLog(supabase, {
          distribution_id,
          channel: "teamleader",
          status: "success",
          response_body: JSON.stringify({
            created_scopes: delivery.created_scopes,
            contact_id: delivery.contact_id,
            deal_id: delivery.deal_id,
            request_preview: requestPreview,
          }),
          target_url: `teamleader:${config.account_email ?? "connected-account"}`,
        });
        channelResults.teamleader = { error: null, success: true };
        success = true;
      } catch (e) {
        await reportAppError(supabase, {
          context: {
            distribution_id,
            lead_id: lead.id,
            partner_id: partner.id,
          },
          error: e,
          functionName: "retry-delivery",
          request: req,
          severity: "error",
          source: "delivery",
          tags: { channel: "teamleader" },
          title: "Retry Teamleader delivery crashte",
        });
        await insertDeliveryLog(supabase, {
          distribution_id,
          channel: "teamleader",
          status: "failed",
          response_body: JSON.stringify({
            request_preview: buildTeamleaderRequestPreview({
              config: mergeTeamleaderConfigs(
                resolveTeamleaderConnectionConfig((pp.partners as any)?.teamleader_connection_config, pp.teamleader_config),
                parseTeamleaderConfig(pp.teamleader_config),
              ),
              lead: leadPayload,
              partnerName: partner.name ?? partner.id,
            }),
          }),
          error_message: String(e),
          target_url: "teamleader",
        });
        channelResults.teamleader = {
          error: e instanceof Error ? e.message : String(e),
          success: false,
        };
      }
    }

    await supabase
      .from("distributions")
      .update({
        delivery_status: success
          ? "delivered"
          : previousDeliveryStatus === "delivered"
            ? "delivered"
            : attemptedDelivery
              ? "failed"
              : previousDeliveryStatus ?? "pending",
        delivered_at: success ? new Date().toISOString() : previousDeliveredAt,
      })
      .eq("id", distribution_id)
      .eq("app_namespace", APP_RECORD_NAMESPACE);

    return new Response(
      JSON.stringify({ success, distribution_id, channels: requestedChannels, channel_results: channelResults }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("Retry error:", e);
    await reportAppError(supabase, {
      error: e,
      functionName: "retry-delivery",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "retry-delivery crashte onverwacht",
    });
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
