import { APP_RECORD_NAMESPACE } from "../../../src/lib/supabase-namespace.ts";

type JsonRecord = Record<string, unknown>;

export type TeamleaderConfig = {
  access_token?: string | null;
  account_email?: string | null;
  account_name?: string | null;
  account_uuid?: string | null;
  client_id?: string | null;
  client_secret?: string | null;
  conflict_account_uuid?: string | null;
  conflict_detected_at?: string | null;
  conflict_partner_id?: string | null;
  conflict_partner_name?: string | null;
  conflict_partner_product?: string | null;
  connected_at?: string | null;
  department_id?: string | null;
  deal_title_template?: string | null;
  enabled?: boolean;
  health_status?: TeamleaderConnectionHealthStatus | null;
  last_token_check_at?: string | null;
  last_token_error?: string | null;
  last_token_error_at?: string | null;
  last_token_refresh_at?: string | null;
  oauth_state?: string | null;
  oauth_state_created_at?: string | null;
  phase_id?: string | null;
  reauth_required_at?: string | null;
  remarks_template?: string | null;
  refresh_token?: string | null;
  responsible_user_id?: string | null;
  scopes?: string[] | null;
  source_id?: string | null;
  source_label?: string | null;
  custom_field_mappings?: TeamleaderCustomFieldMapping[] | null;
  token_expires_at?: string | null;
  user_uuid?: string | null;
};

export type TeamleaderConnectionHealthStatus = "healthy" | "refresh_failed" | "reauth_required" | "account_conflict";

export type TeamleaderAccountAssignment = {
  account_uuid: string;
  config: TeamleaderConfig;
  partner_id: string;
  partner_name: string | null;
  products: string[];
};

export type TeamleaderAccountConflict = {
  account_uuid: string;
  conflicting_partner_id: string;
  conflicting_partner_name: string | null;
  conflicting_product: string | null;
};

export type TeamleaderTokenErrorDetails = {
  message: string;
  oauth_error: string | null;
  oauth_error_description: string | null;
  requires_reauth: boolean;
  status: number | null;
};

const TEAMLEADER_CONNECTION_KEYS = [
  "access_token",
  "account_email",
  "account_name",
  "account_uuid",
  "client_id",
  "client_secret",
  "conflict_account_uuid",
  "conflict_detected_at",
  "conflict_partner_id",
  "conflict_partner_name",
  "conflict_partner_product",
  "connected_at",
  "health_status",
  "last_token_check_at",
  "last_token_error",
  "last_token_error_at",
  "last_token_refresh_at",
  "oauth_state",
  "oauth_state_created_at",
  "reauth_required_at",
  "refresh_token",
  "token_expires_at",
  "user_uuid",
] as const;

const TEAMLEADER_DELIVERY_KEYS = [
  "department_id",
  "deal_title_template",
  "enabled",
  "phase_id",
  "remarks_template",
  "responsible_user_id",
  "scopes",
  "source_id",
  "source_label",
  "custom_field_mappings",
] as const;

export type TeamleaderOption = {
  id: string;
  name: string;
};

export type TeamleaderCustomFieldOption = {
  id: string;
  value: string;
};

export type TeamleaderCustomFieldDefinition = {
  configuration?: {
    extra_option_allowed?: boolean;
    options?: TeamleaderCustomFieldOption[];
  };
  context: string;
  group?: string | null;
  id: string;
  label: string;
  required?: boolean;
  type: string;
};

export type TeamleaderCustomFieldMapping = {
  definition_context: string;
  definition_id: string;
  definition_label: string;
  definition_type: string;
  id: string;
  target: "contact" | "deal";
  value_template: string;
};

export type TeamleaderMetadata = {
  account: {
    email: string | null;
    name: string | null;
  };
  custom_fields: TeamleaderCustomFieldDefinition[];
  departments: TeamleaderOption[];
  phases: TeamleaderOption[];
  sources: TeamleaderOption[];
  users: TeamleaderOption[];
};

export type TeamleaderLeadPayload = {
  campaign_source?: string | null;
  external_lead_id?: string | null;
  first_name?: string | null;
  housing_data?: unknown;
  id?: string;
  last_name?: string | null;
  lead_source_id?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  postcode: string;
  product: string;
  source_payload?: unknown;
  tracking_data?: unknown;
};

export type TeamleaderDeliveryResult = {
  contact_id: string | null;
  created_scopes: string[];
  deal_id: string | null;
  request_preview: TeamleaderRequestPreview;
  response: unknown;
};

export type TeamleaderRequestPreview = {
  contact_payload: Record<string, unknown>;
  custom_fields: {
    contact: Array<{ id: string; label: string; type: string; value: unknown }>;
    deal: Array<{ id: string; label: string; type: string; value: unknown }>;
  };
  deal_payload: Record<string, unknown> | null;
  remarks: string;
  title: string;
};

export type TeamleaderTokenIdentity = {
  account_uuid: string | null;
  user_uuid: string | null;
};

type SupabaseLikeClient = {
  from: (table: string) => any;
};

const DEFAULT_SCOPES = ["contacts", "deals"] as const;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeHealthStatus(value: unknown): TeamleaderConnectionHealthStatus | null {
  return value === "healthy" || value === "refresh_failed" || value === "reauth_required" || value === "account_conflict"
    ? value
    : null;
}

function compactObject<T extends JsonRecord>(input: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined && value !== null && value !== "")
  ) as Partial<T>;
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return atob(padded);
}

