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
import { screenLeadQuality } from "../_shared/lead-quality.ts";
import { getPortalTestMode } from "../_shared/portal-test-mode.ts";
import { buildDeliveryLeadPayload } from "../_shared/delivery-payload.ts";
import { buildLeadEmailPreview } from "../_shared/lead-email.ts";
import { reportAppError } from "../_shared/error-monitoring.ts";
import { partnerCanReceiveLeads } from "../_shared/partner-status.ts";
import { getCoverageState, normalizeRoutingPostcode } from "../../../src/lib/postcode-routing.ts";
import { filterWebhookLeadPayload } from "../../../src/lib/webhook-config.ts";
import { APP_RECORD_NAMESPACE, getAppRoundRobinKey, withAppNamespace } from "../../../src/lib/supabase-namespace.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Normalize phone for cross-product dedup matching
function normalizePhone(phone: string): string {
  let p = phone.replace(/[\s\-().]/g, "");
  if (p.startsWith("+31")) p = "0" + p.slice(3);
  if (p.startsWith("0031")) p = "0" + p.slice(4);
  return p;
}

async function rejectLeadWithReason(
  supabase: ReturnType<typeof createClient>,
  leadId: string,
  rejectionReason: string,
) {
  await supabase
    .from("leads")
    .update({ rejection_reason: rejectionReason, status: "rejected" })
    .eq("id", leadId)
    .eq("app_namespace", APP_RECORD_NAMESPACE);
}

