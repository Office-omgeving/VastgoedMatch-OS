const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen & Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const INTERNAL_EMAIL_KEYS = new Set([
  "ad_hook",
  "adset",
  "adset_id",
  "adset_name",
  "campagne",
  "campaign",
  "campaign_id",
  "campaign_name",
  "creative_id",
  "creative_name",
  "hook_id",
  "hook_name",
  "placement",
]);

const ADDRESS_KEYS = new Set(["straatnaam_en_nummer", "adres", "address", "street_address", "street"]);
const CITY_KEYS = new Set(["city", "stad", "gemeente", "woonplaats", "town"]);

export const DEFAULT_EMAIL_SUBJECT_TEMPLATE = "Nieuwe lead: {{name}} — {{product}}";
export const DEFAULT_EMAIL_BODY_TEMPLATE = [
  "Naam: {{name}}",
  "",
  "E-mail: {{email}}",
  "",
  "Telefoon: {{phone}}",
  "",
  "Adres: {{address}}",
  "",
  "Postcode: {{postcode}}",
  "",
  "Product: {{product}}",
  "",
  "Gegevens:",
  "",
  "{{housing_data}}",
].join("\n");

export type LeadEmailTemplateConfig = {
  by_source?: Record<string, LeadEmailTemplateConfig | null> | null;
  body_template?: string | null;
  subject_template?: string | null;
};

export type LeadEmailPreview = {
  from: string;
  html: string;
  subject: string;
  to: string[];
};

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function toDisplayValue(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

function toTemplateValue(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getRecordValue(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }
  return null;
}

function shouldHideFromOutgoingEmail(key: string): boolean {
  return INTERNAL_EMAIL_KEYS.has(key.trim().toLowerCase());
}

function humanizeFieldLabel(label: string) {
  const normalized = label.replace(/[_-]+/g, " ").trim();
  if (!normalized) return label;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function formatStructuredLines(value: unknown, path: string[] = []): string[] {
  const displayValue = toTemplateValue(value);
  if (displayValue != null) {
    return path.length ? [`${path.join(" ")}: ${displayValue}`] : [displayValue];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => formatStructuredLines(entry, path));
  }

  if (isRecord(value)) {
    return Object.entries(value).flatMap(([key, entry]) =>
      formatStructuredLines(entry, [...path, humanizeFieldLabel(key)])
    );
  }

  const fallback = String(value ?? "").trim();
  if (!fallback) return [];
  return path.length ? [`${path.join(" ")}: ${fallback}`] : [fallback];
}

function formatStructuredBlock(value: unknown) {
  const lines = formatStructuredLines(value);
  return lines.length ? lines.join("\n\n") : "";
}

function renderTemplate(template: string, values: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`{{\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*}}`, "gi"), value);
  }
  return result.replace(/{{\s*[^}]+\s*}}/g, "").replace(/\s+/g, " ").trim();
}

function renderMultilineTemplate(template: string, values: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`{{\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*}}`, "gi"), value);
  }

  return result
    .replace(/{{\s*[^}]+\s*}}/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function collectNestedTemplateValues(prefix: string, value: unknown, values: Record<string, string>) {
  const displayValue = toTemplateValue(value);
  if (displayValue != null) {
    values[prefix] = displayValue;
    return;
  }

  if (Array.isArray(value)) {
    const block = formatStructuredBlock(value);
    if (block) values[prefix] = block;
    return;
  }

  if (!isRecord(value)) return;

  Object.entries(value).forEach(([key, entry]) => {
    collectNestedTemplateValues(`${prefix}.${key}`, entry, values);
  });
}

function buildLeadTemplateValues(lead: Record<string, unknown>) {
  const productValue = typeof lead.product === "string" ? lead.product : "";
  const productLabel = productLabels[productValue] || productValue || "Lead";
  const housingData = isRecord(lead.housing_data) ? lead.housing_data : {};
  const trackingData = isRecord(lead.tracking_data) ? lead.tracking_data : {};
  const sourcePayload = isRecord(lead.source_payload) ? lead.source_payload : {};
  const streetAddress = toDisplayValue(
    getRecordValue(housingData, ["straatnaam_en_nummer", "adres", "address", "street_address", "street"])
  );
  const city = toDisplayValue(
    getRecordValue(housingData, ["city", "stad", "gemeente", "woonplaats", "town"])
  );
  const addressValue = [streetAddress, city].filter((part) => part && part !== "—").join(", ");
  const filteredHousingData = Object.fromEntries(
    Object.entries(housingData).filter(([key]) => !ADDRESS_KEYS.has(key) && !CITY_KEYS.has(key) && !shouldHideFromOutgoingEmail(key))
  );

  const values: Record<string, string> = {
    address: addressValue,
    campaign_source: toDisplayValue(lead.campaign_source),
    city: city,
    email: toDisplayValue(lead.email),
    external_lead_id: toDisplayValue(lead.external_lead_id),
    first_name: toDisplayValue(lead.first_name),
    housing_data: formatStructuredBlock(filteredHousingData),
    housing_data_all: formatStructuredBlock(housingData),
    last_name: toDisplayValue(lead.last_name),
    lead_id: toDisplayValue(lead.id),
    lead_source_id: toDisplayValue(lead.lead_source_id),
    name: toDisplayValue(lead.name),
    phone: toDisplayValue(lead.phone),
    postcode: toDisplayValue(lead.postcode),
    product: productLabel,
    source_payload: formatStructuredBlock(sourcePayload),
    street_address: streetAddress,
    tracking_data: formatStructuredBlock(trackingData),
  };

  collectNestedTemplateValues("housing_data", filteredHousingData, values);
  collectNestedTemplateValues("housing_data_all", housingData, values);
  collectNestedTemplateValues("tracking_data", trackingData, values);
  collectNestedTemplateValues("source_payload", sourcePayload, values);

  return values;
}