export function extractTeamleaderTokenIdentity(accessToken: string | null | undefined): TeamleaderTokenIdentity {
  if (!accessToken) {
    return { account_uuid: null, user_uuid: null };
  }

  const parts = accessToken.split(".");
  if (parts.length < 2) {
    return { account_uuid: null, user_uuid: null };
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1]));
    return {
      account_uuid: typeof payload?.account_uuid === "string" ? payload.account_uuid : null,
      user_uuid: typeof payload?.user_uuid === "string" ? payload.user_uuid : null,
    };
  } catch {
    return { account_uuid: null, user_uuid: null };
  }
}

export function withTeamleaderTokenIdentity(config: TeamleaderConfig): TeamleaderConfig {
  if (!config.access_token) return config;
  if (config.account_uuid && config.user_uuid) return config;

  const identity = extractTeamleaderTokenIdentity(config.access_token);
  return {
    ...config,
    account_uuid: config.account_uuid ?? identity.account_uuid,
    user_uuid: config.user_uuid ?? identity.user_uuid,
  };
}

function normalizeScopes(scopes: string[] | null | undefined) {
  const normalized = (scopes ?? [...DEFAULT_SCOPES])
    .map((scope) => scope.trim().toLowerCase())
    .filter(Boolean);

  if (normalized.includes("deals") && !normalized.includes("contacts")) {
    normalized.unshift("contacts");
  }

  return Array.from(new Set(normalized));
}

function normalizeCustomFieldMappings(value: unknown): TeamleaderCustomFieldMapping[] | null {
  if (!Array.isArray(value)) return null;

  return value
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const target = entry.target === "contact" || entry.target === "deal" ? entry.target : null;
      const definitionId = typeof entry.definition_id === "string" ? entry.definition_id.trim() : "";
      if (!target || !definitionId) return null;

      return {
        definition_context: typeof entry.definition_context === "string" ? entry.definition_context : target,
        definition_id: definitionId,
        definition_label: typeof entry.definition_label === "string" ? entry.definition_label : "",
        definition_type: typeof entry.definition_type === "string" ? entry.definition_type : "single_line",
        id: typeof entry.id === "string" && entry.id.trim().length > 0 ? entry.id : crypto.randomUUID(),
        target,
        value_template: typeof entry.value_template === "string" ? entry.value_template : "",
      } satisfies TeamleaderCustomFieldMapping;
    })
    .filter((entry): entry is TeamleaderCustomFieldMapping => Boolean(entry));
}

function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "Lead", lastName: "-" };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "-" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderTemplate(template: string, values: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`{{\\s*${escapeRegExp(key)}\\s*}}`, "gi"), value);
  }
  return result.replace(/{{\s*[^}]+\s*}}/g, "").replace(/\s+/g, " ").trim();
}

