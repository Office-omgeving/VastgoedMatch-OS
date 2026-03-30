import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reportAppError } from "../_shared/error-monitoring.ts";
import { parseTeamleaderConfig, resolveTeamleaderConnectionConfig } from "../_shared/teamleader.ts";
import { APP_RECORD_NAMESPACE } from "../../../src/lib/supabase-namespace.ts";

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

function resolveOnboardingUrl(req: Request, token: string) {
  const origin = req.headers.get("origin")?.trim();
  const baseUrl = origin && /^https?:\/\//i.test(origin) ? origin : "https://portaal.testaannemer.be";
  return `${baseUrl.replace(/\/$/, "")}/partner-onboarding/${token}`;
}

function decodeJwtPayload(token: string) {
  const parts = token.split(".");
  if (parts.length < 2) return null;

  try {
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

type PartnerRow = {
  id: string;
  name: string;
  user_id: string | null;
  teamleader_connection_config?: unknown;
};

type PartnerProductRow = {
  teamleader_config: unknown;
};

type PartnerOnboardingLinkRow = {
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  token: string;
};

function isLinkActive(link: PartnerOnboardingLinkRow | null) {
  if (!link) return false;
  return !link.revoked_at;
}

function describeFollowUpStatus({
  connectedAt,
  latestLink,
}: {
  connectedAt: string | null;
  latestLink: PartnerOnboardingLinkRow | null;
}) {
  if (connectedAt && latestLink && new Date(connectedAt).getTime() >= new Date(latestLink.created_at).getTime()) {
    return {
      code: "connected_after_link",
      description: "De partner heeft Teamleader gekoppeld nadat de laatste onboardinglink werd gemaakt.",
      label: "Gekoppeld na link",
    };
  }

  if (connectedAt && latestLink) {
    return {
      code: "already_connected",
      description: "Er is al een Teamleader-koppeling actief, maar die is ouder dan de laatst gemaakte onboardinglink.",
      label: "Al gekoppeld",
    };
  }

  if (connectedAt) {
    return {
      code: "connected",
      description: "De partner heeft al een actieve Teamleader-koppeling.",
      label: "Gekoppeld",
    };
  }

  if (latestLink && isLinkActive(latestLink)) {
    return {
      code: "waiting_for_customer",
      description: "Er staat een actieve onboardinglink klaar die je veilig kunt doorsturen, maar de partner heeft Teamleader nog niet gekoppeld.",
      label: "Wacht op klant",
    };
  }

  if (latestLink?.revoked_at) {
    return {
      code: "link_replaced",
      description: "De laatst zichtbare onboardinglink is intussen vervangen door een nieuwere link.",
      label: "Link vervangen",
    };
  }

  return {
    code: "not_started",
    description: "Er werd nog geen onboardinglink gemaakt en Teamleader is nog niet gekoppeld.",
    label: "Nog niet gestart",
  };
}

async function getPartner(
  supabaseAdmin: ReturnType<typeof createClient>,
  partnerId: string,
) {
  const { data: partner, error: partnerError } = await supabaseAdmin
    .from("partners")
    .select("id, name, user_id, teamleader_connection_config")
    .eq("id", partnerId)
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .single();

  if (partnerError || !partner) {
    return null;
  }

  return partner as PartnerRow;
}

async function getPartnerProducts(
  supabaseAdmin: ReturnType<typeof createClient>,
  partnerId: string,
) {
  const { data, error } = await supabaseAdmin
    .from("partner_products")
    .select("teamleader_config")
    .eq("partner_id", partnerId)
    .order("product");

  if (error) throw error;
  return (data ?? []) as PartnerProductRow[];
}

async function getLatestOnboardingLink(
  supabaseAdmin: ReturnType<typeof createClient>,
  partnerId: string,
) {
  const { data, error } = await supabaseAdmin
    .from("partner_onboarding_links")
    .select("token, created_at, expires_at, revoked_at")
    .eq("partner_id", partnerId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return (data as PartnerOnboardingLinkRow | null) ?? null;
}

function buildStatusPayload(req: Request, partner: PartnerRow, products: PartnerProductRow[], latestLink: PartnerOnboardingLinkRow | null) {
  const connectionConfig = resolveTeamleaderConnectionConfig(
    partner.teamleader_connection_config,
    products[0]?.teamleader_config,
  );
  const parsedConfig = parseTeamleaderConfig(connectionConfig);
  const followUp = describeFollowUpStatus({
    connectedAt: parsedConfig.connected_at ?? null,
    latestLink,
  });

  return {
    latest_link: latestLink
      ? {
          created_at: latestLink.created_at,
          expires_at: latestLink.expires_at,
          is_active: isLinkActive(latestLink),
          onboarding_link: isLinkActive(latestLink) ? resolveOnboardingUrl(req, latestLink.token) : null,
          revoked_at: latestLink.revoked_at,
        }
      : null,
    partner_name: partner.name,
    follow_up_status: followUp.code,
    follow_up_label: followUp.label,
    follow_up_description: followUp.description,
    teamleader: {
      account_email: parsedConfig.account_email ?? null,
      account_name: parsedConfig.account_name ?? null,
      connected_at: parsedConfig.connected_at ?? null,
      has_credentials: Boolean(parsedConfig.client_id && parsedConfig.client_secret),
      has_token: Boolean(parsedConfig.access_token),
      health_status: parsedConfig.health_status ?? null,
      last_token_error: parsedConfig.last_token_error ?? null,
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const bearerToken = authHeader.replace("Bearer ", "");
    const decodedPayload = decodeJwtPayload(bearerToken);

    if (decodedPayload?.role === "service_role") {
    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "generate";
    const partnerId = typeof body?.partner_id === "string" ? body.partner_id : "";

    if (!partnerId) {
      return jsonResponse({ error: "partner_id is verplicht" }, 400);
    }

      const partner = await getPartner(supabaseAdmin, partnerId);

      if (!partner) {
        return jsonResponse({ error: "Partner niet gevonden" }, 404);
      }

      if (action === "status") {
        const products = await getPartnerProducts(supabaseAdmin, partnerId);
        const latestLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);
        return jsonResponse(buildStatusPayload(req, partner, products, latestLink));
      }

      const existingLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);
      if (existingLink && isLinkActive(existingLink)) {
        const products = await getPartnerProducts(supabaseAdmin, partnerId);
        const latestLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);

        return jsonResponse({
          onboarding_link: resolveOnboardingUrl(req, existingLink.token),
          partner_name: partner.name,
          token: existingLink.token,
          status: buildStatusPayload(req, partner, products, latestLink),
        });
      }

      const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      const { error: insertError } = await supabaseAdmin
        .from("partner_onboarding_links")
        .insert({
          expires_at: "2100-01-01T00:00:00.000Z",
          partner_id: partnerId,
          token,
        });

      if (insertError) {
        return jsonResponse({ error: insertError.message }, 500);
      }

      const products = await getPartnerProducts(supabaseAdmin, partnerId);
      const latestLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);

      return jsonResponse({
        onboarding_link: resolveOnboardingUrl(req, token),
        partner_name: partner.name,
        token,
        status: buildStatusPayload(req, partner, products, latestLink),
      });
    }

    const { data: claims, error: claimsError } = await supabaseUser.auth.getClaims(
      bearerToken,
    );

    if (claimsError || !claims?.claims?.sub) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "generate";
    const partnerId = typeof body?.partner_id === "string" ? body.partner_id : "";

    if (!partnerId) {
      return jsonResponse({ error: "partner_id is verplicht" }, 400);
    }

    const partner = await getPartner(supabaseAdmin, partnerId);

    if (!partner) {
      return jsonResponse({ error: "Partner niet gevonden" }, 404);
    }

    const { data: isAdmin } = await supabaseAdmin.rpc("is_admin", { _user_id: claims.claims.sub });
    const isLinkedPartnerUser = partner.user_id === claims.claims.sub;

    if (!isAdmin && !isLinkedPartnerUser) {
      return jsonResponse({ error: "Forbidden" }, 403);
    }

    if (action === "status") {
      const products = await getPartnerProducts(supabaseAdmin, partnerId);
      const latestLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);
      return jsonResponse(buildStatusPayload(req, partner, products, latestLink));
    }

    const existingLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);
    if (existingLink && isLinkActive(existingLink)) {
      const products = await getPartnerProducts(supabaseAdmin, partnerId);
      const latestLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);

      return jsonResponse({
        onboarding_link: resolveOnboardingUrl(req, existingLink.token),
        partner_name: partner.name,
        token: existingLink.token,
        status: buildStatusPayload(req, partner, products, latestLink),
      });
    }

    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const { error: insertError } = await supabaseAdmin
      .from("partner_onboarding_links")
      .insert({
        created_by: claims.claims.sub,
        expires_at: "2100-01-01T00:00:00.000Z",
        partner_id: partnerId,
        token,
      });

    if (insertError) {
      return jsonResponse({ error: insertError.message }, 500);
    }

    const products = await getPartnerProducts(supabaseAdmin, partnerId);
    const latestLink = await getLatestOnboardingLink(supabaseAdmin, partnerId);

    return jsonResponse({
      onboarding_link: resolveOnboardingUrl(req, token),
      partner_name: partner.name,
      token,
      status: buildStatusPayload(req, partner, products, latestLink),
    });
  } catch (error) {
    await reportAppError(supabaseAdmin, {
      error,
      functionName: "generate-partner-onboarding-link",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "generate-partner-onboarding-link crashte onverwacht",
    });

    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
