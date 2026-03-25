import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { applyLeadQualityOverride, previewPhoneScreening, screenLeadQuality } from "../_shared/lead-quality.ts";
import { reportAppError } from "../_shared/error-monitoring.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function getBearerToken(req: Request) {
  const authHeader = req.headers.get("authorization") ?? req.headers.get("Authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return null;
  }

  return authHeader.slice(7).trim() || null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 405,
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => null);
    const leadId = typeof body?.lead_id === "string" ? body.lead_id : null;
    const phone = typeof body?.phone === "string" ? body.phone : null;
    const action = typeof body?.action === "string" ? body.action : "screen";
    const triggeredBy = typeof body?.triggered_by === "string" ? body.triggered_by : null;
    const note = typeof body?.note === "string" ? body.note.trim() : null;

    if (action === "test_phone") {
      if (!phone || phone.trim().length === 0) {
        return new Response(JSON.stringify({ error: "phone is required" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }

      const screening = await previewPhoneScreening(phone);
      return new Response(JSON.stringify({ entered_phone: phone, screening, success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const accessToken = getBearerToken(req);
    if (!accessToken) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    const actorId = triggeredBy ?? authData.user.id;

    if (!leadId) {
      return new Response(JSON.stringify({ error: "lead_id is required" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    if (action === "approve" || action === "block") {
      const lead = await applyLeadQualityOverride({
        approved: action === "approve",
        leadId,
        note,
        supabase,
        triggeredBy: actorId,
      });

      return new Response(JSON.stringify({ lead, success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const result = await screenLeadQuality({
      leadId,
      supabase,
      triggerSource: "manual",
      triggeredBy: actorId,
    });

    return new Response(JSON.stringify({ success: true, ...result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("screen-lead-quality error:", error);
    await reportAppError(supabase, {
      error,
      functionName: "screen-lead-quality",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "screen-lead-quality crashte onverwacht",
    });

    return new Response(JSON.stringify({ error: "Internal error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