function renderMultilineTemplate(template: string, values: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`{{\\s*${escapeRegExp(key)}\\s*}}`, "gi"), value);
  }

  return result
    .replace(/{{\s*[^}]+\s*}}/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toDisplayString(value: unknown) {
  if (value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return null;
}

function humanizeFieldLabel(label: string) {
  const normalized = label.replace(/[_-]+/g, " ").trim();
  if (!normalized) return label;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function formatStructuredLines(value: unknown, path: string[] = []): string[] {
  const displayValue = toDisplayString(value);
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
  return lines.length ? lines.join("\n\n") : null;
}

function collectNestedTemplateValues(prefix: string, value: unknown, values: Record<string, string>) {
  const displayValue = toDisplayString(value);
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

const LEGACY_DEFAULT_REMARKS_TEMPLATE = [
  "Lead: {{name}}",
  "E-mail: {{email}}",
  "Telefoon: {{phone}}",
  "Postcode: {{postcode}}",
  "Product: {{product}}",
  "Campagnebron: {{campaign_source}}",
  "TestAannemer lead-ID: {{lead_id}}",
  "",
  "Extra info:",
  "{{housing_data}}",
  "",
  "Tracking:",
  "{{tracking_data}}",
].join("\n");

const PREVIOUS_DEFAULT_REMARKS_TEMPLATE = [
  "Contactgegevens",
  "Lead: {{name}}",
  "E-mail: {{email}}",
  "Telefoon: {{phone}}",
  "Postcode: {{postcode}}",
  "Product: {{product}}",
  "",
  "Woninggegevens",
  "{{housing_data}}",
  "",
  "Tracking",
  "{{tracking_data}}",
].join("\n");

const DEFAULT_REMARKS_TEMPLATE = [
  "Lead: {{name}}",
  "",
  "E-mail: {{email}}",
  "",
  "Telefoon: {{phone}}",
  "",
  "Postcode: {{postcode}}",
  "",
  "Product: {{product}}",
  "",
  "Woningdata:",
  "{{housing_data}}",
].join("\n");

const TEAMLEADER_TEST_REMARKS_TEMPLATE = [
  "Lead: {{name}}",
  "",
  "E-mail: {{email}}",
  "",
  "Telefoon: {{phone}}",
  "",
  "Adres: {{housing_data.adres}}",
  "",
  "Postcode: {{postcode}}",
  "",
  "Plaats: {{housing_data.plaats}}",
  "",
  "Extra informatie:",
  "{{housing_data.extra_informatie}}",
].join("\n");

const TEAMLEADER_TEST_DEAL_TITLE_TEMPLATE = "Test lead - {{name}} - {{postcode}}";

function normalizeRemarksTemplate(template: string | null | undefined) {
  const trimmed = template?.trim() ?? "";
  if (!trimmed) return null;
  if (trimmed === LEGACY_DEFAULT_REMARKS_TEMPLATE || trimmed === PREVIOUS_DEFAULT_REMARKS_TEMPLATE) {
    return DEFAULT_REMARKS_TEMPLATE;
  }
  return trimmed;
}

function buildLeadSummary(lead: TeamleaderLeadPayload) {
  const housingData = formatStructuredBlock(lead.housing_data);
  const sections = [
    `Lead: ${lead.name}`,
    lead.email ? `E-mail: ${lead.email}` : null,
    lead.phone ? `Telefoon: ${lead.phone}` : null,
    `Postcode: ${lead.postcode}`,
    `Product: ${lead.product}`,
    housingData ? `Woningdata:\n\n${housingData}` : null,
  ].filter(Boolean);

  return sections.join("\n\n");
}

function buildTeamleaderTemplateValues(lead: TeamleaderLeadPayload, config: TeamleaderConfig, partnerName: string) {
  const values = {
    campaign_source: lead.campaign_source ?? "",
    email: lead.email ?? "",
    external_lead_id: lead.external_lead_id ?? "",
    first_name: lead.first_name ?? "",
    housing_data: formatStructuredBlock(lead.housing_data) ?? "",
    last_name: lead.last_name ?? "",
    lead_id: lead.id ?? "",
    lead_source: config.source_label ?? lead.campaign_source ?? "",
    name: lead.name,
    partner: partnerName,
    phone: lead.phone ?? "",
    postcode: lead.postcode,
    product: lead.product,
    source_payload: formatStructuredBlock(lead.source_payload) ?? "",
    tracking_data: formatStructuredBlock(lead.tracking_data) ?? "",
  };

  collectNestedTemplateValues("housing_data", lead.housing_data, values);
  collectNestedTemplateValues("tracking_data", lead.tracking_data, values);
  collectNestedTemplateValues("source_payload", lead.source_payload, values);

  return values;
}

function normalizeCustomFieldValue(
  renderedValue: string,
  mapping: TeamleaderCustomFieldMapping,
): unknown {
  const trimmed = renderedValue.trim();
  if (!trimmed) return null;

  switch (mapping.definition_type) {
    case "integer":
    case "number":
    case "money":
    case "auto_increment": {
      const numeric = Number(trimmed.replace(",", "."));
      return Number.isFinite(numeric) ? numeric : trimmed;
    }
    case "boolean": {
      const normalized = trimmed.toLowerCase();
      if (["true", "1", "yes", "ja"].includes(normalized)) return true;
      if (["false", "0", "no", "nee"].includes(normalized)) return false;
      return trimmed;
    }
    case "multi_select": {
      if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed.map((entry) => String(entry));
          }
        } catch {
          // Fall back to comma-separated parsing.
        }
      }
      return trimmed.split(",").map((entry) => entry.trim()).filter(Boolean);
    }
    case "company":
    case "contact":
    case "product":
    case "user": {
      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (isRecord(parsed) && typeof parsed.id === "string" && typeof parsed.type === "string") {
            return { id: parsed.id, type: parsed.type };
          }
        } catch {
          return trimmed;
        }
      }
      return trimmed;
    }
    default:
      return trimmed;
  }
}

function buildCustomFieldPayload(
  mappings: TeamleaderCustomFieldMapping[] | null | undefined,
  target: "contact" | "deal",
  values: Record<string, string>,
) {
  return (mappings ?? [])
    .filter((mapping) => mapping.target === target)
    .map((mapping) => {
      const renderedValue = renderTemplate(mapping.value_template ?? "", values);
      const value = normalizeCustomFieldValue(renderedValue, mapping);
      if (value == null) return null;

      return {
        id: mapping.definition_id,
        label: mapping.definition_label,
        type: mapping.definition_type,
        value,
      };
    })
    .filter((entry): entry is { id: string; label: string; type: string; value: unknown } => Boolean(entry));
}

export function buildTeamleaderRequestPreview({
  config,
  lead,
  partnerName,
}: {
  config: TeamleaderConfig;
  lead: TeamleaderLeadPayload;
  partnerName: string;
}): TeamleaderRequestPreview {
  const derivedName = splitName(lead.name);
  const firstName = lead.first_name?.trim() || derivedName.firstName;
  const lastName = lead.last_name?.trim() || derivedName.lastName;
  const summary = buildLeadSummary(lead);
  const templateValues = buildTeamleaderTemplateValues(lead, config, partnerName);
  const remarksTemplate = normalizeRemarksTemplate(config.remarks_template) ?? DEFAULT_REMARKS_TEMPLATE;
  const remarks = renderMultilineTemplate(remarksTemplate, templateValues) || summary;
  const titleTemplate = config.deal_title_template?.trim() || "{{product}} lead - {{name}} - {{postcode}}";
  const title = renderTemplate(titleTemplate, {
    campaign_source: lead.campaign_source ?? "",
    lead_source: config.source_label ?? lead.campaign_source ?? "",
    name: lead.name,
    partner: partnerName,
    postcode: lead.postcode,
    product: lead.product,
  }) || `${lead.product} lead - ${lead.name}`;

  const contactCustomFields = buildCustomFieldPayload(config.custom_field_mappings, "contact", templateValues);
  const dealCustomFields = buildCustomFieldPayload(config.custom_field_mappings, "deal", templateValues);
  const normalizedScopes = normalizeScopes(config.scopes);
  const shouldCreateDeal = normalizedScopes.includes("deals");

  const contactPayload = compactObject({
    first_name: firstName,
    last_name: lastName,
    emails: lead.email ? [{ type: "primary", email: lead.email }] : undefined,
    telephones: lead.phone ? [{ type: "mobile", number: lead.phone }] : undefined,
    remarks,
    custom_fields: contactCustomFields.length
      ? contactCustomFields.map(({ id, value }) => ({ id, value }))
      : undefined,
  }) as Record<string, unknown>;

  const dealPayload = shouldCreateDeal
    ? compactObject({
        title,
        summary: remarks,
        source_id: config.source_id ?? undefined,
        department_id: config.department_id ?? undefined,
        responsible_user_id: config.responsible_user_id ?? undefined,
        phase_id: config.phase_id ?? undefined,
        lead: {
          customer: {
            type: "contact",
            id: "__CONTACT_ID__",
          },
        },
        custom_fields: dealCustomFields.length
          ? dealCustomFields.map(({ id, value }) => ({ id, value }))
          : undefined,
      }) as Record<string, unknown>
    : null;

  return {
    contact_payload: contactPayload,
    custom_fields: {
      contact: contactCustomFields,
      deal: dealCustomFields,
    },
    deal_payload: dealPayload,
    remarks,
    title,
  };
}

