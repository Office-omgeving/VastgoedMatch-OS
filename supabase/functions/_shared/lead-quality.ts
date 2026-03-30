import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "../../../src/lib/supabase-namespace.ts";

type JsonRecord = Record<string, unknown>;

export type LeadQualityStatus = "pending" | "passed" | "review" | "failed";
export type LeadQualityTriggerSource = "receive_lead" | "distribute_lead" | "manual" | "override";

type LeadRecord = {
  email: string | null;
  id: string;
  name: string;
  phone: string | null;
  quality_block_distribution?: boolean | null;
  quality_checked_at?: string | null;
  quality_manual_override?: boolean | null;
  quality_manual_override_at?: string | null;
  quality_manual_override_by?: string | null;
  quality_manual_override_note?: string | null;
  quality_phone_active?: boolean | null;
  quality_phone_line_status?: string | null;
  quality_phone_line_type?: string | null;
  quality_score?: number | null;
  quality_status?: string | null;
  quality_summary?: string | null;
  updated_at?: string | null;
};

type ScoreResult = {
  result: string;
  reviewRecommended: boolean;
  score: number;
  summary: string;
};

type OpenAIHeuristic = {
  confidence: "low" | "medium" | "high" | null;
  emailAdjustment: number;
  nameAdjustment: number;
  phoneAdjustment: number;
  reviewRecommended: boolean;
  summary: string | null;
};

type PhoneScoreResult = ScoreResult & {
  aiConfidence: "low" | "medium" | "high" | null;
  blockDistribution: boolean;
  formatValid: boolean;
  normalizedPhone: string | null;
  phoneActive: boolean | null;
  phoneE164: string | null;
  phoneLineStatus: string | null;
  phoneLineType: string | null;
  twilioErrorMessage: string | null;
  twilioLookupSuccess: boolean;
  twilioRequestId: string | null;
  twilioResponse: JsonRecord;
};

export type PhoneScreeningPreview = Pick<
  PhoneScoreResult,
  | "blockDistribution"
  | "formatValid"
  | "normalizedPhone"
  | "phoneActive"
  | "phoneE164"
  | "phoneLineStatus"
  | "phoneLineType"
  | "result"
  | "reviewRecommended"
  | "score"
  | "summary"
  | "aiConfidence"
  | "twilioErrorMessage"
  | "twilioLookupSuccess"
>;

export type LeadQualityEvaluation = {
  blockDistribution: boolean;
  emailResult: string;
  emailScore: number;
  nameResult: string;
  nameScore: number;
  phoneActive: boolean | null;
  phoneE164: string | null;
  phoneFormatValid: boolean;
  phoneLineStatus: string | null;
  phoneLineType: string | null;
  phoneNormalized: string | null;
  phoneResult: string;
  phoneScore: number;
  score: number;
  status: LeadQualityStatus;
  summary: string;
  twilioErrorMessage: string | null;
  twilioLookupSuccess: boolean;
  twilioRequestId: string | null;
  twilioResponse: JsonRecord;
};

type ScreenLeadQualityInput = {
  lead?: LeadRecord;
  leadId?: string;
  supabase: SupabaseClient;
  triggerSource: Exclude<LeadQualityTriggerSource, "override">;
  triggeredBy?: string | null;
};

type ApplyLeadQualityOverrideInput = {
  approved: boolean;
  leadId: string;
  note?: string | null;
  supabase: SupabaseClient;
  triggeredBy?: string | null;
};

type PersistLeadQualityInput = {
  evaluation: LeadQualityEvaluation;
  lead: LeadRecord;
  supabase: SupabaseClient;
  triggerSource: LeadQualityTriggerSource;
  triggeredBy?: string | null;
};

const LEAD_SELECT_FIELDS = [
  "id",
  "name",
  "email",
  "phone",
  "updated_at",
  "quality_status",
  "quality_score",
  "quality_checked_at",
  "quality_block_distribution",
  "quality_summary",
  "quality_phone_line_status",
  "quality_phone_line_type",
  "quality_phone_active",
  "quality_manual_override",
  "quality_manual_override_note",
  "quality_manual_override_at",
  "quality_manual_override_by",
].join(", ");

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "throwaway.email",
  "yopmail.com",
  "sharklasers.com",
  "guerrillamailblock.com",
  "grr.la",
  "dispostable.com",
  "trashmail.com",
  "10minutemail.com",
  "temp-mail.org",
  "fakeinbox.com",
  "mailnesia.com",
  "maildrop.cc",
  "discard.email",
]);

