import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import puppeteer from "npm:puppeteer-core@24.8.0";

import { extractLeadAddress } from "../../../src/lib/lead-address.ts";
import {
  buildScreeningEvidencePaths,
  SCREENING_EVIDENCE_BUCKET,
} from "../../../src/lib/screening-evidence.ts";
import { APP_DATABASE_SCHEMA } from "../../../src/lib/supabase-namespace.ts";
import { reportAppError } from "../_shared/error-monitoring.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-app-namespace, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_MATCHES_PER_BATCH = 10;
const DEFAULT_BROWSERLESS_ENDPOINT = "wss://production-sfo.browserless.io?token=";
const PAGE_TIMEOUT_MS = 45_000;

type JsonRecord = Record<string, unknown>;

type MatchRow = {
  evidence_capture_error: string | null;
  evidence_capture_status: string;
  evidence_captured_at: string | null;
  evidence_focus_path: string | null;
  evidence_full_page_path: string | null;
  id: string;
  lead_id: string;
  matched_url: string;
  partner_id: string;
  run_id: string;
};

type LeadRow = {
  housing_data: unknown;
  id: string;
  postcode: string | null;
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

function extractAuthorizationToken(req: Request) {
  const auth = req.headers.get("authorization") ?? req.headers.get("Authorization");
  if (!auth) return null;
  const [scheme, token] = auth.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token.trim() : null;
}

function decodeJwtPayload(token: string): JsonRecord | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4 || 4)) % 4);
    const decoded = atob(padded);
    return JSON.parse(decoded) as JsonRecord;
  } catch {
    return null;
  }
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Onbekende fout";
}

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function authorizeRequest(supabase: ReturnType<typeof createClient>, req: Request) {
  const accessToken = extractAuthorizationToken(req);
  if (!accessToken) return { ok: false as const, reason: "Geen bearer token" };

  const decodedPayload = decodeJwtPayload(accessToken);
  if (decodedPayload?.role === "service_role") {
    return { ok: true as const, mode: "service" as const };
  }

  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return { ok: false as const, reason: "Niet ingelogd" };
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin", { _user_id: authData.user.id });
  if (adminError || !isAdmin) {
    return { ok: false as const, reason: "Niet gemachtigd" };
  }

  return { ok: true as const, mode: "admin" as const, userId: authData.user.id };
}

async function fetchMatches(
  supabase: ReturnType<typeof createClient>,
  matchIds: string[],
) {
  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_screening_matches")
    .select("id, run_id, partner_id, lead_id, matched_url, evidence_capture_status, evidence_full_page_path, evidence_focus_path, evidence_captured_at, evidence_capture_error")
    .in("id", matchIds);

  if (error) throw error;
  return (data ?? []) as MatchRow[];
}

async function fetchLeadMap(
  supabase: ReturnType<typeof createClient>,
  leadIds: string[],
) {
  if (leadIds.length === 0) return new Map<string, LeadRow>();

  const { data, error } = await supabase
    .from("leads")
    .select("id, postcode, housing_data")
    .in("id", leadIds);

  if (error) throw error;

  return new Map((data ?? []).map((lead) => [lead.id, lead as LeadRow]));
}

async function updateMatchEvidenceState(
  supabase: ReturnType<typeof createClient>,
  matchId: string,
  payload: Partial<{
    evidence_capture_error: string | null;
    evidence_capture_status: string;
    evidence_captured_at: string | null;
    evidence_focus_path: string | null;
    evidence_full_page_path: string | null;
  }>,
) {
  const { error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_screening_matches")
    .update(payload)
    .eq("id", matchId);

  if (error) throw error;
}

async function uploadEvidence(
  supabase: ReturnType<typeof createClient>,
  path: string,
  data: Uint8Array,
) {
  const { error } = await supabase.storage
    .from(SCREENING_EVIDENCE_BUCKET)
    .upload(path, data, {
      contentType: "image/png",
      upsert: true,
    });

  if (error) throw error;
}

async function connectBrowserless() {
  const token = Deno.env.get("VASTGOEDMATCH_BROWSERLESS_TOKEN")?.trim();
  if (!token) {
    throw new Error("VASTGOEDMATCH_BROWSERLESS_TOKEN ontbreekt");
  }

  const endpointPrefix = Deno.env.get("VASTGOEDMATCH_BROWSERLESS_ENDPOINT")?.trim() || DEFAULT_BROWSERLESS_ENDPOINT;
  const browserWSEndpoint = endpointPrefix.includes("?token=")
    ? `${endpointPrefix}${token}`
    : `${endpointPrefix}${endpointPrefix.includes("?") ? "&" : "?"}token=${token}`;

  return await puppeteer.connect({ browserWSEndpoint });
}

async function findFocusClip(page: puppeteer.Page, searchTerms: string[]) {
  const normalizedTerms = searchTerms.map((term) => normalizeText(term)).filter(Boolean);
  if (normalizedTerms.length === 0) return null;

  return await page.evaluate((terms) => {
    const normalize = (value: string) =>
      value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const isVisible = (element: HTMLElement) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };

    let best: { left: number; top: number; width: number; height: number; score: number } | null = null;

    for (const candidate of Array.from(document.body.querySelectorAll("*"))) {
      if (!(candidate instanceof HTMLElement) || !isVisible(candidate)) continue;

      const text = normalize(candidate.innerText || candidate.textContent || "");
      if (!text) continue;
      if (!terms.some((term) => text.includes(term))) continue;

      const rect = candidate.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      const left = rect.left + window.scrollX;
      const width = rect.width;
      const height = rect.height;
      const score = text.length;

      if (!best || score < best.score) {
        best = { height, left, score, top, width };
      }
    }

    if (!best) return null;

    return {
      height: Math.max(best.height + 80, 180),
      left: Math.max(best.left - 40, 0),
      top: Math.max(best.top - 40, 0),
      width: Math.max(best.width + 80, 320),
    };
  }, normalizedTerms);
}