export function getTeamleaderRedirectUri() {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/teamleader-oauth?action=callback`;
}

export function parseTeamleaderConfig(value: unknown): TeamleaderConfig {
  if (!isRecord(value)) return {};
  return {
    access_token: typeof value.access_token === "string" ? value.access_token : null,
    account_email: typeof value.account_email === "string" ? value.account_email : null,
    account_name: typeof value.account_name === "string" ? value.account_name : null,
    account_uuid: typeof value.account_uuid === "string" ? value.account_uuid : null,
    client_id: typeof value.client_id === "string" ? value.client_id : null,
    client_secret: typeof value.client_secret === "string" ? value.client_secret : null,
    conflict_account_uuid: typeof value.conflict_account_uuid === "string" ? value.conflict_account_uuid : null,
    conflict_detected_at: typeof value.conflict_detected_at === "string" ? value.conflict_detected_at : null,
    conflict_partner_id: typeof value.conflict_partner_id === "string" ? value.conflict_partner_id : null,
    conflict_partner_name: typeof value.conflict_partner_name === "string" ? value.conflict_partner_name : null,
    conflict_partner_product: typeof value.conflict_partner_product === "string" ? value.conflict_partner_product : null,
    connected_at: typeof value.connected_at === "string" ? value.connected_at : null,
    department_id: typeof value.department_id === "string" ? value.department_id : null,
    deal_title_template: typeof value.deal_title_template === "string" ? value.deal_title_template : null,
    enabled: value.enabled === true,
    health_status: normalizeHealthStatus(value.health_status),
    last_token_check_at: typeof value.last_token_check_at === "string" ? value.last_token_check_at : null,
    last_token_error: typeof value.last_token_error === "string" ? value.last_token_error : null,
    last_token_error_at: typeof value.last_token_error_at === "string" ? value.last_token_error_at : null,
    last_token_refresh_at: typeof value.last_token_refresh_at === "string" ? value.last_token_refresh_at : null,
    oauth_state: typeof value.oauth_state === "string" ? value.oauth_state : null,
    oauth_state_created_at: typeof value.oauth_state_created_at === "string" ? value.oauth_state_created_at : null,
    phase_id: typeof value.phase_id === "string" ? value.phase_id : null,
    reauth_required_at: typeof value.reauth_required_at === "string" ? value.reauth_required_at : null,
    remarks_template: normalizeRemarksTemplate(typeof value.remarks_template === "string" ? value.remarks_template : null),
    refresh_token: typeof value.refresh_token === "string" ? value.refresh_token : null,
    responsible_user_id: typeof value.responsible_user_id === "string" ? value.responsible_user_id : null,
    scopes: Array.isArray(value.scopes) ? value.scopes.filter((entry): entry is string => typeof entry === "string") : null,
    source_id: typeof value.source_id === "string" ? value.source_id : null,
    source_label: typeof value.source_label === "string" ? value.source_label : null,
    custom_field_mappings: normalizeCustomFieldMappings(value.custom_field_mappings),
    token_expires_at: typeof value.token_expires_at === "string" ? value.token_expires_at : null,
    user_uuid: typeof value.user_uuid === "string" ? value.user_uuid : null,
  };
}

export function serializeTeamleaderConfig(config: TeamleaderConfig) {
  return compactObject({
    access_token: config.access_token ?? null,
    account_email: config.account_email ?? null,
    account_name: config.account_name ?? null,
    account_uuid: config.account_uuid ?? null,
    client_id: config.client_id ?? null,
    client_secret: config.client_secret ?? null,
    conflict_account_uuid: config.conflict_account_uuid ?? null,
    conflict_detected_at: config.conflict_detected_at ?? null,
    conflict_partner_id: config.conflict_partner_id ?? null,
    conflict_partner_name: config.conflict_partner_name ?? null,
    conflict_partner_product: config.conflict_partner_product ?? null,
    connected_at: config.connected_at ?? null,
    department_id: config.department_id ?? null,
    deal_title_template: config.deal_title_template ?? null,
    enabled: config.enabled ?? false,
    health_status: config.health_status ?? null,
    last_token_check_at: config.last_token_check_at ?? null,
    last_token_error: config.last_token_error ?? null,
    last_token_error_at: config.last_token_error_at ?? null,
    last_token_refresh_at: config.last_token_refresh_at ?? null,
    oauth_state: config.oauth_state ?? null,
    oauth_state_created_at: config.oauth_state_created_at ?? null,
    phase_id: config.phase_id ?? null,
    reauth_required_at: config.reauth_required_at ?? null,
    remarks_template: config.remarks_template ?? null,
    refresh_token: config.refresh_token ?? null,
    responsible_user_id: config.responsible_user_id ?? null,
    scopes: normalizeScopes(config.scopes),
    source_id: config.source_id ?? null,
    source_label: config.source_label ?? null,
    custom_field_mappings: config.custom_field_mappings ?? null,
    token_expires_at: config.token_expires_at ?? null,
    user_uuid: config.user_uuid ?? null,
  });
}

function hasConnectionData(config: TeamleaderConfig) {
  return Boolean(
    config.access_token ||
      config.refresh_token ||
      config.client_id ||
      config.client_secret ||
      config.account_email ||
      config.account_name ||
      config.account_uuid ||
      config.user_uuid,
  );
}

export function extractTeamleaderConnectionConfig(config: TeamleaderConfig): TeamleaderConfig {
  return compactObject(
    Object.fromEntries(
      TEAMLEADER_CONNECTION_KEYS.map((key) => [key, config[key]])
    ) as JsonRecord,
  ) as TeamleaderConfig;
}

export function extractTeamleaderDeliveryConfig(config: TeamleaderConfig): TeamleaderConfig {
  return compactObject(
    Object.fromEntries(
      TEAMLEADER_DELIVERY_KEYS.map((key) => [key, config[key]])
    ) as JsonRecord,
  ) as TeamleaderConfig;
}

export function mergeTeamleaderConfigs(connectionConfig: TeamleaderConfig, deliveryConfig: TeamleaderConfig): TeamleaderConfig {
  const deliveryOverrides = extractTeamleaderDeliveryConfig(deliveryConfig);
  return {
    ...connectionConfig,
    ...deliveryOverrides,
    scopes: normalizeScopes(deliveryOverrides.scopes ?? connectionConfig.scopes),
    enabled: deliveryOverrides.enabled ?? false,
  };
}

export function resolveTeamleaderConnectionConfig(
  partnerConnectionValue: unknown,
  legacyProductValue?: unknown,
): TeamleaderConfig {
  const partnerConfig = parseTeamleaderConfig(partnerConnectionValue);
  if (hasConnectionData(partnerConfig)) {
    return partnerConfig;
  }

  return extractTeamleaderConnectionConfig(parseTeamleaderConfig(legacyProductValue));
}

export function buildTeamleaderAuthorizeUrl(config: TeamleaderConfig, state: string) {
  if (!config.client_id) {
    throw new Error("Teamleader client ID ontbreekt");
  }

  const url = new URL("https://focus.teamleader.eu/oauth2/authorize");
  url.searchParams.set("client_id", config.client_id);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", getTeamleaderRedirectUri());
  url.searchParams.set("scope", normalizeScopes(config.scopes).join(" "));
  url.searchParams.set("state", state);
  return url.toString();
}

class TeamleaderTokenRequestError extends Error {
  oauth_error: string | null;
  oauth_error_description: string | null;
  requires_reauth: boolean;
  status: number;

  constructor(details: TeamleaderTokenErrorDetails) {
    super(details.message);
    this.name = "TeamleaderTokenRequestError";
    this.oauth_error = details.oauth_error;
    this.oauth_error_description = details.oauth_error_description;
    this.requires_reauth = details.requires_reauth;
    this.status = details.status ?? 0;
  }
}

export function getTeamleaderTokenErrorDetails(error: unknown): TeamleaderTokenErrorDetails {
  if (error instanceof TeamleaderTokenRequestError) {
    return {
      message: error.message,
      oauth_error: error.oauth_error,
      oauth_error_description: error.oauth_error_description,
      requires_reauth: error.requires_reauth,
      status: error.status,
    };
  }

  return {
    message: error instanceof Error ? error.message : String(error),
    oauth_error: null,
    oauth_error_description: null,
    requires_reauth: false,
    status: null,
  };
}

export function markTeamleaderConnectionHealthy(
  config: TeamleaderConfig,
  options?: {
    checkedAt?: string;
    refreshedAt?: string | null;
  },
): TeamleaderConfig {
  const checkedAt = options?.checkedAt ?? new Date().toISOString();
  return {
    ...config,
    health_status: "healthy",
    conflict_account_uuid: null,
    conflict_detected_at: null,
    conflict_partner_id: null,
    conflict_partner_name: null,
    conflict_partner_product: null,
    last_token_check_at: checkedAt,
    last_token_error: null,
    last_token_error_at: null,
    last_token_refresh_at: options?.refreshedAt ?? config.last_token_refresh_at ?? null,
    reauth_required_at: null,
  };
}

export function buildTeamleaderAccountConflictMessage(conflict: TeamleaderAccountConflict) {
  const partnerName = conflict.conflicting_partner_name ?? "andere partner";
  const product = conflict.conflicting_product ?? "andere sector";
  return `Teamleader-accountconflict: deze account is al gekoppeld aan ${partnerName} (${product}).`;
}

export function getTeamleaderAccountConflictPublicMessage() {
  return "Deze Teamleader-account is al gekoppeld aan een andere partner. Gebruik de juiste Teamleader-omgeving of neem contact op met VastgoedMatch OS.";
}

export function markTeamleaderConnectionConflict(
  config: TeamleaderConfig,
  conflict: TeamleaderAccountConflict,
  detectedAt = new Date().toISOString(),
): TeamleaderConfig {
  return {
    ...config,
    conflict_account_uuid: conflict.account_uuid,
    conflict_detected_at: detectedAt,
    conflict_partner_id: conflict.conflicting_partner_id,
    conflict_partner_name: conflict.conflicting_partner_name,
    conflict_partner_product: conflict.conflicting_product,
    health_status: "account_conflict",
    last_token_check_at: detectedAt,
    last_token_error: buildTeamleaderAccountConflictMessage(conflict),
    last_token_error_at: detectedAt,
    reauth_required_at: null,
  };
}

export function markTeamleaderConnectionIssue(
  config: TeamleaderConfig,
  error: unknown,
  attemptedAt = new Date().toISOString(),
): TeamleaderConfig {
  const details = getTeamleaderTokenErrorDetails(error);
  const requiresReauth = details.requires_reauth;

  return {
    ...config,
    conflict_account_uuid: null,
    conflict_detected_at: null,
    conflict_partner_id: null,
    conflict_partner_name: null,
    conflict_partner_product: null,
    health_status: requiresReauth ? "reauth_required" : "refresh_failed",
    last_token_check_at: attemptedAt,
    last_token_error: details.message,
    last_token_error_at: attemptedAt,
    reauth_required_at: requiresReauth ? attemptedAt : config.reauth_required_at ?? null,
  };
}

export async function fetchTeamleaderAccountAssignments(
  serviceClient: SupabaseLikeClient,
  excludePartnerId?: string,
): Promise<TeamleaderAccountAssignment[]> {
  let query = serviceClient
    .from("partners")
    .select("id, name, teamleader_connection_config, partner_products(product)")
    .eq("app_namespace", APP_RECORD_NAMESPACE);

  if (excludePartnerId) {
    query = query.neq("id", excludePartnerId);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (Array.isArray(data) ? data : [])
    .map((entry) => {
      if (!isRecord(entry) || typeof entry.id !== "string") {
        return null;
      }

      const config = withTeamleaderTokenIdentity(resolveTeamleaderConnectionConfig(entry.teamleader_connection_config));
      if (!config.account_uuid) {
        return null;
      }

      const products = Array.isArray(entry.partner_products)
        ? entry.partner_products
            .filter((product): product is { product?: unknown } => isRecord(product))
            .map((product) => (typeof product.product === "string" ? product.product : null))
            .filter((product): product is string => Boolean(product))
        : [];

      return {
        account_uuid: config.account_uuid,
        config,
        partner_id: entry.id,
        partner_name: typeof entry.name === "string" ? entry.name : null,
        products,
      } satisfies TeamleaderAccountAssignment;
    })
    .filter((entry): entry is TeamleaderAccountAssignment => Boolean(entry));
}

export async function findTeamleaderAccountConflict(
  serviceClient: SupabaseLikeClient,
  partnerId: string,
  accountUuid: string,
): Promise<TeamleaderAccountConflict | null> {
  const assignments = await fetchTeamleaderAccountAssignments(serviceClient, partnerId);
  const conflict = assignments.find((entry) => entry.account_uuid === accountUuid);

  if (!conflict) {
    return null;
  }

  return {
    account_uuid: accountUuid,
    conflicting_partner_id: conflict.partner_id,
    conflicting_partner_name: conflict.partner_name,
    conflicting_product: conflict.products[0] ?? null,
  };
}

export async function listTeamleaderAccountConflictGroups(
  serviceClient: SupabaseLikeClient,
): Promise<TeamleaderAccountAssignment[][]> {
  const assignments = await fetchTeamleaderAccountAssignments(serviceClient);
  const grouped = new Map<string, TeamleaderAccountAssignment[]>();

  for (const assignment of assignments) {
    const current = grouped.get(assignment.account_uuid) ?? [];
    current.push(assignment);
    grouped.set(assignment.account_uuid, current);
  }

  return Array.from(grouped.values())
    .filter((group) => group.length > 1)
    .sort((left, right) => left[0].account_uuid.localeCompare(right[0].account_uuid));
}

async function requestToken(payload: JsonRecord) {
  const response = await fetch("https://focus.teamleader.eu/oauth2/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const oauthError = isRecord(body) && typeof body.error === "string" ? body.error : null;
    const oauthDescription = isRecord(body) && typeof body.error_description === "string"
      ? body.error_description
      : null;
    throw new TeamleaderTokenRequestError({
      message: oauthDescription ?? oauthError ?? `Token request failed (${response.status})`,
      oauth_error: oauthError,
      oauth_error_description: oauthDescription,
      requires_reauth: oauthError === "invalid_grant",
      status: response.status,
    });
  }

  return body;
}

export async function exchangeTeamleaderCode(config: TeamleaderConfig, code: string) {
  if (!config.client_id || !config.client_secret) {
    throw new Error("Teamleader client credentials ontbreken");
  }

  return requestToken({
    client_id: config.client_id,
    client_secret: config.client_secret,
    code,
    grant_type: "authorization_code",
    redirect_uri: getTeamleaderRedirectUri(),
  });
}

export async function refreshTeamleaderToken(config: TeamleaderConfig) {
  if (!config.client_id || !config.client_secret || !config.refresh_token) {
    throw new Error("Teamleader refresh token of client credentials ontbreken");
  }

  return requestToken({
    client_id: config.client_id,
    client_secret: config.client_secret,
    grant_type: "refresh_token",
    refresh_token: config.refresh_token,
  });
}

export function mergeTeamleaderTokenData(config: TeamleaderConfig, tokenData: unknown): TeamleaderConfig {
  const record = isRecord(tokenData) ? tokenData : {};
  const expiresIn = typeof record.expires_in === "number" ? record.expires_in : Number(record.expires_in ?? 0);
  const nextAccessToken = typeof record.access_token === "string" ? record.access_token : config.access_token ?? null;
  const identity = extractTeamleaderTokenIdentity(nextAccessToken);

  return {
    ...config,
    access_token: nextAccessToken,
    account_uuid: identity.account_uuid ?? config.account_uuid ?? null,
    refresh_token: typeof record.refresh_token === "string" ? record.refresh_token : config.refresh_token ?? null,
    token_expires_at: Number.isFinite(expiresIn) && expiresIn > 0
      ? new Date(Date.now() + expiresIn * 1000).toISOString()
      : config.token_expires_at ?? null,
    user_uuid: identity.user_uuid ?? config.user_uuid ?? null,
  };
}

export async function teamleaderApiCall<T = unknown>({
  accessToken,
  path,
  body,
}: {
  accessToken: string;
  path: string;
  body?: unknown;
}): Promise<T> {
  const response = await fetch(`https://api.focus.teamleader.eu${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body ?? {}),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorMessage = isRecord(payload) && Array.isArray(payload.errors) && payload.errors.length > 0
      ? payload.errors.map((entry) => (isRecord(entry) && typeof entry.title === "string" ? entry.title : JSON.stringify(entry))).join(", ")
      : isRecord(payload) && typeof payload.message === "string"
        ? payload.message
        : `Teamleader API call failed (${response.status})`;
    throw new Error(errorMessage);
  }

  return payload as T;
}