const GENERIC_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "yahoo.com",
  "proton.me",
  "protonmail.com",
  "telenet.be",
  "skynet.be",
  "ziggo.nl",
]);

const BELGIAN_ONE_DIGIT_AREA_CODES = new Set(["2", "3", "4", "9"]);
const BELGIAN_TWO_DIGIT_AREA_CODES = new Set([
  "10", "11", "12", "13", "14", "15", "16", "19",
  "50", "51", "52", "53", "54", "55", "56", "57", "58", "59",
  "60", "61", "63", "64", "65", "67", "68", "69",
  "71", "80", "81", "82", "83", "84", "85", "86", "87", "89",
]);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function detectPhoneCountry(phone: string): "be" | "nl" | null {
  const compact = phone.replace(/[\s\-().]/g, "");
  if (compact.startsWith("+32") || compact.startsWith("0032")) return "be";
  if (compact.startsWith("+31") || compact.startsWith("0031")) return "nl";
  return null;
}

function normalizePhone(phone: string): string {
  let normalized = phone.replace(/[\s\-().]/g, "");
  if (normalized.startsWith("+32")) normalized = `0${normalized.slice(3)}`;
  if (normalized.startsWith("0032")) normalized = `0${normalized.slice(4)}`;
  if (normalized.startsWith("+31")) normalized = `0${normalized.slice(3)}`;
  if (normalized.startsWith("0031")) normalized = `0${normalized.slice(4)}`;
  return normalized;
}

function isValidBelgianNationalNumber(nationalDigits: string) {
  if (/^4\d{8}$/.test(nationalDigits)) return true;
  if (nationalDigits.length !== 8) return false;

  return BELGIAN_ONE_DIGIT_AREA_CODES.has(nationalDigits[0]) ||
    BELGIAN_TWO_DIGIT_AREA_CODES.has(nationalDigits.slice(0, 2));
}

function isValidBelgianPhone(normalized: string) {
  return normalized.startsWith("0") && isValidBelgianNationalNumber(normalized.slice(1));
}

function isValidDutchPhone(normalized: string) {
  if (!/^0\d+$/.test(normalized) || normalized.length !== 10) return false;
  if (/^06\d{8}$/.test(normalized)) return true;
  return /^0[1-9]\d{8}$/.test(normalized);
}

function validatePhone(phone: string | null | undefined): boolean {
  if (!phone || phone.trim() === "") return false;
  const explicitCountry = detectPhoneCountry(phone);
  const normalized = normalizePhone(phone);
  if (!/^0\d+$/.test(normalized)) return false;
  if (explicitCountry === "be") return isValidBelgianPhone(normalized);
  if (explicitCountry === "nl") return isValidDutchPhone(normalized);
  return isValidBelgianPhone(normalized) || isValidDutchPhone(normalized);
}

function toE164(phone: string | null | undefined) {
  if (!phone) return null;

  const explicitCountry = detectPhoneCountry(phone);
  let normalized = normalizePhone(phone);
  if (normalized.length === 0) return null;

  if (!normalized.startsWith("0")) {
    return null;
  }

  if ((explicitCountry === "be" || explicitCountry === null) && isValidBelgianPhone(normalized)) {
    return `+32${normalized.slice(1)}`;
  }

  if ((explicitCountry === "nl" || explicitCountry === null) && isValidDutchPhone(normalized)) {
    return `+31${normalized.slice(1)}`;
  }

  return null;
}

function getNationalPhoneDigits(phoneE164: string) {
  const digits = phoneE164.replace(/\D/g, "");
  if (digits.startsWith("32") || digits.startsWith("31")) {
    return digits.slice(2);
  }
  return digits;
}

