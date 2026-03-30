import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { extractLeadAddress, findLeadAddressMatch, normalizeAddressText, stripHtmlToText } from "../../../src/lib/lead-address.ts";
import { SCREENING_EVIDENCE_BUCKET } from "../../../src/lib/screening-evidence.ts";
import { APP_DATABASE_SCHEMA } from "../../../src/lib/supabase-namespace.ts";
import { reportAppError } from "../_shared/error-monitoring.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-app-namespace, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_FETCHED_PAGES = 40;
const MAX_FETCHED_SITEMAPS = 10;
const MAX_SCREENED_LEADS = 250;
const SCREENING_EVIDENCE_SIGNED_URL_TTL_SECONDS = 60 * 60;
const LISTING_KEYWORDS = ["te-koop", "immo", "vastgoed", "woning", "appartement", "huis", "aanbod", "property", "listing"];

type JsonRecord = Record<string, unknown>;

type ScreeningTarget = {
  id: string;
  is_active: boolean;
  label: string | null;
  last_run_at?: string | null;
  last_run_error?: string | null;
  last_run_status?: string | null;
  notes?: string | null;
  partner_id: string;
  partners: { name: string } | null;
  sitemap_url: string | null;
  updated_at?: string;
  website_url: string;
};

type ScreeningTargetRow = Omit<ScreeningTarget, "partners"> & {
  partners?: never;
};

type ScreeningRunRow = {
  completed_at: string | null;
  created_at: string;
  error_message: string | null;
  id: string;
  lead_count: number;
  match_count: number;
  partner_id: string;
  scanned_page_count: number;
  scanned_url_count: number;
  started_at: string;
  status: string;
  target_id: string;
  triggered_by: string | null;
};

type ScreeningMatchListRow = {
  created_at: string;
  id: string;
  lead_id: string;
  match_score: number;
  matched_address: string;
  matched_excerpt: string | null;
  matched_title: string | null;
  matched_url: string;
  partner_id: string;
  run_id: string;
  target_id: string;
};

type LeadCandidate = {
  created_at: string;
  id: string;
  name: string;
  postcode: string;
  housing_data: unknown;
};

type MatchRow = {
  evidence_capture_error?: string | null;
  evidence_capture_status?: string;
  evidence_captured_at?: string | null;
  evidence_focus_path?: string | null;
  evidence_full_page_path?: string | null;
  id?: string;
  lead_id: string;
  match_score: number;
  matched_address: string;
  matched_excerpt: string | null;
  matched_title: string | null;
  matched_url: string;
  partner_id: string;
  run_id: string;
  target_id: string;
};

function getString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractAuthorizationToken(req: Request) {
  const auth = req.headers.get("authorization") ?? req.headers.get("Authorization");
  if (!auth) return null;
  const [scheme, token] = auth.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token.trim() : null;
}

function parseLocEntries(xml: string) {
  return Array.from(xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi))
    .map((match) => match[1]?.trim())
    .filter((value): value is string => !!value);
}

function scheduleBackgroundTask(task: Promise<unknown>, label: string) {
  const runtime = (globalThis as typeof globalThis & {
    EdgeRuntime?: { waitUntil?: (promise: Promise<unknown>) => void };
  }).EdgeRuntime;

  const guardedTask = task.catch((error) => {
    console.error(`${label} failed:`, error);
  });

  if (typeof runtime?.waitUntil === "function") {
    runtime.waitUntil(guardedTask);
    return;
  }

  void guardedTask;
}

async function fetchPartnerNameMap(
  supabase: ReturnType<typeof createClient>,
  partnerIds: string[],
) {
  if (partnerIds.length === 0) return new Map<string, { name: string }>();

  const { data, error } = await supabase
    .from("partners")
    .select("id, name")
    .in("id", partnerIds);

  if (error) throw error;

  return new Map(
    (data ?? []).map((partner) => [
      partner.id,
      { name: partner.name },
    ]),
  );
}

async function fetchTargetSummaryMap(
  supabase: ReturnType<typeof createClient>,
  targetIds: string[],
) {
  if (targetIds.length === 0) return new Map<string, { label: string | null; website_url: string }>();

  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_targets")
    .select("id, label, website_url")
    .in("id", targetIds);

  if (error) throw error;

  return new Map(
    (data ?? []).map((target) => [
      target.id,
      { label: target.label, website_url: target.website_url },
    ]),
  );
}

