import { buildLeadEmailPreview } from "../_shared/lead-email.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportAppError } from "../_shared/error-monitoring.ts";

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
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const { to, lead, email_template_config } = await req.json();

    if (!to || !lead) {
      return new Response(JSON.stringify({ error: "to and lead are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("MAIL_FROM_EMAIL") || Deno.env.get("RESEND_FROM_EMAIL") || "onboarding@resend.dev";
    const fromName = Deno.env.get("MAIL_FROM_NAME") || "VastgoedMatch OS";
    if (!resendKey) {
      await reportAppError(supabase, {
        context: { to },
        functionName: "send-lead-email",
        request: req,
        severity: "error",
        source: "edge-function",
        title: "RESEND_API_KEY ontbreekt voor leadmail",
      });
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const preview = buildLeadEmailPreview({
      emailTemplateConfig: email_template_config,
      fromEmail,
      fromName,
      lead,
      to,
    });

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: preview.from,
        to: preview.to,
        subject: preview.subject,
        html: preview.html,
      }),
    });

    const result = await res.json();

    if (!res.ok) {
      console.error("Resend error:", result);
      await reportAppError(supabase, {
        context: {
          resend_result: result,
          to,
        },
        functionName: "send-lead-email",
        request: req,
        severity: "error",
        source: "delivery",
        tags: { channel: "email" },
        title: "Leadmail verzenden via Resend mislukt",
      });
      return new Response(JSON.stringify({ error: "Email send failed", details: result }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, id: result.id }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Send lead email error:", e);
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    await reportAppError(supabase, {
      error: e,
      functionName: "send-lead-email",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "send-lead-email crashte onverwacht",
    });
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