function analyzePhonePatterns(phoneE164: string) {
  const nationalDigits = getNationalPhoneDigits(phoneE164);
  const subscriberDigits =
    nationalDigits.startsWith("4") || nationalDigits.startsWith("6")
      ? nationalDigits.slice(2)
      : nationalDigits.slice(1);

  if (subscriberDigits.length < 6) {
    return {
      ascendingTail: false,
      descendingTail: false,
      hints: [] as string[],
      repeatedTail: false,
      uniqueDigits: new Set(subscriberDigits).size,
    };
  }

  const uniqueDigits = new Set(subscriberDigits).size;
  const repeatedTail = /(\d)\1{5,}$/.test(subscriberDigits);
  const ascendingTail = /(012345|123456|234567|345678|456789)/.test(subscriberDigits);
  const descendingTail = /(987654|876543|765432|654321|543210)/.test(subscriberDigits);
  const hints: string[] = [];

  if (repeatedTail && uniqueDigits <= 2) {
    hints.push("Het nummer bevat een sterk repetitief patroon in de abonnee-cijfers.");
  }

  if ((ascendingTail || descendingTail) && uniqueDigits <= 4) {
    hints.push("Het nummer bevat een eenvoudige oplopende of aflopende cijferreeks.");
  }

  return {
    ascendingTail,
    descendingTail,
    hints,
    repeatedTail,
    uniqueDigits,
  };
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, value));
}

function parseConfidence(value: unknown): "low" | "medium" | "high" | null {
  const normalized = getString(value);
  return normalized === "low" || normalized === "medium" || normalized === "high" ? normalized : null;
}

function parseJsonObject(value: string): JsonRecord | null {
  try {
    const parsed = JSON.parse(value);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function describePhoneFormat(phoneE164: string) {
  const digits = phoneE164.replace(/\D/g, "");
  const country = digits.startsWith("32")
    ? "Belgisch"
    : digits.startsWith("31")
      ? "Nederlands"
      : "BE/NL";

  return `Telefoonnummer heeft een geldig ${country} formaat.`;
}

async function fetchOpenAIHeuristic(lead: Pick<LeadRecord, "name" | "email" | "phone">): Promise<OpenAIHeuristic | null> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return null;

  const model = Deno.env.get("OPENAI_SCREENING_MODEL") || "gpt-4.1-mini";

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content:
            "Je beoordeelt alleen plausibiliteit van leads voor Belgische/Nederlandse consumenten. Je mag nooit claimen dat een telefoonnummer actief of in gebruik is. Wees conservatief. Geef JSON terug met sleutels: overall_assessment, confidence, summary, name_adjustment, email_adjustment, phone_adjustment, review_recommended.",
        },
        {
          role: "user",
          content: JSON.stringify({
            task: "Beoordeel of naam, e-mail en telefoon er menselijk en plausibel uitzien. Gebruik alleen heuristiek.",
            lead,
            rules: {
              adjustment_range: "Gebruik alleen gehele getallen tussen -10 en 10",
              overall_assessment: ["plausible", "review", "suspicious"],
              confidence: ["low", "medium", "high"],
              review_recommended: "boolean",
              summary_max_chars: 160,
            },
          }),
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.2,
      max_completion_tokens: 250,
    }),
  });

  if (!response.ok) {
    return null;
  }

  const payload = await response.json().catch(() => null);
  const content = getString(payload?.choices?.[0]?.message?.content);
  if (!content) return null;

  const parsed = parseJsonObject(content);
  if (!parsed) return null;
  const summary = getString(parsed?.summary);
  const confidence = getString(parsed?.confidence);

  return {
    confidence: parseConfidence(confidence),
    emailAdjustment: Math.max(-10, Math.min(10, Number(parsed?.email_adjustment) || 0)),
    nameAdjustment: Math.max(-10, Math.min(10, Number(parsed?.name_adjustment) || 0)),
    phoneAdjustment: Math.max(-10, Math.min(10, Number(parsed?.phone_adjustment) || 0)),
    reviewRecommended: parsed?.review_recommended === true || getString(parsed?.overall_assessment) === "review" || getString(parsed?.overall_assessment) === "suspicious",
    summary,
  };
}

