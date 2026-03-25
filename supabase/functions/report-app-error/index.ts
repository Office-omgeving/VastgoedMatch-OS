import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportAppError } from "../_shared/error-monitoring.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));

    const eventId = await reportAppError(supabase, {
      context: typeof body?.context === "object" && body?.context !== null ? body.context as Record<string, unknown> : {},
      error: body?.error,
      functionName: typeof body?.function_name === "string" ? body.function_name : "report-app-error",
      request: req,
      severity: body?.severity === "warning" ? "warning" : "error",
      source: body?.source === "frontend" ? "frontend" : "frontend",
      tags: typeof body?.tags === "object" && body?.tags !== null ? body.tags as Record<string, string> : {},
      title: typeof body?.title === "string" && body.title.trim().length > 0 ? body.title.trim() : "Frontend app error",
    });

    return jsonResponse({ success: true, event_id: eventId });
  } catch (error) {
    console.error("report-app-error error:", error);
    return jsonResponse({ error: "Internal error" }, 500);
  }
});
