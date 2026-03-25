type WebhookConfigRecord = Record<string, unknown>;

export const WEBHOOK_FIELD_OPTIONS = [
  { key: "id", label: "Lead ID", description: "Interne lead-ID", internalOnly: false },
  { key: "name", label: "Naam", description: "Volledige naam", internalOnly: false },
  { key: "first_name", label: "Voornaam", description: "Voornaam", internalOnly: false },
  { key: "last_name", label: "Achternaam", description: "Achternaam", internalOnly: false },
  { key: "email", label: "E-mail", description: "E-mailadres", internalOnly: false },
  { key: "phone", label: "Telefoon", description: "Telefoonnummer", internalOnly: false },
  { key: "postcode", label: "Postcode", description: "Postcode", internalOnly: false },
  { key: "product", label: "Sector", description: "Product / sector", internalOnly: false },
  { key: "housing_data", label: "Woningdata", description: "Gestandaardiseerde formulierantwoorden", internalOnly: false },
  { key: "external_lead_id", label: "Extern lead-ID", description: "Lead-ID van de bron indien aanwezig", internalOnly: false },
  { key: "campaign_source", label: "Campagnebron", description: "Interne campagne- of bronlabel", internalOnly: true },
  { key: "tracking_data", label: "Trackingdata", description: "UTM's, platform en advertentievelden", internalOnly: true },
  { key: "source_payload", label: "Bronpayload", description: "Ruwe binnengekomen webhookpayload", internalOnly: true },
  { key: "lead_source_id", label: "Lead source ID", description: "Interne bron-ID", internalOnly: true },
] as const;

export type WebhookPayloadFieldKey = typeof WEBHOOK_FIELD_OPTIONS[number]["key"];
export type WebhookPayloadMode = "legacy" | "selected";

export type WebhookPayloadConfig = {
  included_fields: WebhookPayloadFieldKey[];
  mode: WebhookPayloadMode;
};

const ALL_WEBHOOK_FIELD_KEYS = WEBHOOK_FIELD_OPTIONS.map((field) => field.key);

export const DEFAULT_WEBHOOK_FIELD_KEYS = WEBHOOK_FIELD_OPTIONS
  .filter((field) => !field.internalOnly)
  .map((field) => field.key);

function isRecord(value: unknown): value is WebhookConfigRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeWebhookFieldKeys(value: unknown): WebhookPayloadFieldKey[] {
  if (!Array.isArray(value)) return [];

  return Array.from(
    new Set(
      value.filter((entry): entry is WebhookPayloadFieldKey =>
        typeof entry === "string" && ALL_WEBHOOK_FIELD_KEYS.includes(entry as WebhookPayloadFieldKey),
      ),
    ),
  );
}

export function parseWebhookPayloadConfig(value: unknown): WebhookPayloadConfig {
  const record = isRecord(value) ? value : {};
  const mode = record.mode === "selected" ? "selected" : "legacy";
  const includedFields = normalizeWebhookFieldKeys(record.included_fields);

  return {
    included_fields: includedFields.length > 0 ? includedFields : [...DEFAULT_WEBHOOK_FIELD_KEYS],
    mode,
  };
}

export function serializeWebhookPayloadConfig(config: WebhookPayloadConfig) {
  return {
    included_fields: normalizeWebhookFieldKeys(config.included_fields),
    mode: config.mode,
  };
}

export function resolveIncludedWebhookFields(value: unknown): WebhookPayloadFieldKey[] {
  const config = parseWebhookPayloadConfig(value);
  if (config.mode === "legacy") return [...ALL_WEBHOOK_FIELD_KEYS];
  return config.included_fields.length > 0 ? config.included_fields : [...DEFAULT_WEBHOOK_FIELD_KEYS];
}

export function filterWebhookLeadPayload(
  lead: Record<string, unknown> | null | undefined,
  value: unknown,
) {
  const leadRecord = isRecord(lead) ? lead : {};
  const includedFields = resolveIncludedWebhookFields(value);

  return Object.fromEntries(
    includedFields
      .filter((field) => Object.prototype.hasOwnProperty.call(leadRecord, field))
      .map((field) => [field, leadRecord[field]]),
  );
}

export function getWebhookPayloadConfigSummary(value: unknown) {
  const config = parseWebhookPayloadConfig(value);
  if (config.mode === "legacy") {
    return {
      description: "Alle huidige webhookvelden worden doorgestuurd.",
      label: "Alle velden",
      variant: "secondary" as const,
    };
  }

  const internalFieldsEnabled = config.included_fields.some((field) =>
    WEBHOOK_FIELD_OPTIONS.find((option) => option.key === field)?.internalOnly,
  );

  if (!internalFieldsEnabled && config.included_fields.length === DEFAULT_WEBHOOK_FIELD_KEYS.length) {
    return {
      description: "Alleen klantveilige standaardvelden worden doorgestuurd.",
      label: "Klantveilig",
      variant: "default" as const,
    };
  }

  return {
    description: `${config.included_fields.length} gekozen veld${config.included_fields.length === 1 ? "" : "en"} worden doorgestuurd.`,
    label: "Aangepast",
    variant: "outline" as const,
  };
}