async function fetchOpenAIPhoneAssessment(phone: string, phoneE164: string, patternHints: string[]): Promise<{
  blockDistribution: boolean;
  confidence: "low" | "medium" | "high" | null;
  result: string;
  reviewRecommended: boolean;
  score: number;
  summary: string;
} | null> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return null;

  const model = Deno.env.get("OPENAI_SCREENING_MODEL") || "gpt-4.1-mini";

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content:
            "Je beoordeelt alleen of een Belgisch of Nederlands telefoonnummer structureel plausibel oogt voor een lead. Je mag nooit claimen dat het nummer actief, bereikbaar of in gebruik is. Beschrijf een nummer hoogstens als structureel plausibel, niet als bevestigd of correct. Gebruik alleen heuristiek. Geef JSON terug met sleutels: assessment, confidence, score, summary, review_recommended, block_recommended.",
        },
        {
          role: "user",
          content: JSON.stringify({
            phone_input: phone,
            phone_e164: phoneE164,
            pattern_hints: patternHints,
            rules: {
              assessment: ["plausible", "review", "suspicious"],
              confidence: ["low", "medium", "high"],
              score_range: "Gebruik een geheel getal tussen 0 en 55 voor de telefoonscore",
              summary_max_chars: 160,
              block_recommended: "Gebruik alleen true bij duidelijk verdacht of fake ogende nummers",
            },
          }),
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.1,
      max_completion_tokens: 220,
    }),
  });

  if (!response.ok) {
    return null;
  }

  const payload = await response.json().catch(() => null);
  const content = getString(payload?.choices?.[0]?.message?.content);
  if (!content) return null;

  const parsed = parseJsonObject(content);
  if (!parsed) return null;
  const assessment = getString(parsed?.assessment);
  const confidence = parseConfidence(parsed?.confidence);
  const score = clampScore(Number(parsed?.score) || 0);
  const summary = getString(parsed?.summary) ?? "OpenAI kon geen duidelijke telefooninschatting formuleren.";
  const reviewRecommended = parsed?.review_recommended === true || assessment === "review" || assessment === "suspicious";
  const blockRecommended = parsed?.block_recommended === true || (assessment === "suspicious" && confidence !== "low");

  if (assessment === "plausible") {
    return {
      blockDistribution: false,
      confidence,
      result: "openai_plausible",
      reviewRecommended: false,
      score: Math.max(score, 40),
      summary,
    };
  }

  if (assessment === "suspicious") {
    return {
      blockDistribution: blockRecommended,
      confidence,
      result: "openai_suspicious",
      reviewRecommended: true,
      score: Math.min(score || 12, 20),
      summary,
    };
  }

  return {
    blockDistribution: false,
    confidence,
    result: "openai_review",
    reviewRecommended,
    score: Math.max(Math.min(score || 24, 35), 18),
    summary,
  };
}

function evaluateName(name: string) {
  const trimmed = name.trim();
  const hasDigits = /\d/.test(trimmed);
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const longParts = parts.filter((part) => part.replace(/[^A-Za-zÀ-ÿ'-]/g, "").length >= 2);

  if (trimmed.length === 0) {
    return {
      result: "missing",
      reviewRecommended: true,
      score: 0,
      summary: "Naam ontbreekt volledig.",
    } satisfies ScoreResult;
  }

  if (hasDigits) {
    return {
      result: "suspicious",
      reviewRecommended: true,
      score: 6,
      summary: "Naam bevat cijfers of ziet er onnatuurlijk uit.",
    } satisfies ScoreResult;
  }

  if (longParts.length >= 2) {
    return {
      result: "complete",
      reviewRecommended: false,
      score: 20,
      summary: "Naam lijkt volledig ingevuld.",
    } satisfies ScoreResult;
  }

  if (longParts.length === 1) {
    return {
      result: "partial",
      reviewRecommended: true,
      score: 12,
      summary: "Naam lijkt maar deels ingevuld.",
    } satisfies ScoreResult;
  }

  return {
    result: "short",
    reviewRecommended: true,
    score: 8,
    summary: "Naam is erg kort en vraagt controle.",
  } satisfies ScoreResult;
}

function evaluateEmail(email: string | null) {
  if (!email) {
    return {
      result: "missing",
      reviewRecommended: true,
      score: 8,
      summary: "Geen e-mailadres meegegeven.",
    } satisfies ScoreResult;
  }

  const trimmed = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(trimmed)) {
    return {
      result: "invalid",
      reviewRecommended: true,
      score: 0,
      summary: "E-mailadres heeft geen geldig formaat.",
    } satisfies ScoreResult;
  }

  const domain = trimmed.split("@")[1];
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      result: "disposable",
      reviewRecommended: true,
      score: 0,
      summary: "E-mailadres gebruikt een wegwerpdomein.",
    } satisfies ScoreResult;
  }

  if (GENERIC_EMAIL_DOMAINS.has(domain)) {
    return {
      result: "generic",
      reviewRecommended: false,
      score: 22,
      summary: "E-mailadres is geldig via een consumentenmailbox.",
    } satisfies ScoreResult;
  }

  return {
    result: "business",
    reviewRecommended: false,
    score: 25,
    summary: "E-mailadres is geldig en lijkt zakelijk of persoonlijk stabiel.",
  } satisfies ScoreResult;
}

