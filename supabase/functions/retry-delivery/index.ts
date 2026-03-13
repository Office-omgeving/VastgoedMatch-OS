import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  deliverLeadToTeamleader,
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

async function getTeamleaderAccessToken(
  supabase: ReturnType<typeof createClient>,
  partnerProductId: string,
  teamleaderConfig: unknown,
) {
  let config = parseTeamleaderConfig(teamleaderConfig);
  const expiresAt = config.token_expires_at ? new Date(config.token_expires_at).getTime() : 0;
  const needsRefresh = Boolean(config.refresh_token) && (!config.access_token || !expiresAt || expiresAt <= Date.now() + 60_000);

  if (needsRefresh) {
    const refreshed = await refreshTeamleaderToken(config);
    config = {
      ...mergeTeamleaderTokenData(config, refreshed),
      connected_at: config.connected_at ?? new Date().toISOString(),
    };

    const { error } = await supabase
      .from("partner_products")
      .update({ teamleader_config: serializeTeamleaderConfig(config) })
      .eq("id", partnerProductId);

    if (error) throw error;
  }

  if (!config.access_token) {
    throw new Error("Teamleader is nog niet verbonden");
  }

  return { accessToken: config.access_token, config };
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
    const { distribution_id } = await req.json();
    if (!distribution_id) {
      return new Response(JSON.stringify({ error: "distribution_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get the distribution with lead and partner_products info
    const { data: dist, error: distErr } = await supabase
      .from("distributions")
      .select("*, leads:lead_id (*), partners:partner_id (id, name)")
      .eq("id", distribution_id)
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

    // Get the partner_product config for delivery info
    const { data: pp } = await supabase
      .from("partner_products")
      .select("id, webhook_url, delivery_email, teamleader_config")
      .eq("partner_id", partner.id)
      .eq("product", lead.product)
      .single();

    const leadPayload = {
      id: lead.id,
      first_name: lead.first_name,
      last_name: lead.last_name,
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      postcode: lead.postcode,
      product: lead.product,
      housing_data: lead.housing_data,
      campaign_source: lead.campaign_source,
      external_lead_id: lead.external_lead_id,
      tracking_data: lead.tracking_data,
      lead_source_id: lead.lead_source_id,
    };

    let success = false;
    let attemptedDelivery = false;

    // Retry webhook
    if (pp?.webhook_url) {
      attemptedDelivery = true;
      try {
        const res = await fetch(pp.webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lead: leadPayload }),
        });
        await supabase.from("delivery_logs").insert({
          distribution_id,
          channel: "webhook",
          status: res.ok ? "success" : "failed",
          status_code: res.status,
          error_message: res.ok ? null : await res.text().catch(() => null),
          target_url: pp.webhook_url,
        });
        if (res.ok) success = true;
      } catch (e) {
        await supabase.from("delivery_logs").insert({
          distribution_id,
          channel: "webhook",
          status: "failed",
          error_message: String(e),
          target_url: pp.webhook_url,
        });
      }
    }

    // Retry email
    if (pp?.delivery_email) {
      attemptedDelivery = true;
      try {
        const emailUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/send-lead-email`;
        const res = await fetch(emailUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({ to: pp.delivery_email, lead: leadPayload }),
        });
        const result = await res.json().catch(() => ({}));
        await supabase.from("delivery_logs").insert({
          distribution_id,
          channel: "email",
          status: res.ok ? "success" : "failed",
          status_code: res.status,
          error_message: res.ok ? null : JSON.stringify(result),
          target_url: pp.delivery_email,
        });
        if (res.ok) success = true;
      } catch (e) {
        await supabase.from("delivery_logs").insert({
          distribution_id,
          channel: "email",
          status: "failed",
          error_message: String(e),
          target_url: pp.delivery_email,
        });
      }
    }

    const teamleaderConfig = parseTeamleaderConfig(pp?.teamleader_config);
    if (pp?.id && teamleaderConfig.enabled) {
      attemptedDelivery = true;
      try {
        const { accessToken, config } = await getTeamleaderAccessToken(supabase, pp.id, pp.teamleader_config);
        const delivery = await deliverLeadToTeamleader({
          accessToken,
          config,
          lead: leadPayload,
          partnerName: partner.name ?? partner.id,
        });

        await supabase.from("delivery_logs").insert({
          distribution_id,
          channel: "teamleader",
          status: "success",
          response_body: JSON.stringify({
            contact_id: delivery.contact_id,
            deal_id: delivery.deal_id,
          }),
          target_url: `teamleader:${config.account_email ?? "connected-account"}`,
        });
        success = true;
      } catch (e) {
        await supabase.from("delivery_logs").insert({
          distribution_id,
          channel: "teamleader",
          status: "failed",
          error_message: String(e),
          target_url: "teamleader",
        });
      }
    }

    await supabase
      .from("distributions")
      .update({
        delivery_status: success ? "delivered" : attemptedDelivery ? "failed" : "pending",
        delivered_at: success ? new Date().toISOString() : null,
      })
      .eq("id", distribution_id);

    return new Response(
      JSON.stringify({ success, distribution_id }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("Retry error:", e);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