function extractDataArray(payload: unknown) {
  if (!isRecord(payload)) return [];
  const data = payload.data;
  return Array.isArray(data) ? data : [];
}

function extractId(payload: unknown) {
  if (!isRecord(payload)) return null;
  if (typeof payload.id === "string") return payload.id;
  if (isRecord(payload.data) && typeof payload.data.id === "string") return payload.data.id;
  return null;
}

export async function fetchTeamleaderMetadata(accessToken: string, scopes?: string[] | null): Promise<TeamleaderMetadata> {
  const normalizedScopes = normalizeScopes(scopes);
  const includesDeals = normalizedScopes.includes("deals");

  const [accountPayload, usersPayload, phasesPayload, sourcesPayload, departmentsPayload, customFieldsPayload] = await Promise.all([
    teamleaderApiCall({ accessToken, path: "/users.me", body: {} }),
    teamleaderApiCall({ accessToken, path: "/users.list", body: { filter: { status: ["active"] } } }),
    includesDeals ? teamleaderApiCall({ accessToken, path: "/dealPhases.list", body: {} }) : Promise.resolve({ data: [] }),
    includesDeals ? teamleaderApiCall({ accessToken, path: "/dealSources.list", body: {} }) : Promise.resolve({ data: [] }),
    includesDeals
      ? teamleaderApiCall({ accessToken, path: "/departments.list", body: { filter: { status: ["active"] } } })
      : Promise.resolve({ data: [] }),
    teamleaderApiCall({
      accessToken,
      path: "/customFieldDefinitions.list",
      body: { page: { number: 1, size: 100 } },
    }).catch(() => ({ data: [] })),
  ]);

  const accountData = isRecord(accountPayload) && isRecord(accountPayload.data) ? accountPayload.data : {};
  const accountName = [
    typeof accountData.first_name === "string" ? accountData.first_name : "",
    typeof accountData.last_name === "string" ? accountData.last_name : "",
  ].filter(Boolean).join(" ").trim() || (typeof accountData.name === "string" ? accountData.name : null);

  return {
    account: {
      email: typeof accountData.email === "string" ? accountData.email : null,
      name: accountName || null,
    },
    custom_fields: extractDataArray(customFieldsPayload)
      .map((item) => {
        if (!isRecord(item) || typeof item.id !== "string" || typeof item.context !== "string" || typeof item.label !== "string" || typeof item.type !== "string") {
          return null;
        }

        const configuration = isRecord(item.configuration) ? item.configuration : null;
        const options = configuration && Array.isArray(configuration.options)
          ? configuration.options
              .map((option) => isRecord(option) && typeof option.id === "string" && typeof option.value === "string"
                ? { id: option.id, value: option.value }
                : null)
              .filter((option): option is TeamleaderCustomFieldOption => Boolean(option))
          : [];

        return {
          configuration: configuration
            ? {
                extra_option_allowed: configuration.extra_option_allowed === true,
                options,
              }
            : undefined,
          context: item.context,
          group: typeof item.group === "string" ? item.group : null,
          id: item.id,
          label: item.label,
          required: item.required === true,
          type: item.type,
        } satisfies TeamleaderCustomFieldDefinition;
      })
      .filter((item): item is TeamleaderCustomFieldDefinition => Boolean(item)),
    departments: extractDataArray(departmentsPayload)
      .map((item) => isRecord(item) ? {
        id: typeof item.id === "string" ? item.id : "",
        name: typeof item.name === "string" ? item.name : "",
      } : null)
      .filter((item): item is TeamleaderOption => Boolean(item?.id && item.name)),
    phases: extractDataArray(phasesPayload)
      .map((item) => isRecord(item) ? {
        id: typeof item.id === "string" ? item.id : "",
        name: typeof item.name === "string" ? item.name : "",
      } : null)
      .filter((item): item is TeamleaderOption => Boolean(item?.id && item.name)),
    sources: extractDataArray(sourcesPayload)
      .map((item) => isRecord(item) ? {
        id: typeof item.id === "string" ? item.id : "",
        name: typeof item.name === "string" ? item.name : "",
      } : null)
      .filter((item): item is TeamleaderOption => Boolean(item?.id && item.name)),
    users: extractDataArray(usersPayload)
      .map((item) => isRecord(item) ? {
        id: typeof item.id === "string" ? item.id : "",
        name: [
          typeof item.first_name === "string" ? item.first_name : "",
          typeof item.last_name === "string" ? item.last_name : "",
        ].filter(Boolean).join(" ").trim() || (typeof item.email === "string" ? item.email : ""),
      } : null)
      .filter((item): item is TeamleaderOption => Boolean(item?.id && item.name)),
  };
}