async function evaluatePhone(phone: string | null): Promise<PhoneScoreResult> {
  if (!phone) {
    return {
      aiConfidence: null,
      blockDistribution: false,
      formatValid: false,
      normalizedPhone: null,
      phoneActive: null,
      phoneE164: null,
      phoneLineStatus: null,
      phoneLineType: null,
      result: "missing",
      reviewRecommended: true,
      score: 0,
      summary: "Geen telefoonnummer aanwezig. Handmatige review aanbevolen.",
      twilioErrorMessage: null,
      twilioLookupSuccess: false,
      twilioRequestId: null,
      twilioResponse: {},
    };
  }

  const normalizedPhone = normalizePhone(phone);
  const formatValid = validatePhone(phone);
  const phoneE164 = formatValid ? toE164(phone) : null;

  if (!formatValid || !phoneE164) {
    return {
      aiConfidence: null,
      blockDistribution: true,
      formatValid: false,
      normalizedPhone,
      phoneActive: null,
      phoneE164,
      phoneLineStatus: null,
      phoneLineType: null,
      result: "invalid_format",
      reviewRecommended: true,
      score: 0,
      summary: "Telefoonnummer heeft geen geldig BE/NL-formaat. Handmatige review aanbevolen.",
      twilioErrorMessage: null,
      twilioLookupSuccess: false,
      twilioRequestId: null,
      twilioResponse: {},
    };
  }

  const patternAnalysis = analyzePhonePatterns(phoneE164);
  const patternHints = patternAnalysis.hints;
  const baseSummary = describePhoneFormat(phoneE164);

  if (patternAnalysis.repeatedTail && patternAnalysis.uniqueDigits <= 2) {
    return {
      aiConfidence: "high",
      blockDistribution: true,
      formatValid: true,
      normalizedPhone,
      phoneActive: null,
      phoneE164,
      phoneLineStatus: null,
      phoneLineType: null,
      result: "suspicious_pattern",
      reviewRecommended: true,
      score: 0,
      summary: `${baseSummary} Het abonnee-deel bevat een repetitief patroon en wordt geblokkeerd voor distributie.`,
      twilioErrorMessage: null,
      twilioLookupSuccess: false,
      twilioRequestId: null,
      twilioResponse: {
        local_pattern_check: {
          pattern_hints: patternHints,
          provider: "local_heuristics",
        },
      },
    };
  }

  if ((patternAnalysis.ascendingTail || patternAnalysis.descendingTail) && patternAnalysis.uniqueDigits <= 4) {
    return {
      aiConfidence: "high",
      blockDistribution: true,
      formatValid: true,
      normalizedPhone,
      phoneActive: null,
      phoneE164,
      phoneLineStatus: null,
      phoneLineType: null,
      result: "sequence_pattern",
      reviewRecommended: true,
      score: 0,
      summary: `${baseSummary} Het abonnee-deel bevat een eenvoudige cijferreeks en wordt geblokkeerd voor distributie.`,
      twilioErrorMessage: null,
      twilioLookupSuccess: false,
      twilioRequestId: null,
      twilioResponse: {
        local_pattern_check: {
          pattern_hints: patternHints,
          provider: "local_heuristics",
        },
      },
    };
  }

  const openAIPhoneAssessment = await fetchOpenAIPhoneAssessment(phone, phoneE164, patternHints).catch(() => null);

  if (openAIPhoneAssessment) {
    const summary = openAIPhoneAssessment.result === "openai_plausible"
      ? `${baseSummary} Geen opvallende patronen gevonden in de lokale screening.`
      : `${baseSummary} ${openAIPhoneAssessment.summary}`;

    return {
      aiConfidence: openAIPhoneAssessment.confidence,
      blockDistribution: openAIPhoneAssessment.blockDistribution,
      formatValid: true,
      normalizedPhone,
      phoneActive: null,
      phoneE164,
      phoneLineStatus: null,
      phoneLineType: null,
      result: openAIPhoneAssessment.result,
      reviewRecommended: openAIPhoneAssessment.reviewRecommended,
      score: openAIPhoneAssessment.score,
      summary,
      twilioErrorMessage: null,
      twilioLookupSuccess: false,
      twilioRequestId: null,
      twilioResponse: {
        openai_phone_screening: {
          confidence: openAIPhoneAssessment.confidence,
          pattern_hints: patternHints,
          provider: "openai",
        },
      },
    };
  }

  return {
    aiConfidence: null,
    blockDistribution: false,
    formatValid: true,
    normalizedPhone,
    phoneActive: null,
    phoneE164,
    phoneLineStatus: null,
    phoneLineType: null,
    result: "openai_unavailable",
    reviewRecommended: true,
    score: 20,
    summary: `${baseSummary} OpenAI screening is tijdelijk niet beschikbaar; handmatige review aanbevolen.`,
    twilioErrorMessage: null,
    twilioLookupSuccess: false,
    twilioRequestId: null,
    twilioResponse: {
      screening_source: "openai_phone_screening_unavailable",
    },
  };
}

