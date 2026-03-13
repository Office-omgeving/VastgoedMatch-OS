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

// Normalize phone for cross-product dedup matching
function normalizePhone(phone: string): string {
  let p = phone.replace(/[\s\-\(\)\.]/g, "");
  if (p.startsWith("+31")) p = "0" + p.slice(3);
  if (p.startsWith("0031")) p = "0" + p.slice(4);
  return p;
}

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

    // 2. Fetch routing rules — prefer product-specific rule, fallback to generic
    const { data: allRules } = await supabase
      .from("routing_rules")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    const productRule = allRules?.find((r: any) => r.product === lead.product);
    const genericRule = allRules?.find((r: any) => !r.product);
    const rules = productRule ?? genericRule ?? null;

    const maxDistributions = rules?.max_distributions_per_lead ?? lead.max_distributions ?? 3;
    const cooldownMinutes = rules?.cooldown_minutes ?? 0;
    const strategy: string = (rules as any)?.strategy ?? "priority";
    const crossProductDedup: boolean = (rules as any)?.cross_product_dedup ?? false;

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

    // 5. Cross-product dedup: exclude partners who already got this person for another product
    let crossProductExcluded = new Set<string>();
    if (crossProductDedup && (lead.email || lead.phone)) {
      // Find other leads from same person (matching email or normalized phone + same postcode)
      let relatedLeadIds: string[] = [];

      if (lead.email) {
        const { data: emailMatches } = await supabase
          .from("leads")
          .select("id")
          .eq("email", lead.email)
          .eq("postcode", lead.postcode)
          .neq("id", lead_id);
        relatedLeadIds.push(...(emailMatches?.map((l) => l.id) ?? []));
      }

      if (lead.phone) {
        const normalizedPhone = normalizePhone(lead.phone);
        const { data: phoneCandidates } = await supabase
          .from("leads")
          .select("id, phone")
          .eq("postcode", lead.postcode)
          .neq("id", lead_id)
          .not("phone", "is", null);

        const phoneMatches = phoneCandidates?.filter(
          (l) => l.phone && normalizePhone(l.phone) === normalizedPhone
        ) ?? [];
        relatedLeadIds.push(...phoneMatches.map((l) => l.id));
      }

      // Deduplicate lead IDs
      relatedLeadIds = [...new Set(relatedLeadIds)];

      if (relatedLeadIds.length > 0) {
        // Find which partners already received distributions for these related leads
        const { data: crossDist } = await supabase
          .from("distributions")
          .select("partner_id")
          .in("lead_id", relatedLeadIds);

        crossDist?.forEach((d) => crossProductExcluded.add(d.partner_id));
      }
    }

    // Apply cross-product exclusion
    const afterCrossProduct = crossProductDedup
      ? activeProducts.filter((pp) => !crossProductExcluded.has(pp.partner_id))
      : activeProducts;

    // 6. Check postcode match via partner_regions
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
    const regionFiltered = afterCrossProduct.filter((pp) => {
      const region = regionMap.get(pp.partner_id);
      return region && region.whitelisted && !region.blacklisted;
    });

    if (!regionFiltered.length) {
      await supabase.from("leads").update({ status: "rejected" }).eq("id", lead_id);
      const reason = crossProductExcluded.size > 0
        ? "No partners match (cross-product dedup excluded some)"
        : "No partners match postcode region";
      return new Response(
        JSON.stringify({ error: reason, distributed: 0, cross_product_excluded: crossProductExcluded.size }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 7. Capacity check: count today's and month's distributions per partner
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

    // 8. Cooldown check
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
      if (pp.max_leads_per_day != null) {
        const todayCount = dailyMap.get(pp.partner_id) ?? 0;
        if (todayCount >= pp.max_leads_per_day) return false;
      }
      if (pp.max_leads_per_month != null) {
        const monthCount = monthlyMap.get(pp.partner_id) ?? 0;
        if (monthCount >= pp.max_leads_per_month) return false;
      }
      if (cooldownSet.has(pp.partner_id)) return false;
      return true;
    });

    if (!eligible.length) {
      return new Response(
        JSON.stringify({ error: "All matching partners at capacity or in cooldown", distributed: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 9. Apply distribution strategy to sort/select partners
    let sorted: typeof eligible;

    switch (strategy) {
      case "round_robin": {
        // Get last assigned partner for this product
        const { data: rrState } = await supabase
          .from("round_robin_state")
          .select("last_partner_id")
          .eq("product", lead.product)
          .single();

        const lastPartnerId = rrState?.last_partner_id;

        // Sort by partner_id for stable ordering
        sorted = [...eligible].sort((a, b) => a.partner_id.localeCompare(b.partner_id));

        if (lastPartnerId) {
          // Rotate: find the index after the last assigned partner
          const lastIdx = sorted.findIndex((pp) => pp.partner_id === lastPartnerId);
          if (lastIdx >= 0 && lastIdx < sorted.length - 1) {
            // Rotate array so next partner is first
            sorted = [...sorted.slice(lastIdx + 1), ...sorted.slice(0, lastIdx + 1)];
          }
        }
        break;
      }

      case "capacity_first": {
        // Sort by remaining capacity (most remaining capacity first)
        sorted = [...eligible].sort((a, b) => {
          const aDaily = a.max_leads_per_day != null
            ? a.max_leads_per_day - (dailyMap.get(a.partner_id) ?? 0)
            : Infinity;
          const bDaily = b.max_leads_per_day != null
            ? b.max_leads_per_day - (dailyMap.get(b.partner_id) ?? 0)
            : Infinity;
          const aMonthly = a.max_leads_per_month != null
            ? a.max_leads_per_month - (monthlyMap.get(a.partner_id) ?? 0)
            : Infinity;
          const bMonthly = b.max_leads_per_month != null
            ? b.max_leads_per_month - (monthlyMap.get(b.partner_id) ?? 0)
            : Infinity;

          // Use the minimum of daily/monthly remaining as the bottleneck
          const aRemaining = Math.min(aDaily, aMonthly);
          const bRemaining = Math.min(bDaily, bMonthly);

          // Higher remaining capacity first
          return bRemaining - aRemaining;
        });
        break;
      }

      case "priority":
      default: {
        // Sort by priority score (highest first) — original behavior
        sorted = [...eligible].sort((a, b) => b.priority_score - a.priority_score);
        break;
      }
    }

    // Check if any partner wants exclusive — highest priority exclusive partner gets it alone
    const exclusivePartner = sorted.find((pp) => pp.distribution_type === "exclusive");

    let toDistribute: typeof sorted;
    if (exclusivePartner) {
      toDistribute = [exclusivePartner];
    } else {
      toDistribute = sorted.slice(0, remaining);
    }

    // 10. Create distributions
    const distributions = toDistribute.map((pp) => ({
      lead_id: lead_id,
      partner_id: pp.partner_id,
      price_cents: pp.lead_price_cents,
      delivery_status: "pending" as const,
      delivered_at: null,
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

    // 11. Update round-robin state if using that strategy
    if (strategy === "round_robin" && toDistribute.length > 0) {
      const lastAssigned = toDistribute[toDistribute.length - 1].partner_id;
      await supabase
        .from("round_robin_state")
        .upsert(
          { product: lead.product, last_partner_id: lastAssigned, updated_at: new Date().toISOString() },
          { onConflict: "product" }
        );
    }

    // 12. Update lead status
    await supabase.from("leads").update({ status: "distributed" }).eq("id", lead_id);

    // 13. Deliver via webhook and/or email if configured
    const leadPayload = {
      id: lead.id,
      name: lead.name,
      first_name: lead.first_name,
      last_name: lead.last_name,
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

    for (const pp of toDistribute) {
      const distRecord = inserted?.find((i) => i.partner_id === pp.partner_id);
      const distId = distRecord?.id;
      let attemptedDelivery = false;
      let deliveredSuccessfully = false;

      // Webhook delivery
      if (pp.webhook_url) {
        attemptedDelivery = true;
        try {
          const res = await fetch(pp.webhook_url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lead: leadPayload }),
          });
          if (res.ok) deliveredSuccessfully = true;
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
        attemptedDelivery = true;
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
          if (res.ok) deliveredSuccessfully = true;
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

      const teamleaderConfig = parseTeamleaderConfig((pp as any).teamleader_config);
      if (teamleaderConfig.enabled) {
        attemptedDelivery = true;
        try {
          const { accessToken, config } = await getTeamleaderAccessToken(supabase, pp.id, (pp as any).teamleader_config);
          const delivery = await deliverLeadToTeamleader({
            accessToken,
            config,
            lead: leadPayload,
            partnerName: (pp.partners as any)?.name ?? pp.partner_id,
          });
          deliveredSuccessfully = true;

          if (distId) {
            await supabase.from("delivery_logs").insert({
              distribution_id: distId,
              channel: "teamleader",
              status: "success",
              response_body: JSON.stringify({
                contact_id: delivery.contact_id,
                deal_id: delivery.deal_id,
              }),
              target_url: `teamleader:${config.account_email ?? "connected-account"}`,
            });
          }
        } catch (e) {
          console.error(`Teamleader delivery failed for partner ${pp.partner_id}:`, e);
          if (distId) {
            await supabase.from("delivery_logs").insert({
              distribution_id: distId,
              channel: "teamleader",
              status: "failed",
              error_message: String(e),
              target_url: "teamleader",
            });
          }
        }
      }

      if (distId) {
        await supabase
          .from("distributions")
          .update({
            delivery_status: deliveredSuccessfully ? "delivered" : attemptedDelivery ? "failed" : "pending",
            delivered_at: deliveredSuccessfully ? new Date().toISOString() : null,
          })
          .eq("id", distId);
      }
    }

    const partnerNames = toDistribute.map((pp) => (pp.partners as any)?.name ?? pp.partner_id);

    return new Response(
      JSON.stringify({
        success: true,
        distributed: inserted?.length ?? 0,
        partners: partnerNames,
        distributions: inserted,
        strategy,
        cross_product_excluded: crossProductExcluded.size,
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