export async function deliverLeadToTeamleader({
  accessToken,
  config,
  lead,
  partnerName,
}: {
  accessToken: string;
  config: TeamleaderConfig;
  lead: TeamleaderLeadPayload;
  partnerName: string;
}): Promise<TeamleaderDeliveryResult> {
  const normalizedScopes = normalizeScopes(config.scopes);
  const shouldCreateContact = normalizedScopes.includes("contacts");
  const shouldCreateDeal = normalizedScopes.includes("deals");

  if (!shouldCreateContact) {
    throw new Error("Selecteer minstens de Teamleader-scope Contacts");
  }

  const requestPreview = buildTeamleaderRequestPreview({ config, lead, partnerName });
  const contactPayload = requestPreview.contact_payload;

  const contactResponse = await teamleaderApiCall({
    accessToken,
    path: "/contacts.add",
    body: contactPayload,
  });
  const contactId = extractId(contactResponse);

  if (!contactId) {
    throw new Error("Teamleader contact kon niet worden aangemaakt");
  }

  let dealId: string | null = null;
  let dealResponse: unknown = null;

  if (shouldCreateDeal) {
    const dealPayload = compactObject({
      ...(requestPreview.deal_payload ?? {}),
      lead: {
        customer: {
          type: "contact",
          id: contactId,
        },
      },
    });

    dealResponse = await teamleaderApiCall({
      accessToken,
      path: "/deals.create",
      body: dealPayload,
    });
    dealId = extractId(dealResponse);

    if (!dealId) {
      throw new Error("Teamleader deal kon niet worden aangemaakt");
    }
  }

  return {
    contact_id: contactId,
    created_scopes: [
      "contacts",
      ...(shouldCreateDeal ? ["deals"] : []),
    ],
    deal_id: dealId,
    request_preview: requestPreview,
    response: {
      contact: contactResponse,
      deal: dealResponse,
    },
  };
}