export async function previewPhoneScreening(phone: string | null): Promise<PhoneScreeningPreview> {
  const result = await evaluatePhone(phone);

  return {
    aiConfidence: result.aiConfidence,
    blockDistribution: result.blockDistribution,
    formatValid: result.formatValid,
    normalizedPhone: result.normalizedPhone,
    phoneActive: result.phoneActive,
    phoneE164: result.phoneE164,
    phoneLineStatus: result.phoneLineStatus,
    phoneLineType: result.phoneLineType,
    result: result.result,
    reviewRecommended: result.reviewRecommended,
    score: result.score,
    summary: result.summary,
    twilioErrorMessage: result.twilioErrorMessage,
    twilioLookupSuccess: result.twilioLookupSuccess,
  };
}

async function loadLead(supabase: SupabaseClient, leadId: string) {
  const { data, error } = await supabase
    .from("leads")
    .select(LEAD_SELECT_FIELDS)
    .eq("id", leadId)
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .single();

  if (error || !data) throw error ?? new Error("Lead niet gevonden.");
  return data as LeadRecord;
}

function buildOverallSummary(
  nameCheck: ScoreResult,
  emailCheck: ScoreResult,
  phoneCheck: PhoneScoreResult,
  openAIHeuristic: OpenAIHeuristic | null,
  status: LeadQualityStatus,
) {
  const highlights = [phoneCheck.summary, nameCheck.summary, emailCheck.summary, openAIHeuristic?.summary]
    .filter(Boolean)
    .slice(0, 3);

  if (status === "passed") return highlights.join(" ");
  if (status === "review") return `Controle aanbevolen. ${highlights.join(" ")}`;
  return `Distributie geblokkeerd. ${highlights.join(" ")}`;
}