async function updatePartnerTeamleaderConnectionConfig(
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
      await updatePartnerTeamleaderConnectionConfig(supabase, partnerId, config);
    } catch (error) {
      await updatePartnerTeamleaderConnectionConfig(
        supabase,
        partnerId,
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
    await updatePartnerTeamleaderConnectionConfig(supabase, partnerId, resolvedConfig);
  }

  if (resolvedConfig.account_uuid) {
    const conflict = await findTeamleaderAccountConflict(supabase, partnerId, resolvedConfig.account_uuid);
    if (conflict) {
      const conflictConfig = markTeamleaderConnectionConflict(resolvedConfig, conflict, checkedAt);
      await updatePartnerTeamleaderConnectionConfig(supabase, partnerId, conflictConfig);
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
    await updatePartnerTeamleaderConnectionConfig(supabase, partnerId, healthyConfig);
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

async function fetchPartnerRegionsForProduct(
  supabase: ReturnType<typeof createClient>,
  partnerIds: string[],
  product: string,
) {
  const pageSize = 1000;
  const combined: Array<{
    is_blacklisted: boolean;
    partner_id: string;
    postcode_prefix: string;
    product: string | null;
  }> = [];

  const loadAll = async (queryFactory: (from: number, to: number) => ReturnType<typeof supabase.from>) => {
    let from = 0;

    while (true) {
      const to = from + pageSize - 1;
      const { data, error } = await queryFactory(from, to);
      if (error) throw error;

      const rows = data ?? [];
      combined.push(...rows);

      if (rows.length < pageSize) {
        break;
      }

      from += pageSize;
    }
  };

  await loadAll((from, to) =>
    supabase
      .from("partner_regions")
      .select("partner_id, product, is_blacklisted, postcode_prefix")
      .in("partner_id", partnerIds)
      .eq("product", product)
      .range(from, to),
  );

  await loadAll((from, to) =>
    supabase
      .from("partner_regions")
      .select("partner_id, product, is_blacklisted, postcode_prefix")
      .in("partner_id", partnerIds)
      .is("product", null)
      .range(from, to),
  );

  return combined;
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
    const { lead_id, force_retry_rejected } = await req.json();
    if (!lead_id) {
      return new Response(JSON.stringify({ error: "lead_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const testMode = await getPortalTestMode(supabase);
    if (testMode.enabled) {
      return new Response(
        JSON.stringify({
          success: true,
          skipped_test_mode: true,
          distributed: 0,
          partners: [],
          message: "Portaal staat in testmodus; leads worden niet doorgestuurd naar klanten.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Fetch the lead
    const { data: lead, error: leadErr } = await supabase
      .from("leads")
      .select("*")
      .eq("id", lead_id)
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .single();

    if (leadErr || !lead) {
      return new Response(JSON.stringify({ error: "Lead not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allowRejectedRetry = force_retry_rejected === true && lead.status === "rejected";

    if (lead.status !== "new" && !allowRejectedRetry) {
      return new Response(
        JSON.stringify({ error: "Lead is already processed", status: lead.status }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let screenedLead = lead;
    if (!lead.quality_checked_at || lead.quality_status === "pending") {
      const screening = await screenLeadQuality({
        lead,
        supabase,
        triggerSource: "distribute_lead",
      });
      screenedLead = screening.lead as typeof lead;
    }

    if (screenedLead.quality_block_distribution) {
      return new Response(
        JSON.stringify({
          distributed: 0,
          error: "Leadkwaliteit blokkeert distributie",
          quality_score: screenedLead.quality_score,
          quality_status: screenedLead.quality_status,
          quality_summary: screenedLead.quality_summary,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const postcode4 = normalizeRoutingPostcode(lead.postcode);

    // 2. Fetch routing rules — prefer product-specific rule, fallback to generic
    const { data: allRules } = await supabase
      .from("routing_rules")
      .select("*")
      .eq("app_namespace", APP_RECORD_NAMESPACE)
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
      .eq("app_namespace", APP_RECORD_NAMESPACE)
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
      .select("*, partners:partner_id (id, name, status, teamleader_connection_config)")
      .eq("product", lead.product);

    if (!matchingProducts?.length) {
      const rejectionReason = "Geen partners gevonden voor dit product.";
      await rejectLeadWithReason(supabase, lead_id, rejectionReason);
      return new Response(
        JSON.stringify({ error: "No partners found for this product", distributed: 0, rejection_reason: rejectionReason }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const statusEligibleProducts = matchingProducts.filter((pp) => {
      const partner = pp.partners as any;
      return partnerCanReceiveLeads(partner?.status);
    });

    if (!statusEligibleProducts.length) {
      const rejectionReason = "Geen actieve partners beschikbaar voor dit product.";
      await rejectLeadWithReason(supabase, lead_id, rejectionReason);
      return new Response(
        JSON.stringify({ error: "No active partners available for this product", distributed: 0, rejection_reason: rejectionReason }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Filter to active partners only, not already assigned
    const activeProducts = statusEligibleProducts.filter((pp) => !alreadyAssigned.has(pp.partner_id));

    if (!activeProducts.length) {
      const rejectionReason = "Alle actieve partners voor dit product kregen deze lead al eerder toegewezen.";
      await rejectLeadWithReason(supabase, lead_id, rejectionReason);
      return new Response(
        JSON.stringify({ error: "No unassigned active partners available for this lead", distributed: 0, rejection_reason: rejectionReason }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 5. Cross-product dedup: exclude partners who already got this person for another product
    const crossProductExcluded = new Set<string>();
    if (crossProductDedup && (lead.email || lead.phone)) {
      // Find other leads from same person (matching email or normalized phone + same postcode)
      let relatedLeadIds: string[] = [];

      if (lead.email) {
        const { data: emailMatches } = await supabase
          .from("leads")
          .select("id")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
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
          .eq("app_namespace", APP_RECORD_NAMESPACE)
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
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .in("lead_id", relatedLeadIds);

        crossDist?.forEach((d) => crossProductExcluded.add(d.partner_id));
      }
    }

    // Apply cross-product exclusion
    const afterCrossProduct = crossProductDedup
      ? activeProducts.filter((pp) => !crossProductExcluded.has(pp.partner_id))
      : activeProducts;

    // 6. Check postcode match via partner_regions
    const regions = await fetchPartnerRegionsForProduct(
      supabase,
      afterCrossProduct.map((pp) => pp.partner_id),
      lead.product,
    );

    const regionsByPartner = new Map<string, Array<{
      isBlacklisted: boolean;
      postcodePrefix: string;
      product: string | null;
    }>>();

    regions.forEach((region) => {
      const existing = regionsByPartner.get(region.partner_id) ?? [];
      existing.push({
        isBlacklisted: region.is_blacklisted,
        postcodePrefix: region.postcode_prefix,
        product: region.product,
      });
      regionsByPartner.set(region.partner_id, existing);
    });

    // Partners must have a matching (non-blacklisted) region
    const regionFiltered = afterCrossProduct.filter((pp) => {
      const partnerRegions = regionsByPartner.get(pp.partner_id) ?? [];
      return getCoverageState({
        leadPostcode: postcode4,
        leadProduct: lead.product,
        regions: partnerRegions,
      }).matches;
    });

    if (!regionFiltered.length) {
      const reason = crossProductExcluded.size > 0
        ? "No partners match (cross-product dedup excluded some)"
        : "No partners match postcode region";
      const rejectionReason = crossProductExcluded.size > 0
        ? "Geen partner matcht: cross-product dedup sloot de resterende partners uit."
        : `Geen partner matcht postcode ${postcode4} binnen de ingestelde regio's voor ${lead.product}.`;
      await rejectLeadWithReason(supabase, lead_id, rejectionReason);
      return new Response(
        JSON.stringify({
          error: reason,
          distributed: 0,
          cross_product_excluded: crossProductExcluded.size,
          rejection_reason: rejectionReason,
        }),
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
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .in("partner_id", partnerIds)
      .gte("created_at", todayStart.toISOString());

    const { data: monthlyCounts } = await supabase
      .from("distributions")
      .select("partner_id")
      .eq("app_namespace", APP_RECORD_NAMESPACE)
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
          .eq("app_namespace", APP_RECORD_NAMESPACE)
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
      const rejectionReason = "Alle partners die product en regio matchen zitten aan hun limiet of in cooldown.";
      await rejectLeadWithReason(supabase, lead_id, rejectionReason);
      return new Response(
        JSON.stringify({ error: "All matching partners at capacity or in cooldown", distributed: 0, rejection_reason: rejectionReason }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 9. Apply distribution strategy to sort/select partners
    let sorted: typeof eligible;

    switch (strategy) {
      case "round_robin": {
        // Get last assigned partner for this product
        const rrProductKey = getAppRoundRobinKey(lead.product);
        const { data: rrState } = await supabase
          .from("round_robin_state")
          .select("last_partner_id")
          .eq("app_namespace", APP_RECORD_NAMESPACE)
          .eq("product", rrProductKey)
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
    const distributions = toDistribute.map((pp) => withAppNamespace({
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
      await reportAppError(supabase, {
        context: { lead_id, product: lead.product },
        error: insertErr,
        functionName: "distribute-lead",
        request: req,
        severity: "error",
        source: "edge-function",
        title: "Distributies konden niet aangemaakt worden",
      });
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
          withAppNamespace({
            product: getAppRoundRobinKey(lead.product),
            last_partner_id: lastAssigned,
            updated_at: new Date().toISOString(),
          }),
          { onConflict: "product" }
        );
    }

    // 12. Update lead status
    await supabase
      .from("leads")
      .update({ rejection_reason: null, status: "distributed" })
      .eq("id", lead_id)
      .eq("app_namespace", APP_RECORD_NAMESPACE);

    // 13. Deliver via webhook and/or email if configured
    const leadPayload = buildDeliveryLeadPayload(lead);

    for (const pp of toDistribute) {
      const distRecord = inserted?.find((i) => i.partner_id === pp.partner_id);
      const distId = distRecord?.id;
      let attemptedDelivery = false;
      let deliveredSuccessfully = false;

      // Webhook delivery
      if (pp.webhook_url) {
        attemptedDelivery = true;
        try {
          const webhookLeadPayload = filterWebhookLeadPayload(leadPayload as Record<string, unknown>, (pp as any).webhook_config);
          const res = await fetch(pp.webhook_url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lead: webhookLeadPayload }),
          });
          if (res.ok) deliveredSuccessfully = true;
          if (!res.ok) {
            await reportAppError(supabase, {
              context: {
                distribution_id: distId ?? null,
                lead_id,
                partner_id: pp.partner_id,
                response_status: res.status,
                target_url: pp.webhook_url,
              },
              functionName: "distribute-lead",
              request: req,
              severity: "error",
              source: "delivery",
              tags: { channel: "webhook" },
              title: "Webhook delivery gaf geen successtatus",
            });
          }
          if (distId) {
            await insertDeliveryLog(supabase, {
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
          await reportAppError(supabase, {
            context: {
              distribution_id: distId ?? null,
              lead_id,
              partner_id: pp.partner_id,
              target_url: pp.webhook_url,
            },
            error: e,
            functionName: "distribute-lead",
            request: req,
            severity: "error",
            source: "delivery",
            tags: { channel: "webhook" },
            title: "Webhook delivery crashte",
          });
          if (distId) {
            await insertDeliveryLog(supabase, {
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
          const fromEmail = Deno.env.get("MAIL_FROM_EMAIL") || Deno.env.get("RESEND_FROM_EMAIL") || "onboarding@resend.dev";
          const fromName = Deno.env.get("MAIL_FROM_NAME") || "VastgoedMatch OS";
          const preview = buildLeadEmailPreview({
            emailTemplateConfig: (pp as any).email_template_config,
            fromEmail,
            fromName,
            lead: leadPayload as Record<string, unknown>,
            to: deliveryEmail,
          });
          const emailUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/send-lead-email`;
          const res = await fetch(emailUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            },
            body: JSON.stringify({
              to: deliveryEmail,
              lead: leadPayload,
              email_template_config: (pp as any).email_template_config,
            }),
          });
          const result = await res.json().catch(() => ({}));
          if (res.ok) deliveredSuccessfully = true;
          if (!res.ok) {
            await reportAppError(supabase, {
              context: {
                delivery_email: deliveryEmail,
                distribution_id: distId ?? null,
                lead_id,
                partner_id: pp.partner_id,
                send_lead_email_result: result,
                status_code: res.status,
              },
              functionName: "distribute-lead",
              request: req,
              severity: "error",
              source: "delivery",
              tags: { channel: "email" },
              title: "Leadmail delivery gaf geen successtatus",
            });
          }
          if (distId) {
            await insertDeliveryLog(supabase, {
              distribution_id: distId,
              channel: "email",
              status: res.ok ? "success" : "failed",
              status_code: res.status,
              error_message: res.ok ? null : JSON.stringify(result),
              response_body: res.ok ? JSON.stringify({ ...(typeof result === "object" && result ? result : {}), preview }) : null,
              target_url: deliveryEmail,
            });
          }
        } catch (e) {
          console.error(`Email delivery failed for partner ${pp.partner_id}:`, e);
          await reportAppError(supabase, {
            context: {
              delivery_email: deliveryEmail,
              distribution_id: distId ?? null,
              lead_id,
              partner_id: pp.partner_id,
            },
            error: e,
            functionName: "distribute-lead",
            request: req,
            severity: "error",
            source: "delivery",
            tags: { channel: "email" },
            title: "Leadmail delivery crashte",
          });
          if (distId) {
            await insertDeliveryLog(supabase, {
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
          const { accessToken, config } = await getTeamleaderAccessToken(
            supabase,
            pp.partner_id,
            (pp.partners as any)?.teamleader_connection_config,
            (pp as any).teamleader_config,
          );
          const requestPreview = buildTeamleaderRequestPreview({
            config,
            lead: leadPayload,
            partnerName: (pp.partners as any)?.name ?? pp.partner_id,
          });
          const delivery = await deliverLeadToTeamleader({
            accessToken,
            config,
            lead: leadPayload,
            partnerName: (pp.partners as any)?.name ?? pp.partner_id,
          });
          deliveredSuccessfully = true;

          if (distId) {
            await insertDeliveryLog(supabase, {
              distribution_id: distId,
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
          }
        } catch (e) {
          console.error(`Teamleader delivery failed for partner ${pp.partner_id}:`, e);
          await reportAppError(supabase, {
            context: {
              distribution_id: distId ?? null,
              lead_id,
              partner_id: pp.partner_id,
            },
            error: e,
            functionName: "distribute-lead",
            request: req,
            severity: "error",
            source: "delivery",
            tags: { channel: "teamleader" },
            title: "Teamleader delivery crashte",
          });
          if (distId) {
            await insertDeliveryLog(supabase, {
              distribution_id: distId,
              channel: "teamleader",
              status: "failed",
              response_body: JSON.stringify({
                request_preview: buildTeamleaderRequestPreview({
                  config: mergeTeamleaderConfigs(
                    resolveTeamleaderConnectionConfig((pp.partners as any)?.teamleader_connection_config, (pp as any).teamleader_config),
                    parseTeamleaderConfig((pp as any).teamleader_config),
                  ),
                  lead: leadPayload,
                  partnerName: (pp.partners as any)?.name ?? pp.partner_id,
                }),
              }),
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
          .eq("id", distId)
          .eq("app_namespace", APP_RECORD_NAMESPACE);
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
    await reportAppError(supabase, {
      error: e,
      functionName: "distribute-lead",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "distribute-lead crashte onverwacht",
    });
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
