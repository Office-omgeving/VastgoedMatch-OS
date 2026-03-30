import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withAppNamespace } from "../../../src/lib/supabase-namespace.ts";

type JsonRecord = Record<string, unknown>;

type ReportAppErrorInput = {
  context?: JsonRecord;
  error?: unknown;
  functionName?: string;
  request?: Request | null;
  severity?: "error" | "warning";
  source: "frontend" | "edge-function" | "delivery";
  tags?: Record<string, string | null | undefined>;
  title: string;
};

const REDACTED_KEY_PATTERN = /(authorization|token|secret|password|api[_-]?key|client[_-]?secret|refresh[_-]?token)/i;
const MAX_DEPTH = 5;
const MAX_ITEMS = 25;
const MAX_STRING_LENGTH = 4000;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function truncateString(value: string) {
  if (value.length <= MAX_STRING_LENGTH) return value;
  return `${value.slice(0, MAX_STRING_LENGTH)}… [truncated ${value.length - MAX_STRING_LENGTH} chars]`;
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (depth >= MAX_DEPTH) return "[max-depth]";

  if (typeof value === "string") return truncateString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;

  if (value instanceof Error) {
    return {
      message: truncateString(value.message || String(value)),
      name: value.name,
      stack: value.stack ? truncateString(value.stack) : null,
    };
  }

  if (value instanceof URL) return value.toString();

  if (value instanceof Headers) {
    return sanitizeRecord(Object.fromEntries(value.entries()), depth + 1);
  }

  if (Array.isArray(value)) {
    return value.slice(0, MAX_ITEMS).map((entry) => sanitizeValue(entry, depth + 1));
  }

  if (isRecord(value)) {
    return sanitizeRecord(value, depth + 1);
  }

  return truncateString(String(value));
}

function sanitizeRecord(record: JsonRecord, depth = 0) {
  return Object.fromEntries(
    Object.entries(record).slice(0, MAX_ITEMS).map(([key, value]) => [
      key,
      REDACTED_KEY_PATTERN.test(key) ? "[redacted]" : sanitizeValue(value, depth + 1),
    ]),
  );
}

function summarizeError(error: unknown) {
  if (error instanceof Error) {
    return {
      message: truncateString(error.message || String(error)),
      name: error.name,
      stack: error.stack ? truncateString(error.stack) : null,
    };
  }

  if (isRecord(error)) {
    return sanitizeRecord(error);
  }

  return { message: truncateString(String(error ?? "Unknown error")) };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatJson(value: unknown) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function buildEmailHtml(payload: JsonRecord) {
  return `
    <div style="font-family: Arial, sans-serif; color: #111827; max-width: 760px; margin: 0 auto;">
      <h2 style="margin: 0 0 16px;">App error alert</h2>
      <p style="margin: 0 0 16px;">
        <strong>Titel:</strong> ${escapeHtml(String(payload.title ?? "Onbekende fout"))}<br />
        <strong>Bron:</strong> ${escapeHtml(String(payload.source ?? "unknown"))}<br />
        <strong>Severity:</strong> ${escapeHtml(String(payload.severity ?? "error"))}<br />
        <strong>Tijdstip:</strong> ${escapeHtml(String(payload.created_at ?? new Date().toISOString()))}<br />
        <strong>Event ID:</strong> ${escapeHtml(String(payload.event_id ?? "unknown"))}
      </p>
      <pre style="white-space: pre-wrap; word-break: break-word; background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px; font-size: 12px; line-height: 1.5;">${escapeHtml(formatJson(payload))}</pre>
    </div>
  `;
}

function extractRequestDetails(req: Request | null | undefined) {
  if (!req) return null;

  return sanitizeRecord({
    headers: Object.fromEntries(req.headers.entries()),
    method: req.method,
    url: req.url,
  });
}

async function sendErrorEmail(payload: JsonRecord) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const recipient = Deno.env.get("APP_ERROR_ALERT_EMAIL") || "thibo@red-pepper.be";
  const fromEmail = Deno.env.get("MAIL_FROM_EMAIL") || Deno.env.get("RESEND_FROM_EMAIL") || "onboarding@resend.dev";
  const fromName = Deno.env.get("MAIL_FROM_NAME") || "VastgoedMatch OS";

  if (!resendKey || !recipient) return;

  const subject = `[${fromName}] ${payload.source ?? "app"} error: ${payload.title ?? "Onbekende fout"}`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${resendKey}`,
    },
    body: JSON.stringify({
      from: `${fromName} <${fromEmail}>`,
      to: recipient,
      subject,
      html: buildEmailHtml(payload),
    }),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => null);
    throw new Error(`Error alert mail failed (${response.status}): ${details ?? "unknown"}`);
  }
}

export async function reportAppError(
  supabase: SupabaseClient,
  input: ReportAppErrorInput,
) {
  const payload = sanitizeRecord({
    context: input.context ?? null,
    created_at: new Date().toISOString(),
    error: summarizeError(input.error),
    event_id: crypto.randomUUID(),
    function_name: input.functionName ?? null,
    request: extractRequestDetails(input.request),
    severity: input.severity ?? "error",
    source: input.source,
    tags: input.tags ?? null,
    title: input.title,
  });

  try {
    const { error } = await supabase.from("activity_logs").insert(withAppNamespace({
      action: "ERROR",
      entity_type: "system_errors",
      entity_id: null,
      details: payload,
    }));

    if (error) {
      console.error("Failed to persist app error log:", error);
    }
  } catch (loggingError) {
    console.error("Failed to persist app error log:", loggingError);
  }

  try {
    await sendErrorEmail(payload);
  } catch (mailError) {
    console.error("Failed to send app error alert:", mailError);
  }

  return payload.event_id;
}