async function captureEvidenceForMatch(params: {
  browser: puppeteer.Browser;
  lead: LeadRow | null;
  match: MatchRow;
  supabase: ReturnType<typeof createClient>;
}) {
  const { browser, lead, match, supabase } = params;
  const page = await browser.newPage();

  try {
    await updateMatchEvidenceState(supabase, match.id, {
      evidence_capture_error: null,
      evidence_capture_status: "capturing",
    });

    await page.setViewport({ width: 1440, height: 1800, deviceScaleFactor: 1 });
    page.setDefaultNavigationTimeout(PAGE_TIMEOUT_MS);
    page.setDefaultTimeout(PAGE_TIMEOUT_MS);

    await page.goto(match.matched_url, { waitUntil: "networkidle2" });

    const fullPageScreenshot = await page.screenshot({
      fullPage: true,
      type: "png",
    });

    const address = lead ? extractLeadAddress(lead) : null;
    const focusClip = address ? await findFocusClip(page, address.searchTerms) : null;
    const focusScreenshot = focusClip
      ? await page.screenshot({
        captureBeyondViewport: true,
        clip: focusClip,
        type: "png",
      })
      : null;

    const paths = buildScreeningEvidencePaths({
      matchId: match.id,
      partnerId: match.partner_id,
      runId: match.run_id,
    });

    await uploadEvidence(supabase, paths.fullPagePath, fullPageScreenshot);
    if (focusScreenshot) {
      await uploadEvidence(supabase, paths.focusPath, focusScreenshot);
    }

    await updateMatchEvidenceState(supabase, match.id, {
      evidence_capture_error: null,
      evidence_capture_status: "captured",
      evidence_captured_at: new Date().toISOString(),
      evidence_focus_path: focusScreenshot ? paths.focusPath : null,
      evidence_full_page_path: paths.fullPagePath,
    });

    return {
      focusPath: focusScreenshot ? paths.focusPath : null,
      fullPagePath: paths.fullPagePath,
      matchId: match.id,
      status: "captured",
    };
  } catch (error) {
    const message = getErrorMessage(error);

    await updateMatchEvidenceState(supabase, match.id, {
      evidence_capture_error: message,
      evidence_capture_status: "failed",
      evidence_captured_at: null,
    });

    throw error;
  } finally {
    await page.close().catch(() => undefined);
  }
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
    const auth = await authorizeRequest(supabase, req);
    if (!auth.ok) {
      return jsonResponse({ error: auth.reason }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "capture_matches";
    const matchIds = Array.isArray(body?.match_ids)
      ? body.match_ids.filter((value): value is string => typeof value === "string").slice(0, MAX_MATCHES_PER_BATCH)
      : [];
    const singleMatchId = typeof body?.match_id === "string" ? body.match_id : null;
    const requestedMatchIds = action === "capture_match" && singleMatchId
      ? [singleMatchId]
      : matchIds;

    if (requestedMatchIds.length === 0) {
      return jsonResponse({ error: "Geen match_ids opgegeven" }, 400);
    }

    const matches = await fetchMatches(supabase, requestedMatchIds);
    const leadMap = await fetchLeadMap(
      supabase,
      Array.from(new Set(matches.map((match) => match.lead_id))),
    );

    const browser = await connectBrowserless();
    const results: Array<{ matchId: string; status: string; error?: string | null }> = [];

    try {
      for (const match of matches) {
        try {
          const result = await captureEvidenceForMatch({
            browser,
            lead: leadMap.get(match.lead_id) ?? null,
            match,
            supabase,
          });
          results.push({ matchId: result.matchId, status: result.status });
        } catch (error) {
          results.push({
            error: getErrorMessage(error),
            matchId: match.id,
            status: "failed",
          });
        }
      }
    } finally {
      await browser.close().catch(() => undefined);
    }

    return jsonResponse({ results, success: true }, 200);
  } catch (error) {
    console.error("vastgoedmatch-capture-screening-proof error:", error);
    await reportAppError(supabase, {
      error,
      functionName: "vastgoedmatch-capture-screening-proof",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "Screening-bewijscaptures crashte onverwacht",
    });

    return jsonResponse({ error: "Internal error" }, 500);
  }
});
