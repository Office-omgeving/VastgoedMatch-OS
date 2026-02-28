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
    const { lead_id } = await req.json();
    if (!lead_id) {
      return new Response(JSON.stringify({ error: "lead_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Fetch the lead
    const { data: lead, error: leadErr } = await supabase
      .from("leads")
      .select("*")
      .eq("id", lead_id)
      .single();

    if (leadErr || !lead) {
      return new Response(JSON.stringify({ error: "Lead not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (lead.status !== "new") {
      return new Response(
        JSON.stringify({ error: "Lead is already processed", status: lead.status }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const postcode4 = lead.postcode.substring(0, 4);

    // 2. Fetch routing rules
    const { data: rules } = await supabase
      .from("routing_rules")
      .select("*")
      .eq("is_active", true)
      .limit(1)
      .single();

    const maxDistributions = rules?.max_distributions_per_lead ?? lead.max_distributions ?? 3;
    const cooldownMinutes = rules?.cooldown_minutes ?? 0;

    // 3. Check existing distributions for this lead
    const { data: existingDist } = await supabase
      .from("distributions")
      .select("partner_id")
      .eq("lead_id", lead_id);

    const existingCount = existingDist?.length ?? 0;
    const alreadyAssigned = new Set(existingDist?.map((d) => d.partner_id) ?? []);

    if (existingCount >= maxDistributions) {
      return new Response(
        JSON.stringify({ error: "Max distributions reached", count: existingCount }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const remaining = maxDistributions - existingCount;

    // 4. Find matching partners via partner_products (product match)
    const { data: matchingProducts } = await supabase
      .from("partner_products")
      .select("*, partners:partner_id (id, name, status)")
      .eq("product", lead.product);

    if (!matchingProducts?.length) {
      await supabase.from("leads").update({ status: "rejected" }).eq("id", lead_id);
      return new Response(
        JSON.stringify({ error: "No partners found for this product", distributed: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Filter to active partners only, not already assigned
    const activeProducts = matchingProducts.filter((pp) => {
      const partner = pp.partners as any;
      return partner?.status === "active" && !alreadyAssigned.has(pp.partner_id);
    });

    // 5. Check postcode match via partner_regions
    const { data: regions } = await supabase
      .from("partner_regions")
      .select("partner_id, is_blacklisted, postcode_prefix");

    const regionMap = new Map<string, { whitelisted: boolean; blacklisted: boolean }>();
    regions?.forEach((r) => {
      if (postcode4.startsWith(r.postcode_prefix)) {
        const existing = regionMap.get(r.partner_id) ?? { whitelisted: false, blacklisted: false };
        if (r.is_blacklisted) {
          existing.blacklisted = true;
        } else {
          existing.whitelisted = true;
        }
        regionMap.set(r.partner_id, existing);
      }
    });

    // Partners must have a matching (non-blacklisted) region
    const regionFiltered = activeProducts.filter((pp) => {
      const region = regionMap.get(pp.partner_id);
      // Must have at least one whitelisted region and not be blacklisted
      return region && region.whitelisted && !region.blacklisted;
    });

    if (!regionFiltered.length) {
      await supabase.from("leads").update({ status: "rejected" }).eq("id", lead_id);
      return new Response(
        JSON.stringify({ error: "No partners match postcode region", distributed: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Capacity check: count today's and month's distributions per partner
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);

    const partnerIds = regionFiltered.map((pp) => pp.partner_id);

    const { data: dailyCounts } = await supabase
      .from("distributions")
      .select("partner_id")
      .in("partner_id", partnerIds)
      .gte("created_at", todayStart.toISOString());

    const { data: monthlyCounts } = await supabase
      .from("distributions")
      .select("partner_id")
      .in("partner_id", partnerIds)
      .gte("created_at", monthStart.toISOString());

    const dailyMap = new Map<string, number>();
    dailyCounts?.forEach((d) => dailyMap.set(d.partner_id, (dailyMap.get(d.partner_id) ?? 0) + 1));

    const monthlyMap = new Map<string, number>();
    monthlyCounts?.forEach((d) => monthlyMap.set(d.partner_id, (monthlyMap.get(d.partner_id) ?? 0) + 1));

    // 7. Cooldown check
    let cooldownCutoff: string | null = null;
    if (cooldownMinutes > 0) {
      cooldownCutoff = new Date(Date.now() - cooldownMinutes * 60 * 1000).toISOString();
    }

    const { data: recentDist } = cooldownCutoff
      ? await supabase
          .from("distributions")
          .select("partner_id")
          .in("partner_id", partnerIds)
          .gte("created_at", cooldownCutoff)
      : { data: [] };

    const cooldownSet = new Set(recentDist?.map((d) => d.partner_id) ?? []);

    // Filter by capacity and cooldown
    const eligible = regionFiltered.filter((pp) => {
      // Capacity day
      if (pp.max_leads_per_day != null) {
        const todayCount = dailyMap.get(pp.partner_id) ?? 0;
        if (todayCount >= pp.max_leads_per_day) return false;
      }
      // Capacity month
      if (pp.max_leads_per_month != null) {
        const monthCount = monthlyMap.get(pp.partner_id) ?? 0;
        if (monthCount >= pp.max_leads_per_month) return false;
      }
      // Cooldown
      if (cooldownSet.has(pp.partner_id)) return false;
      return true;
    });

    if (!eligible.length) {
      return new Response(
        JSON.stringify({ error: "All matching partners at capacity or in cooldown", distributed: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 8. Sort by priority (highest first), then determine exclusive vs shared
    eligible.sort((a, b) => b.priority_score - a.priority_score);

    // Check if any partner wants exclusive — highest priority exclusive partner gets it alone
    const exclusivePartner = eligible.find((pp) => pp.distribution_type === "exclusive");

    let toDistribute: typeof eligible;
    if (exclusivePartner) {
      // Exclusive: only 1 partner
      toDistribute = [exclusivePartner];
    } else {
      // Shared: top N partners up to remaining slots
      toDistribute = eligible.slice(0, remaining);
    }

    // 9. Create distributions
    const distributions = toDistribute.map((pp) => ({
      lead_id: lead_id,
      partner_id: pp.partner_id,
      price_cents: pp.lead_price_cents,
      delivery_status: "delivered" as const,
      delivered_at: new Date().toISOString(),
    }));

    const { data: inserted, error: insertErr } = await supabase
      .from("distributions")
      .insert(distributions)
      .select("id, partner_id, price_cents");

    if (insertErr) {
      console.error("Distribution insert error:", insertErr);
      return new Response(
        JSON.stringify({ error: "Failed to create distributions" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 10. Update lead status
    await supabase.from("leads").update({ status: "distributed" }).eq("id", lead_id);

    // 11. Deliver via webhook and/or email if configured
    const leadPayload = {
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      postcode: lead.postcode,
      product: lead.product,
      housing_data: lead.housing_data,
      campaign_source: lead.campaign_source,
    };

    for (const pp of toDistribute) {
      const distRecord = inserted?.find((i) => i.partner_id === pp.partner_id);
      const distId = distRecord?.id;

      // Webhook delivery
      if (pp.webhook_url) {
        try {
          const res = await fetch(pp.webhook_url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lead: leadPayload }),
          });
          if (distId) {
            await supabase.from("delivery_logs").insert({
              distribution_id: distId,
              channel: "webhook",
              status: res.ok ? "success" : "failed",
              status_code: res.status,
              error_message: res.ok ? null : await res.text().catch(() => null),
              target_url: pp.webhook_url,
            });
          }
        } catch (e) {
          console.error(`Webhook failed for partner ${pp.partner_id}:`, e);
          if (distId) {
            await supabase.from("delivery_logs").insert({
              distribution_id: distId,
              channel: "webhook",
              status: "failed",
              error_message: String(e),
              target_url: pp.webhook_url,
            });
          }
        }
      }

      // Email delivery
      const deliveryEmail = (pp as any).delivery_email;
      if (deliveryEmail) {
        try {
          const emailUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/send-lead-email`;
          const res = await fetch(emailUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            },
            body: JSON.stringify({ to: deliveryEmail, lead: leadPayload }),
          });
          const result = await res.json().catch(() => ({}));
          if (distId) {
            await supabase.from("delivery_logs").insert({
              distribution_id: distId,
              channel: "email",
              status: res.ok ? "success" : "failed",
              status_code: res.status,
              error_message: res.ok ? null : JSON.stringify(result),
              target_url: deliveryEmail,
            });
          }
        } catch (e) {
          console.error(`Email delivery failed for partner ${pp.partner_id}:`, e);
          if (distId) {
            await supabase.from("delivery_logs").insert({
              distribution_id: distId,
              channel: "email",
              status: "failed",
              error_message: String(e),
              target_url: deliveryEmail,
            });
          }
        }
      }
    }

    const partnerNames = toDistribute.map((pp) => (pp.partners as any)?.name ?? pp.partner_id);

    return new Response(
      JSON.stringify({
        success: true,
        distributed: inserted?.length ?? 0,
        partners: partnerNames,
        distributions: inserted,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("Distribution error:", e);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