async function fetchLeadMap(
  supabase: ReturnType<typeof createClient>,
  leadIds: string[],
) {
  if (leadIds.length === 0) {
    return new Map<string, { housing_data: unknown; id: string; name: string | null; postcode: string | null }>();
  }

  const { data, error } = await supabase
    .from("leads")
    .select("id, name, postcode, housing_data")
    .in("id", leadIds);

  if (error) throw error;

  return new Map(
    (data ?? []).map((lead) => [
      lead.id,
      {
        housing_data: lead.housing_data,
        id: lead.id,
        name: lead.name,
        postcode: lead.postcode,
      },
    ]),
  );
}

async function enrichTargets(
  supabase: ReturnType<typeof createClient>,
  targets: ScreeningTargetRow[],
) {
  const partnerMap = await fetchPartnerNameMap(
    supabase,
    Array.from(new Set(targets.map((target) => target.partner_id))),
  );

  return targets.map((target) => ({
    ...target,
    partners: partnerMap.get(target.partner_id) ?? null,
  }));
}

async function signEvidenceUrl(
  supabase: ReturnType<typeof createClient>,
  path: string | null | undefined,
) {
  if (!path) return null;

  const { data, error } = await supabase.storage
    .from(SCREENING_EVIDENCE_BUCKET)
    .createSignedUrl(path, SCREENING_EVIDENCE_SIGNED_URL_TTL_SECONDS);

  if (error) {
    console.warn(`Kon signed bewijs-URL niet maken voor ${path}:`, error.message);
    return null;
  }

  return data.signedUrl;
}

async function listTargets(supabase: ReturnType<typeof createClient>) {
  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_targets")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return enrichTargets(supabase, (data ?? []) as ScreeningTargetRow[]);
}

async function listRuns(supabase: ReturnType<typeof createClient>) {
  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_screening_runs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) throw error;

  const runs = (data ?? []) as ScreeningRunRow[];
  const [partnerMap, targetMap] = await Promise.all([
    fetchPartnerNameMap(supabase, Array.from(new Set(runs.map((run) => run.partner_id)))),
    fetchTargetSummaryMap(supabase, Array.from(new Set(runs.map((run) => run.target_id)))),
  ]);

  return runs.map((run) => ({
    ...run,
    partner_website_targets: targetMap.get(run.target_id) ?? null,
    partners: partnerMap.get(run.partner_id) ?? null,
  }));
}

async function listMatches(supabase: ReturnType<typeof createClient>) {
  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_screening_matches")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(25);

  if (error) throw error;

  const matches = (data ?? []) as ScreeningMatchListRow[];
  const [partnerMap, leadMap] = await Promise.all([
    fetchPartnerNameMap(supabase, Array.from(new Set(matches.map((match) => match.partner_id)))),
    fetchLeadMap(supabase, Array.from(new Set(matches.map((match) => match.lead_id)))),
  ]);

  return await Promise.all(matches.map(async (match) => ({
    ...match,
    evidence_focus_signed_url: await signEvidenceUrl(supabase, match.evidence_focus_path),
    evidence_full_page_signed_url: await signEvidenceUrl(supabase, match.evidence_full_page_path),
    leads: leadMap.get(match.lead_id) ?? null,
    partners: partnerMap.get(match.partner_id) ?? null,
  })));
}

async function createTarget(
  supabase: ReturnType<typeof createClient>,
  payload: {
    label?: string | null;
    notes?: string | null;
    partner_id: string;
    sitemap_url?: string | null;
    website_url: string;
  },
) {
  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_targets")
    .insert({
      is_active: true,
      label: getString(payload.label),
      notes: getString(payload.notes),
      partner_id: payload.partner_id,
      sitemap_url: getString(payload.sitemap_url),
      website_url: payload.website_url.trim(),
    })
    .select("*")
    .single();

  if (error) throw error;

  const [target] = await enrichTargets(supabase, [data as ScreeningTargetRow]);
  return target;
}

async function setTargetActive(
  supabase: ReturnType<typeof createClient>,
  targetId: string,
  isActive: boolean,
) {
  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_targets")
    .update({ is_active: isActive })
    .eq("id", targetId)
    .select("*")
    .single();

  if (error) throw error;

  const [target] = await enrichTargets(supabase, [data as ScreeningTargetRow]);
  return target;
}

