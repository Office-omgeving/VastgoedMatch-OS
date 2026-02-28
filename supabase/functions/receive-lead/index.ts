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

  // Validate API key from header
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

    // Validate required fields
    const { name, postcode, product, email, phone, campaign_source, housing_data, max_distributions } = body;

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return new Response(JSON.stringify({ error: "Field 'name' is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!postcode || typeof postcode !== "string" || postcode.trim().length < 4) {
      return new Response(JSON.stringify({ error: "Field 'postcode' is required (min 4 chars)" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!product || !VALID_PRODUCTS.includes(product)) {
      return new Response(
        JSON.stringify({ error: `Field 'product' must be one of: ${VALID_PRODUCTS.join(", ")}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Duplicate detection: same email+postcode+product or same phone+postcode+product within 24h
    if (email || phone) {
      let duplicateQuery = supabase
        .from("leads")
        .select("id")
        .eq("postcode", postcode.trim())
        .eq("product", product)
        .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

      if (email) {
        duplicateQuery = duplicateQuery.eq("email", email.trim().toLowerCase());
      } else if (phone) {
        duplicateQuery = duplicateQuery.eq("phone", phone.trim());
      }

      const { data: dupes } = await duplicateQuery.limit(1);
      if (dupes && dupes.length > 0) {
        return new Response(
          JSON.stringify({ error: "Duplicate lead detected", existing_lead_id: dupes[0].id }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Insert lead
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
    }).select("id, name, postcode, product, status, created_at").single();

    if (error) {
      console.error("Insert error:", error);
      return new Response(JSON.stringify({ error: "Failed to create lead" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, lead }), {
      status: 201,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Parse error:", e);
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
