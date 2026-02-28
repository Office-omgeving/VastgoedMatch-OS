import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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
      .select("webhook_url, delivery_email")
      .eq("partner_id", partner.id)
      .eq("product", lead.product)
      .single();

    const leadPayload = {
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      postcode: lead.postcode,
      product: lead.product,
      housing_data: lead.housing_data,
      campaign_source: lead.campaign_source,
    };

    let success = false;

    // Retry webhook
    if (pp?.webhook_url) {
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

    // Update delivery status if retry succeeded
    if (success) {
      await supabase
        .from("distributions")
        .update({ delivery_status: "delivered", delivered_at: new Date().toISOString() })
        .eq("id", distribution_id);
    }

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