function buildEmailBodyHtml(renderedBody: string) {
  const bodyContent = renderedBody
    .split("\n")
    .map((line) => line.trim())
    .map((line) => {
      if (!line) {
        return '<div style="height: 12px;"></div>';
      }

      const colonIndex = line.indexOf(":");
      if (colonIndex > 0 && colonIndex < line.length - 1) {
        const label = line.slice(0, colonIndex + 1);
        const value = line.slice(colonIndex + 1).trim();
        return `<p style="margin: 0; color: #1f2937; line-height: 1.65;"><strong>${escapeHtml(label)}</strong> ${escapeHtml(value)}</p>`;
      }

      return `<p style="margin: 0; color: #1f2937; line-height: 1.65;">${escapeHtml(line)}</p>`;
    })
    .join("");

  return `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #111827;">
      <h2 style="margin: 0 0 20px; color: #111827; border-bottom: 2px solid #22c55e; padding-bottom: 10px;">Nieuwe Lead Ontvangen</h2>
      <div style="border: 1px solid #e5e7eb; border-radius: 18px; background: #ffffff; padding: 20px;">
        ${bodyContent}
      </div>
      <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">
        Dit bericht is automatisch verzonden. Je kan niet antwoorden op dit e-mailadres.
      </p>
    </div>
  `;
}

export function parseLeadEmailTemplateConfig(value: unknown): LeadEmailTemplateConfig {
  if (!isRecord(value)) return {};
  const bySource = isRecord(value.by_source)
    ? Object.fromEntries(
      Object.entries(value.by_source).map(([sourceId, entry]) => [sourceId, parseLeadEmailTemplateConfig(entry)])
    )
    : null;
  return {
    by_source: bySource,
    body_template: typeof value.body_template === "string" ? value.body_template : null,
    subject_template: typeof value.subject_template === "string" ? value.subject_template : null,
  };
}

export function serializeLeadEmailTemplateConfig(config: LeadEmailTemplateConfig) {
  return {
    by_source: config.by_source
      ? Object.fromEntries(
        Object.entries(config.by_source)
          .map(([sourceId, entry]) => [sourceId, serializeLeadEmailTemplateConfig(entry ?? {})])
      )
      : null,
    body_template: config.body_template?.trim() || null,
    subject_template: config.subject_template?.trim() || null,
  };
}

function resolveLeadEmailTemplateVariant(
  config: LeadEmailTemplateConfig | null | undefined,
  lead: Record<string, unknown>,
) {
  const parsedConfig = parseLeadEmailTemplateConfig(config);
  const leadSourceId = typeof lead.lead_source_id === "string" ? lead.lead_source_id : null;
  const sourceVariant = leadSourceId ? parsedConfig.by_source?.[leadSourceId] : null;

  return {
    body_template: sourceVariant?.body_template?.trim() || parsedConfig.body_template?.trim() || DEFAULT_EMAIL_BODY_TEMPLATE,
    subject_template: sourceVariant?.subject_template?.trim() || parsedConfig.subject_template?.trim() || DEFAULT_EMAIL_SUBJECT_TEMPLATE,
  };
}

export function buildLeadEmailPreview(params: {
  emailTemplateConfig?: LeadEmailTemplateConfig | null;
  fromEmail: string;
  fromName: string;
  lead: Record<string, unknown>;
  to: string;
}): LeadEmailPreview {
  const { emailTemplateConfig, fromEmail, fromName, lead, to } = params;
  const values = buildLeadTemplateValues(lead);
  const resolvedTemplate = resolveLeadEmailTemplateVariant(emailTemplateConfig, lead);
  const subjectTemplate = resolvedTemplate.subject_template;
  const bodyTemplate = resolvedTemplate.body_template;
  const renderedBody = renderMultilineTemplate(bodyTemplate, values);
  const subject = renderTemplate(subjectTemplate, values) || DEFAULT_EMAIL_SUBJECT_TEMPLATE;
  const from = `${fromName} <${fromEmail}>`;
  const html = buildEmailBodyHtml(renderedBody);

  return {
    from,
    to: [to],
    subject,
    html,
  };
}
