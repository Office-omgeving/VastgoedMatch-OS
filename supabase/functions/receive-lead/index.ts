import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const VALID_PRODUCTS = [
  "thuisbatterijen_zonnepanelen",
  "gevelwerken",
  "dakwerken",
  "ramen_en_deuren",
  "vochtbestrijding",
  "vastgoed",
];

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "tempmail.com", "throwaway.email",
  "yopmail.com", "sharklasers.com", "guerrillamailblock.com", "grr.la",
  "dispostable.com", "trashmail.com", "10minutemail.com", "temp-mail.org",
  "fakeinbox.com", "mailnesia.com", "maildrop.cc", "discard.email",
]);

function normalizePhone(phone: string): string {
  let p = phone.replace(/[\s\-\(\)\.]/g, "");
  if (p.startsWith("+32")) p = "0" + p.slice(3);
  if (p.startsWith("0032")) p = "0" + p.slice(4);
  if (p.startsWith("+31")) p = "0" + p.slice(3);
  if (p.startsWith("0031")) p = "0" + p.slice(4);
  return p;
}

function validatePhone(phone: string | null | undefined): string | null {
  if (!phone || phone.trim() === "") return null;
  const normalized = normalizePhone(phone);
  if (!/^0\d+$/.test(normalized)) return "Ongeldig telefoonnummer: moet beginnen met 0 of landcode (+31/+32)";
  if (normalized.startsWith("04") && normalized.length === 10) return null;
  if (/^0[2-9]/.test(normalized) && !normalized.startsWith("04") && (normalized.length === 9 || normalized.length === 10)) return null;
  if (normalized.startsWith("06") && normalized.length === 10) return null;
  if (/^0[1-9]\d/.test(normalized) && normalized.length === 10) return null;
  return `Ongeldig telefoonnummer: geen geldig BE/NL nummer`;
}

function validateEmail(email: string | null | undefined): string | null {
  if (!email || email.trim() === "") return null;
  const trimmed = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return "Ongeldig e-mailadres formaat";
  const domain = trimmed.split("@")[1];
  if (DISPOSABLE_DOMAINS.has(domain)) return `Wegwerp e-mailadres niet toegestaan (${domain})`;
  return null;
}

function validatePostcode(postcode: string | null | undefined): string | null {
  if (!postcode || postcode.trim() === "") return "Postcode is verplicht";
  const trimmed = postcode.trim().toUpperCase().replace(/\s/g, "");
  if (/^\d{4}$/.test(trimmed)) {
    const num = parseInt(trimmed);
    if (num >= 1000 && num <= 9999) return null;
    return "Ongeldige Belgische postcode (1000-9999)";
  }
  if (/^\d{4}[A-Z]{2}$/.test(trimmed)) {
    const num = parseInt(trimmed.slice(0, 4));
    if (num >= 1000 && num <= 9999) return null;
    return "Ongeldige Nederlandse postcode";
  }
  return "Ongeldige postcode: gebruik BE (1234) of NL (1234AB) formaat";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const apiKey = req.headers.get("x-api-key");
  const expectedKey = Deno.env.get("WEBHOOK_API_KEY");

  if (expectedKey && apiKey !== expectedKey) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const { name, postcode, product, email, phone, campaign_source, housing_data, max_distributions,
            consent_given, consent_source, consent_text, consent_ip: bodyConsentIp, legal_basis } = body;

    // Extract IP for consent proof
    const clientIp = bodyConsentIp || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("cf-connecting-ip") || null;


    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return new Response(JSON.stringify({ error: "Field 'name' is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!product || !VALID_PRODUCTS.includes(product)) {
      return new Response(
        JSON.stringify({ error: `Field 'product' must be one of: ${VALID_PRODUCTS.join(", ")}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate lead fields
    const validationErrors: string[] = [];
    const phoneError = validatePhone(phone);
    if (phoneError) validationErrors.push(phoneError);
    const emailError = validateEmail(email);
    if (emailError) validationErrors.push(emailError);
    const postcodeError = validatePostcode(postcode);
    if (postcodeError) validationErrors.push(postcodeError);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // If validation fails, insert as rejected with reasons
    if (validationErrors.length > 0) {
      const { data: rejectedLead, error } = await supabase.from("leads").insert({
        name: name.trim(),
        postcode: postcode?.trim() || "0000",
        product,
        email: email?.trim().toLowerCase() || null,
        phone: phone?.trim() || null,
        campaign_source: campaign_source || null,
        housing_data: { ...(housing_data || {}), validation_errors: validationErrors },
        max_distributions: max_distributions ?? 3,
        status: "rejected",
        consent_given: !!consent_given,
        consent_source: consent_source || null,
        consent_text: consent_text || null,
        consent_at: consent_given ? new Date().toISOString() : null,
        consent_ip: clientIp,
        legal_basis: legal_basis || "explicit_consent",
      }).select("id, name, status").single();

      if (error) {
        console.error("Insert error:", error);
        return new Response(JSON.stringify({ error: "Failed to create lead" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({
          success: false,
          lead: rejectedLead,
          validation_errors: validationErrors,
          message: "Lead rejected due to validation errors",
        }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Enhanced duplicate detection: 48h window, fuzzy phone matching
    const dupeWindow = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

    if (email || phone) {
      if (email) {
        const { data: emailDupes } = await supabase
          .from("leads")
          .select("id")
          .eq("email", email.trim().toLowerCase())
          .eq("postcode", postcode.trim())
          .eq("product", product)
          .gte("created_at", dupeWindow)
          .limit(1);

        if (emailDupes && emailDupes.length > 0) {
          return new Response(
            JSON.stringify({ error: "Duplicate lead detected (email)", existing_lead_id: emailDupes[0].id }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      if (phone) {
        const normalizedPhone = normalizePhone(phone);
        const { data: phoneCandidates } = await supabase
          .from("leads")
          .select("id, phone")
          .eq("postcode", postcode.trim())
          .eq("product", product)
          .not("phone", "is", null)
          .gte("created_at", dupeWindow);

        const phoneDupe = phoneCandidates?.find(
          (l) => l.phone && normalizePhone(l.phone) === normalizedPhone
        );

        if (phoneDupe) {
          return new Response(
            JSON.stringify({ error: "Duplicate lead detected (phone)", existing_lead_id: phoneDupe.id }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
    }

    // Insert valid lead
    const { data: lead, error } = await supabase.from("leads").insert({
      name: name.trim(),
      postcode: postcode.trim(),
      product,
      email: email?.trim().toLowerCase() || null,
      phone: phone?.trim() || null,
      campaign_source: campaign_source || null,
      housing_data: housing_data || null,
      max_distributions: max_distributions ?? 3,
      status: "new",
      consent_given: !!consent_given,
      consent_source: consent_source || null,
      consent_text: consent_text || null,
      consent_at: consent_given ? new Date().toISOString() : null,
      consent_ip: clientIp,
      legal_basis: legal_basis || "explicit_consent",
    }).select("id, name, postcode, product, status, created_at").single();

    if (error) {
      console.error("Insert error:", error);
      return new Response(JSON.stringify({ error: "Failed to create lead" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Auto-distribute the lead
    let distribution = null;
    try {
      const distributeUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/distribute-lead`;
      const distRes = await fetch(distributeUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({ lead_id: lead.id }),
      });
      distribution = await distRes.json().catch(() => null);
    } catch (e) {
      console.error("Auto-distribute failed:", e);
    }

    return new Response(JSON.stringify({ success: true, lead, distribution }), {
      status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Parse error:", e);
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
