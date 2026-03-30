import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportAppError } from "../_shared/error-monitoring.ts";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "../../../src/lib/supabase-namespace.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-crm-api-key, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const apiKey = req.headers.get("x-crm-api-key");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "x-crm-api-key header is verplicht" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Validate API key and get partner
    const { data: partner, error: partnerError } = await supabase
      .from("partners")
      .select("id, name")
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .eq("crm_api_key", apiKey)
      .single();

    if (partnerError || !partner) {
      return new Response(
        JSON.stringify({ error: "Ongeldige API key" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const { email, phone, status, reason } = body as {
      email?: string;
      phone?: string;
      status?: string;
      reason?: string;
    };

    if (!email && !phone) {
      return new Response(
        JSON.stringify({ error: "email of phone is verplicht" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (status !== "lost") {
      return new Response(
        JSON.stringify({ error: "Alleen status 'lost' wordt ondersteund" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Find matching leads
    let query = supabase.from("leads").select("id").eq("app_namespace", APP_RECORD_NAMESPACE);
    if (email) {
      query = query.eq("email", email.trim().toLowerCase());
    } else if (phone) {
      query = query.eq("phone", phone.trim());
    }

    const { data: leads, error: leadError } = await query;
    if (leadError) throw leadError;

    if (!leads?.length) {
      return new Response(
        JSON.stringify({ error: "Geen lead gevonden", matched: 0 }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const leadIds = leads.map((l) => l.id);

    // Find distributions for THIS partner only
    const { data: distributions, error: distError } = await supabase
      .from("distributions")
      .select("id, partner_id, lead_id")
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .in("lead_id", leadIds)
      .eq("partner_id", partner.id);
    if (distError) throw distError;

    if (!distributions?.length) {
      return new Response(
        JSON.stringify({ error: "Geen distributies gevonden voor deze partner", matched: 0 }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check existing credit requests
    const distIds = distributions.map((d) => d.id);
    const { data: existingCredits } = await supabase
      .from("credit_requests")
      .select("distribution_id")
      .eq("app_namespace", APP_RECORD_NAMESPACE)
      .in("distribution_id", distIds);

    const existingSet = new Set(existingCredits?.map((c) => c.distribution_id) ?? []);
    const eligibleDists = distributions.filter((d) => !existingSet.has(d.id));

    if (!eligibleDists.length) {
      return new Response(
        JSON.stringify({ message: "Alle distributies hebben al een creditering", matched: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const reasonMap: Record<string, string> = {
      lost: "geen_koopintentie",
      no_interest: "geen_koopintentie",
      duplicate: "dubbele_lead",
      unreachable: "niet_aan_lijn_gekregen",
      long_term: "project_meer_dan_1_jaar",
    };
    const creditReason = reasonMap[reason ?? "lost"] ?? "geen_koopintentie";

    const inserts = eligibleDists.map((d) => withAppNamespace({
      distribution_id: d.id,
      partner_id: d.partner_id,
      reason: creditReason,
      notes: `Automatisch via CRM webhook (${partner.name})`,
    }));

    const { data: created, error: insertError } = await supabase
      .from("credit_requests")
      .insert(inserts)
      .select("id, status");
    if (insertError) throw insertError;

    return new Response(
      JSON.stringify({
        message: "Crediteringen aangemaakt",
        partner: partner.name,
        created: created?.length ?? 0,
        credit_requests: created,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("crm-lead-lost error:", err);
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    await reportAppError(supabase, {
      error: err,
      functionName: "crm-lead-lost",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "crm-lead-lost crashte onverwacht",
    });
    return new Response(
      JSON.stringify({ error: err.message ?? "Onbekende fout" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