export async function evaluateLeadQuality(lead: Pick<LeadRecord, "name" | "email" | "phone">) {
  const nameCheck = evaluateName(lead.name);
  const emailCheck = evaluateEmail(lead.email);
  const phoneCheck = await evaluatePhone(lead.phone);
  const shouldUseOpenAI =
    phoneCheck.result === "openai_unavailable" ||
    nameCheck.reviewRecommended ||
    emailCheck.reviewRecommended;
  const openAIHeuristic = shouldUseOpenAI ? await fetchOpenAIHeuristic(lead).catch(() => null) : null;

  const adjustedNameScore = clampScore(nameCheck.score + (openAIHeuristic?.nameAdjustment ?? 0));
  const adjustedEmailScore = clampScore(emailCheck.score + (openAIHeuristic?.emailAdjustment ?? 0));
  const adjustedPhoneScore = clampScore(phoneCheck.score + (openAIHeuristic?.phoneAdjustment ?? 0));
  const score = clampScore(adjustedNameScore + adjustedEmailScore + adjustedPhoneScore);

  let status: LeadQualityStatus = "passed";
  if (phoneCheck.blockDistribution) {
    status = "failed";
  } else if (
    phoneCheck.blockDistribution ||
    phoneCheck.reviewRecommended ||
    nameCheck.reviewRecommended ||
    emailCheck.reviewRecommended ||
    openAIHeuristic?.reviewRecommended ||
    score < 70
  ) {
    status = "review";
  }

  const summary = buildOverallSummary(nameCheck, emailCheck, phoneCheck, openAIHeuristic, status);

  return {
    blockDistribution: phoneCheck.blockDistribution,
    emailResult: emailCheck.result,
    emailScore: adjustedEmailScore,
    nameResult: nameCheck.result,
    nameScore: adjustedNameScore,
    phoneActive: phoneCheck.phoneActive,
    phoneE164: phoneCheck.phoneE164,
    phoneFormatValid: phoneCheck.formatValid,
    phoneLineStatus: phoneCheck.phoneLineStatus,
    phoneLineType: phoneCheck.phoneLineType,
    phoneNormalized: phoneCheck.normalizedPhone,
    phoneResult: phoneCheck.result,
    phoneScore: adjustedPhoneScore,
    score,
    status,
    summary,
    twilioErrorMessage: phoneCheck.twilioErrorMessage,
    twilioLookupSuccess: phoneCheck.twilioLookupSuccess,
    twilioRequestId: phoneCheck.twilioRequestId,
    twilioResponse: openAIHeuristic
      ? { ...phoneCheck.twilioResponse, openai_screening: openAIHeuristic }
      : phoneCheck.twilioResponse,
  } satisfies LeadQualityEvaluation;
}

async function persistLeadQuality({
  evaluation,
  lead,
  supabase,
  triggerSource,
  triggeredBy,
}: PersistLeadQualityInput) {
  const checkedAt = new Date().toISOString();

  const { data: updatedLead, error: updateError } = await supabase
    .from("leads")
    .update({
      quality_block_distribution: evaluation.blockDistribution,
      quality_checked_at: checkedAt,
      quality_manual_override: false,
      quality_manual_override_at: null,
      quality_manual_override_by: null,
      quality_manual_override_note: null,
      quality_phone_active: evaluation.phoneActive,
      quality_phone_line_status: evaluation.phoneLineStatus,
      quality_phone_line_type: evaluation.phoneLineType,
      quality_score: evaluation.score,
      quality_status: evaluation.status,
      quality_summary: evaluation.summary,
    })
    .eq("id", lead.id)
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .select(LEAD_SELECT_FIELDS)
    .single();

  if (updateError || !updatedLead) throw updateError ?? new Error("Leadkwaliteit kon niet opgeslagen worden.");

  const { error: historyError } = await supabase.from("lead_quality_checks").insert(withAppNamespace({
    block_distribution: evaluation.blockDistribution,
    created_at: checkedAt,
    email_result: evaluation.emailResult,
    email_score: evaluation.emailScore,
    lead_id: lead.id,
    manual_override_applied: false,
    name_result: evaluation.nameResult,
    name_score: evaluation.nameScore,
    phone_active: evaluation.phoneActive,
    phone_e164: evaluation.phoneE164,
    phone_format_valid: evaluation.phoneFormatValid,
    phone_line_status: evaluation.phoneLineStatus,
    phone_line_type: evaluation.phoneLineType,
    phone_normalized: evaluation.phoneNormalized,
    phone_result: evaluation.phoneResult,
    phone_score: evaluation.phoneScore,
    score: evaluation.score,
    status: evaluation.status,
    summary: evaluation.summary,
    trigger_source: triggerSource,
    triggered_by: triggeredBy ?? null,
    twilio_error_message: evaluation.twilioErrorMessage,
    twilio_lookup_success: evaluation.twilioLookupSuccess,
    twilio_request_id: evaluation.twilioRequestId,
    twilio_response: evaluation.twilioResponse,
  }));

  if (historyError) throw historyError;

  return updatedLead as LeadRecord;
}