async function deleteTarget(
  supabase: ReturnType<typeof createClient>,
  targetId: string,
) {
  const { error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_targets")
    .delete()
    .eq("id", targetId);

  if (error) throw error;
}

function parseHtmlLinks(html: string, baseUrl: string) {
  return Array.from(html.matchAll(/href=["']([^"'#]+)["']/gi))
    .map((match) => match[1]?.trim())
    .filter((value): value is string => !!value)
    .map((href) => {
      try {
        return new URL(href, baseUrl).toString();
      } catch {
        return null;
      }
    })
    .filter((value): value is string => !!value);
}

function extractTitle(html: string) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return getString(match?.[1]?.replace(/\s+/g, " ") ?? null);
}

function sameHostname(url: string, hostname: string) {
  try {
    return new URL(url).hostname === hostname;
  } catch {
    return false;
  }
}

function scoreUrl(url: string) {
  const normalized = normalizeAddressText(url);
  return LISTING_KEYWORDS.reduce((score, keyword) => score + (normalized.includes(normalizeAddressText(keyword)) ? 1 : 0), 0);
}

async function fetchText(url: string) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "VastgoedMatch Screening Bot/1.0 (+https://owqvxyzyouvmlsfizulq.supabase.co)",
    },
  });

  const text = await response.text();
  return {
    ok: response.ok,
    status: response.status,
    text,
    contentType: response.headers.get("content-type") ?? "",
  };
}

async function collectCandidateUrls(target: ScreeningTarget) {
  const baseUrl = new URL(target.website_url);
  const origin = baseUrl.origin;
  const homepageUrl = baseUrl.toString();
  const sitemapQueue = [target.sitemap_url ?? `${origin}/sitemap.xml`];
  const visitedSitemaps = new Set<string>();
  const candidateUrls = new Set<string>([homepageUrl]);

  while (sitemapQueue.length > 0 && visitedSitemaps.size < MAX_FETCHED_SITEMAPS) {
    const sitemapUrl = sitemapQueue.shift();
    if (!sitemapUrl || visitedSitemaps.has(sitemapUrl)) continue;
    visitedSitemaps.add(sitemapUrl);

    try {
      const fetched = await fetchText(sitemapUrl);
      if (!fetched.ok || !fetched.text.includes("<loc>")) continue;

      for (const loc of parseLocEntries(fetched.text)) {
        if (!sameHostname(loc, baseUrl.hostname)) continue;

        if (loc.endsWith(".xml")) {
          if (!visitedSitemaps.has(loc)) sitemapQueue.push(loc);
          continue;
        }

        candidateUrls.add(loc);
      }
    } catch {
      continue;
    }
  }

  if (candidateUrls.size === 1) {
    try {
      const homepage = await fetchText(homepageUrl);
      if (homepage.ok) {
        for (const link of parseHtmlLinks(homepage.text, homepageUrl)) {
          if (!sameHostname(link, baseUrl.hostname)) continue;
          candidateUrls.add(link);
        }
      }
    } catch {
      // Fall back to homepage-only screening.
    }
  }

  return Array.from(candidateUrls)
    .sort((a, b) => scoreUrl(b) - scoreUrl(a))
    .slice(0, MAX_FETCHED_PAGES);
}

async function requireAdmin(supabase: ReturnType<typeof createClient>, req: Request) {
  const accessToken = extractAuthorizationToken(req);
  if (!accessToken) return null;

  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) return null;

  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin", { _user_id: authData.user.id });
  if (adminError || !isAdmin) return null;

  return authData.user.id;
}