function buildSampleHousingData(product: string) {
  switch (product) {
    case "dakwerken":
      return {
        straatnaam_en_nummer: "Voorbeeldlaan 14",
        city: "Gent",
        daktype: "Hellend dak",
        project: "Dakrenovatie",
      };
    case "gevelwerken":
      return {
        straatnaam_en_nummer: "Voorbeeldlaan 14",
        city: "Gent",
        geveltype: "Crepi",
        project: "Gevelisolatie",
      };
    case "ramen_en_deuren":
      return {
        straatnaam_en_nummer: "Voorbeeldlaan 14",
        city: "Gent",
        materiaal: "PVC",
        project: "Ramen vervangen",
      };
    case "vochtbestrijding":
      return {
        straatnaam_en_nummer: "Voorbeeldlaan 14",
        city: "Gent",
        "Waar bevindt zich het vochtprobleem": "Kelder",
        probleemtype: "Opstijgend vocht",
      };
    default:
      return {
        straatnaam_en_nummer: "Voorbeeldlaan 14",
        city: "Gent",
        project: "Voorbeeldproject",
      };
  }
}

export function buildTeamleaderTestLead(_product: string): TeamleaderLeadPayload {
  return {
    campaign_source: "Teamleader connectiviteitstest",
    email: "dummy.lead@example.be",
    external_lead_id: "teamleader_connectivity_test",
    first_name: "Dummy",
    housing_data: {
      adres: "Voorbeeldstraat 12",
      plaats: "Brussel",
      extra_informatie: "Dummy lead om contact- en dealcreatie in Teamleader te testen.",
    },
    id: crypto.randomUUID(),
    last_name: "Lead",
    name: "Dummy Lead",
    phone: "+32470123456",
    postcode: "1000",
    product: "Test lead",
    source_payload: {
      adres: "Voorbeeldstraat 12",
      postcode: "1000",
      plaats: "Brussel",
      note: "Aangemaakt via Teamleader testknop",
    },
    tracking_data: {
      source: "teamleader-test",
      utm_campaign: "teamleader-preview",
    },
  };
}

export function buildTeamleaderTestConfig(config: TeamleaderConfig): TeamleaderConfig {
  return {
    ...config,
    deal_title_template: TEAMLEADER_TEST_DEAL_TITLE_TEMPLATE,
    remarks_template: TEAMLEADER_TEST_REMARKS_TEMPLATE,
  };
}
