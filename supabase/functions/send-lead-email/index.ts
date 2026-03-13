const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen & Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { to, lead } = await req.json();

    if (!to || !lead) {
      return new Response(JSON.stringify({ error: "to and lead are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("MAIL_FROM_EMAIL") || Deno.env.get("RESEND_FROM_EMAIL") || "onboarding@resend.dev";
    const fromName = Deno.env.get("MAIL_FROM_NAME") || "TestAannemer";
    if (!resendKey) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const productLabel = productLabels[lead.product] || lead.product;
    const housingData = lead.housing_data || {};

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333; border-bottom: 2px solid #22c55e; padding-bottom: 8px;">Nieuwe Lead Ontvangen</h2>
        <table style="width: 100%; border-collapse: collapse; margin-top: 16px;">
          <tr><td style="padding: 8px; font-weight: bold; color: #555; width: 140px;">Naam</td><td style="padding: 8px;">${lead.name}</td></tr>
          <tr style="background: #f9f9f9;"><td style="padding: 8px; font-weight: bold; color: #555;">E-mail</td><td style="padding: 8px;">${lead.email || "—"}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold; color: #555;">Telefoon</td><td style="padding: 8px;">${lead.phone || "—"}</td></tr>
          <tr style="background: #f9f9f9;"><td style="padding: 8px; font-weight: bold; color: #555;">Postcode</td><td style="padding: 8px;">${lead.postcode}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold; color: #555;">Sector</td><td style="padding: 8px;">${productLabel}</td></tr>
          <tr style="background: #f9f9f9;"><td style="padding: 8px; font-weight: bold; color: #555;">Bron</td><td style="padding: 8px;">${lead.campaign_source || "—"}</td></tr>
        </table>
        ${Object.keys(housingData).length > 0 ? `
          <h3 style="color: #555; margin-top: 20px;">Woninggegevens</h3>
          <table style="width: 100%; border-collapse: collapse;">
            ${Object.entries(housingData).map(([k, v]) => `<tr><td style="padding: 6px; font-weight: bold; color: #555; width: 140px;">${k}</td><td style="padding: 6px;">${v}</td></tr>`).join("")}
          </table>
        ` : ""}
        <p style="margin-top: 24px; font-size: 12px; color: #999;">Dit bericht is automatisch verzonden.</p>
      </div>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [to],
        subject: `Nieuwe lead: ${lead.name} — ${productLabel}`,
        html: htmlBody,
      }),
    });

    const result = await res.json();

    if (!res.ok) {
      console.error("Resend error:", result);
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
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
