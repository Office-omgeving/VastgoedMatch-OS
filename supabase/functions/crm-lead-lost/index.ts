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

  try {
    const body = await req.json();
    const { email, phone, status, reason } = body as {
      email?: string;
      phone?: string;
      status?: string;
      reason?: string;
    };

    // Validate input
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

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Find matching lead(s) by email or phone
    let query = supabase.from("leads").select("id");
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

    // Find distributions for these leads that don't already have a credit request
    const { data: distributions, error: distError } = await supabase
      .from("distributions")
      .select("id, partner_id, lead_id")
      .in("lead_id", leadIds);
    if (distError) throw distError;

    if (!distributions?.length) {
      return new Response(
        JSON.stringify({ error: "Geen distributies gevonden voor deze lead", matched: 0 }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check which distributions already have credit requests
    const distIds = distributions.map((d) => d.id);
    const { data: existingCredits } = await supabase
      .from("credit_requests")
      .select("distribution_id")
      .in("distribution_id", distIds);

    const existingSet = new Set(existingCredits?.map((c) => c.distribution_id) ?? []);
    const eligibleDists = distributions.filter((d) => !existingSet.has(d.id));

    if (!eligibleDists.length) {
      return new Response(
        JSON.stringify({ message: "Alle distributies hebben al een creditering", matched: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Map CRM reason to credit_reason enum, default to 'geen_koopintentie'
    const reasonMap: Record<string, string> = {
      lost: "geen_koopintentie",
      no_interest: "geen_koopintentie",
      duplicate: "dubbele_lead",
      unreachable: "niet_aan_lijn_gekregen",
      long_term: "project_meer_dan_1_jaar",
    };
    const creditReason = reasonMap[reason ?? "lost"] ?? "geen_koopintentie";

    // Create credit requests for all eligible distributions
    const inserts = eligibleDists.map((d) => ({
      distribution_id: d.id,
      partner_id: d.partner_id,
      reason: creditReason,
      notes: `Automatisch aangemaakt via CRM webhook (status: ${status})`,
    }));

    const { data: created, error: insertError } = await supabase
      .from("credit_requests")
      .insert(inserts)
      .select("id, status");
    if (insertError) throw insertError;

    return new Response(
      JSON.stringify({
        message: "Crediteringen aangemaakt",
        created: created?.length ?? 0,
        credit_requests: created,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("crm-lead-lost error:", err);
    return new Response(
      JSON.stringify({ error: err.message ?? "Onbekende fout" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
