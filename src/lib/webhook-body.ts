export type JsonRecord = Record<string, unknown>;

export function isWebhookBodyRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJsonRecord(value: string): JsonRecord | null {
  try {
    const parsed = JSON.parse(value);
    if (!isWebhookBodyRecord(parsed)) return null;

    if (typeof parsed.data === "string") {
      const nested = parseJsonRecord(parsed.data);
      if (nested) {
        parsed.data = nested;
      }
    }

    return parsed;
  } catch {
    return null;
  }
}

function parseKeyPath(key: string) {
  return key
    .replace(/\]/g, "")
    .split("[")
    .flatMap((segment) => segment.split("."))
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function coerceWebhookValue(value: string): unknown {
  const trimmed = value.trim();
  if (!trimmed) return value;

  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;

  const parsedJson = parseJsonRecord(trimmed);
  if (parsedJson) return parsedJson;

  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return value;
    }
  }

  return value;
}

function assignNestedValue(target: JsonRecord, path: string[], value: unknown) {
  const [head, ...tail] = path;
  if (!head) return;

  if (tail.length === 0) {
    const existing = target[head];
    if (isWebhookBodyRecord(existing) && isWebhookBodyRecord(value)) {
      target[head] = { ...existing, ...value };
      return;
    }

    target[head] = value;
    return;
  }

  const existing = target[head];
  const next = isWebhookBodyRecord(existing) ? existing : {};
  target[head] = next;
  assignNestedValue(next, tail, value);
}

export function formEntriesToJson(entries: Iterable<[string, string]>): JsonRecord {
  const parsed: JsonRecord = {};

  for (const [key, rawValue] of entries) {
    const path = parseKeyPath(key);
    if (path.length === 0) continue;
    assignNestedValue(parsed, path, coerceWebhookValue(rawValue));
  }

  return parsed;
}

export function parseStructuredWebhookBody(rawBody: string, contentType?: string): JsonRecord | null {
  const trimmed = rawBody.trim();
  if (!trimmed) return {};

  const normalizedContentType = contentType?.toLowerCase() ?? "";
  if (normalizedContentType.includes("application/json") || normalizedContentType.includes("+json")) {
    return parseJsonRecord(trimmed);
  }

  const parsedJson = parseJsonRecord(trimmed);
  if (parsedJson) return parsedJson;

  if (
    normalizedContentType.includes("application/x-www-form-urlencoded") ||
    normalizedContentType.includes("text/plain") ||
    trimmed.includes("=")
  ) {
    return formEntriesToJson(new URLSearchParams(trimmed).entries());
  }

  return null;
}