export async function screenLeadQuality({
  lead,
  leadId,
  supabase,
  triggerSource,
  triggeredBy,
}: ScreenLeadQualityInput) {
  const currentLead = lead ?? (leadId ? await loadLead(supabase, leadId) : null);
  if (!currentLead) throw new Error("Lead ontbreekt voor screening.");

  const evaluation = await evaluateLeadQuality({
    email: currentLead.email,
    name: currentLead.name,
    phone: currentLead.phone,
  });

  const updatedLead = await persistLeadQuality({
    evaluation,
    lead: currentLead,
    supabase,
    triggerSource,
    triggeredBy,
  });

  return { evaluation, lead: updatedLead };
}

export async function applyLeadQualityOverride({
  approved,
  leadId,
  note,
  supabase,
  triggeredBy,
}: ApplyLeadQualityOverrideInput) {
  const lead = await loadLead(supabase, leadId);
  const checkedAt = new Date().toISOString();
  const overrideSummary = approved
    ? `Handmatig goedgekeurd${note ? `: ${note}` : "."}`
    : `Handmatig geblokkeerd${note ? `: ${note}` : "."}`;
  const score = approved
    ? Math.max(lead.quality_score ?? 0, 78)
    : Math.min(lead.quality_score ?? 35, 35);
  const status: LeadQualityStatus = approved ? "passed" : "failed";

  const { data: latestCheck } = await supabase
    .from("lead_quality_checks")
    .select("name_score, email_score, phone_score, name_result, email_result, phone_result, phone_normalized, phone_e164, phone_format_valid, phone_line_type, phone_line_status, phone_active, twilio_lookup_success, twilio_request_id, twilio_error_message, twilio_response")
    .eq("lead_id", leadId)
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: updatedLead, error: updateError } = await supabase
    .from("leads")
    .update({
      quality_block_distribution: !approved,
      quality_checked_at: checkedAt,
      quality_manual_override: true,
      quality_manual_override_at: checkedAt,
      quality_manual_override_by: triggeredBy ?? null,
      quality_manual_override_note: note ?? null,
      quality_score: score,
      quality_status: status,
      quality_summary: overrideSummary,
    })
    .eq("id", leadId)
    .eq("app_namespace", APP_RECORD_NAMESPACE)
    .select(LEAD_SELECT_FIELDS)
    .single();

  if (updateError || !updatedLead) throw updateError ?? new Error("Override kon niet opgeslagen worden.");

  const { error: historyError } = await supabase.from("lead_quality_checks").insert(withAppNamespace({
    block_distribution: !approved,
    created_at: checkedAt,
    email_result: getString(latestCheck?.email_result) ?? "override",
    email_score: typeof latestCheck?.email_score === "number" ? latestCheck.email_score : 0,
    lead_id: leadId,
    manual_override_applied: true,
    manual_override_note: note ?? null,
    name_result: getString(latestCheck?.name_result) ?? "override",
    name_score: typeof latestCheck?.name_score === "number" ? latestCheck.name_score : 0,
    phone_active: typeof latestCheck?.phone_active === "boolean" ? latestCheck.phone_active : null,
    phone_e164: getString(latestCheck?.phone_e164),
    phone_format_valid: typeof latestCheck?.phone_format_valid === "boolean" ? latestCheck.phone_format_valid : false,
    phone_line_status: getString(latestCheck?.phone_line_status),
    phone_line_type: getString(latestCheck?.phone_line_type),
    phone_normalized: getString(latestCheck?.phone_normalized),
    phone_result: getString(latestCheck?.phone_result) ?? "override",
    phone_score: typeof latestCheck?.phone_score === "number" ? latestCheck.phone_score : 0,
    score,
    status,
    summary: overrideSummary,
    trigger_source: "override",
    triggered_by: triggeredBy ?? null,
    twilio_error_message: getString(latestCheck?.twilio_error_message),
    twilio_lookup_success: typeof latestCheck?.twilio_lookup_success === "boolean" ? latestCheck.twilio_lookup_success : false,
    twilio_request_id: getString(latestCheck?.twilio_request_id),
    twilio_response: isRecord(latestCheck?.twilio_response) ? latestCheck.twilio_response : {},
  }));

  if (historyError) throw historyError;

  return updatedLead as LeadRecord;
}