async function fetchTarget(
  supabase: ReturnType<typeof createClient>,
  targetId: string,
) {
  const { data, error } = await supabase
    .schema(APP_DATABASE_SCHEMA)
    .from("partner_website_targets")
    .select("id, partner_id, label, website_url, sitemap_url, is_active")
    .eq("id", targetId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const [target] = await enrichTargets(supabase, [data as ScreeningTargetRow]);
  return target;
}

async function fetchLeadCandidates(
  supabase: ReturnType<typeof createClient>,
  partnerId: string,
) {
  const { data, error } = await supabase
    .from("distributions")
    .select("lead_id, created_at, delivery_status, leads:lead_id(id, name, postcode, housing_data, product, created_at)")
    .eq("partner_id", partnerId)
    .neq("delivery_status", "failed")
    .order("created_at", { ascending: false })
    .limit(MAX_SCREENED_LEADS * 2);

  if (error) throw error;

  const deduped = new Map<string, LeadCandidate>();

  for (const distribution of data ?? []) {
    const lead = isRecord(distribution.leads) ? distribution.leads : null;
    if (!lead || lead.product !== "vastgoed") continue;

    const leadId = getString(lead.id);
    const postcode = getString(lead.postcode);
    if (!leadId || !postcode) continue;
    if (deduped.has(leadId)) continue;

    const candidate: LeadCandidate = {
      created_at: getString(lead.created_at) ?? getString(distribution.created_at) ?? new Date().toISOString(),
      housing_data: lead.housing_data,
      id: leadId,
      name: getString(lead.name) ?? "Onbekende lead",
      postcode,
    };

    if (!extractLeadAddress(candidate)) continue;
    deduped.set(leadId, candidate);

    if (deduped.size >= MAX_SCREENED_LEADS) break;
  }

  return Array.from(deduped.values());
}

async function invokeEvidenceCapture(matchIds: string[]) {
  if (matchIds.length === 0) return;

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");

  if (!serviceRoleKey || !supabaseUrl) {
    throw new Error("Ontbrekende Supabase service role configuratie voor bewijsopname");
  }

  const response = await fetch(`${supabaseUrl}/functions/v1/vastgoedmatch-capture-screening-proof`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify({
      action: "capture_matches",
      match_ids: matchIds,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Bewijscapture mislukt (${response.status}): ${body || "geen details"}`);
  }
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

  let runId: string | null = null;
  let targetId: string | null = null;

  try {
    const actorId = await requireAdmin(supabase, req);
    if (!actorId) {
      return new Response(JSON.stringify({ error: "Niet gemachtigd" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const body = await req.json().catch(() => null);
    const action = typeof body?.action === "string" ? body.action : "run";
    targetId = typeof body?.target_id === "string" ? body.target_id : null;

    if (action === "list_targets") {
      return new Response(JSON.stringify({ data: await listTargets(supabase), success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (action === "list_runs") {
      return new Response(JSON.stringify({ data: await listRuns(supabase), success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (action === "list_matches") {
      return new Response(JSON.stringify({ data: await listMatches(supabase), success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (action === "create_target") {
      const partnerId = typeof body?.partner_id === "string" ? body.partner_id : null;
      const websiteUrl = typeof body?.website_url === "string" ? body.website_url : null;

      if (!partnerId || !websiteUrl?.trim()) {
        return new Response(JSON.stringify({ error: "partner_id en website_url zijn verplicht" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }

      const data = await createTarget(supabase, {
        label: typeof body?.label === "string" ? body.label : null,
        notes: typeof body?.notes === "string" ? body.notes : null,
        partner_id: partnerId,
        sitemap_url: typeof body?.sitemap_url === "string" ? body.sitemap_url : null,
        website_url: websiteUrl,
      });

      return new Response(JSON.stringify({ data, success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (action === "set_target_active") {
      if (!targetId || typeof body?.is_active !== "boolean") {
        return new Response(JSON.stringify({ error: "target_id en is_active zijn verplicht" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }

      const data = await setTargetActive(supabase, targetId, body.is_active);
      return new Response(JSON.stringify({ data, success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (action === "delete_target") {
      if (!targetId) {
        return new Response(JSON.stringify({ error: "target_id is verplicht" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }

      await deleteTarget(supabase, targetId);
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (!targetId) {
      return new Response(JSON.stringify({ error: "target_id is verplicht" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const target = await fetchTarget(supabase, targetId);
    if (!target) {
      return new Response(JSON.stringify({ error: "Screeningdoel niet gevonden" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 404,
      });
    }

    if (!target.is_active) {
      return new Response(JSON.stringify({ error: "Dit screeningdoel staat uitgeschakeld" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const { data: run, error: runInsertError } = await supabase
      .schema(APP_DATABASE_SCHEMA)
      .from("partner_website_screening_runs")
      .insert({
        lead_count: 0,
        partner_id: target.partner_id,
        status: "running",
        target_id: target.id,
        triggered_by: actorId,
      })
      .select("id")
      .single();

    if (runInsertError) throw runInsertError;
    runId = run.id;

    await supabase
      .schema(APP_DATABASE_SCHEMA)
      .from("partner_website_targets")
      .update({
        last_run_at: new Date().toISOString(),
        last_run_error: null,
        last_run_status: "running",
      })
      .eq("id", target.id);

    const leads = await fetchLeadCandidates(supabase, target.partner_id);
    const urls = await collectCandidateUrls(target);
    const matches: MatchRow[] = [];
    let scannedPageCount = 0;

    for (const url of urls) {
      try {
        const fetched = await fetchText(url);
        if (!fetched.ok || !fetched.contentType.includes("text/html")) {
          continue;
        }

        scannedPageCount += 1;
        const pageText = stripHtmlToText(fetched.text);
        const pageTitle = extractTitle(fetched.text);

        for (const lead of leads) {
          const address = extractLeadAddress(lead);
          if (!address) continue;

          const match = findLeadAddressMatch(pageText, address);
          if (!match) continue;

          matches.push({
            lead_id: lead.id,
            match_score: match.score,
            matched_address: match.matchedAddress,
            matched_excerpt: match.excerpt,
            matched_title: pageTitle,
            matched_url: url,
            partner_id: target.partner_id,
            run_id: runId,
            target_id: target.id,
          });
        }
      } catch {
        continue;
      }
    }

    const uniqueMatches = Array.from(
      new Map(matches.map((match) => [`${match.lead_id}:${match.matched_url}`, match])).values(),
    );

    let insertedMatches: MatchRow[] = [];

    if (uniqueMatches.length > 0) {
      const { data: insertedRows, error: insertMatchesError } = await supabase
        .schema(APP_DATABASE_SCHEMA)
        .from("partner_website_screening_matches")
        .insert(uniqueMatches)
        .select("id, run_id, partner_id, lead_id, matched_url, evidence_capture_status, evidence_full_page_path, evidence_focus_path, evidence_captured_at, evidence_capture_error");

      if (insertMatchesError) throw insertMatchesError;
      insertedMatches = (insertedRows ?? []) as MatchRow[];
    }

    const completedAt = new Date().toISOString();

    await supabase
      .schema(APP_DATABASE_SCHEMA)
      .from("partner_website_screening_runs")
      .update({
        completed_at: completedAt,
        lead_count: leads.length,
        match_count: uniqueMatches.length,
        scanned_page_count: scannedPageCount,
        scanned_url_count: urls.length,
        status: "completed",
      })
      .eq("id", runId);

    await supabase
      .schema(APP_DATABASE_SCHEMA)
      .from("partner_website_targets")
      .update({
        last_run_at: completedAt,
        last_run_error: null,
        last_run_status: "completed",
      })
      .eq("id", target.id);

    if (insertedMatches.length > 0) {
      scheduleBackgroundTask(
        invokeEvidenceCapture(insertedMatches.map((match) => match.id!).filter(Boolean)),
        `screening evidence capture (${runId})`,
      );
    }

    return new Response(JSON.stringify({
      success: true,
      run_id: runId,
      target: {
        id: target.id,
        label: target.label,
        partner_id: target.partner_id,
        partner_name: target.partners?.name ?? null,
        website_url: target.website_url,
      },
      summary: {
        lead_count: leads.length,
        match_count: uniqueMatches.length,
        scanned_page_count: scannedPageCount,
        scanned_url_count: urls.length,
      },
      matches: uniqueMatches,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    if (runId) {
      const failedAt = new Date().toISOString();
      const message = error instanceof Error ? error.message : "Onbekende fout";

      await supabase
        .schema(APP_DATABASE_SCHEMA)
        .from("partner_website_screening_runs")
        .update({
          completed_at: failedAt,
          error_message: message,
          status: "failed",
        })
        .eq("id", runId);

      if (targetId) {
        await supabase
          .schema(APP_DATABASE_SCHEMA)
          .from("partner_website_targets")
          .update({
            last_run_at: failedAt,
            last_run_error: message,
            last_run_status: "failed",
          })
          .eq("id", targetId);
      }
    }

    console.error("vastgoedmatch-screen-partner-websites error:", error);
    await reportAppError(supabase, {
      error,
      functionName: "vastgoedmatch-screen-partner-websites",
      request: req,
      severity: "error",
      source: "edge-function",
      title: "Partner website screening crashte onverwacht",
    });

    return new Response(JSON.stringify({ error: "Internal error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
