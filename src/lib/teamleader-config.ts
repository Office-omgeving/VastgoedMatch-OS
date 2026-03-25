import type { Json } from "@/integrations/supabase/types";

type TeamleaderConfigRecord = Record<string, unknown>;

export type TeamleaderConnectionHealthStatus = "healthy" | "refresh_failed" | "reauth_required" | "account_conflict";

export type TeamleaderCustomFieldMapping = {
  definition_context: string;
  definition_id: string;
  definition_label: string;
  definition_type: string;
  id: string;
  target: "contact" | "deal";
  value_template: string;
};

export type TeamleaderSharedConfig = {
  access_token: string;
  account_email: string;
  account_name: string;
  account_uuid: string;
  client_id: string;
  client_secret: string;
  conflict_account_uuid: string;
  conflict_detected_at: string;
  conflict_partner_id: string;
  conflict_partner_name: string;
  conflict_partner_product: string;
  connected_at: string;
  health_status: TeamleaderConnectionHealthStatus | "";
  last_token_check_at: string;
  last_token_error: string;
  last_token_error_at: string;
  last_token_refresh_at: string;
  oauth_state: string;
  oauth_state_created_at: string;
  reauth_required_at: string;
  refresh_token: string;
  token_expires_at: string;
  user_uuid: string;
};

export type TeamleaderDeliveryConfig = {
  custom_field_mappings: TeamleaderCustomFieldMapping[];
  deal_title_template: string;
  department_id: string;
  enabled: boolean;
  phase_id: string;
  remarks_template: string;
  responsible_user_id: string;
  scopes: string[];
  source_id: string;
  source_label: string;
};

const SHARED_KEYS = [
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

const DEFAULT_DELIVERY_SCOPES = ["contacts", "deals"];

function isRecord(value: unknown): value is TeamleaderConfigRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function normalizeHealthStatus(value: unknown): TeamleaderConnectionHealthStatus | "" {
  return value === "healthy" || value === "refresh_failed" || value === "reauth_required" || value === "account_conflict"
    ? value
    : "";
}

function normalizeScopes(value: unknown) {
  if (!Array.isArray(value)) return [...DEFAULT_DELIVERY_SCOPES];
  const normalized = value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (normalized.includes("deals") && !normalized.includes("contacts")) {
    normalized.unshift("contacts");
  }

  return Array.from(new Set(normalized));
}

function normalizeCustomFieldMappings(value: unknown) {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const target = entry.target === "contact" || entry.target === "deal" ? entry.target : null;
      const definitionId = normalizeString(entry.definition_id);
      if (!target || !definitionId) return null;

      return {
        definition_context: normalizeString(entry.definition_context) || target,
        definition_id: definitionId,
        definition_label: normalizeString(entry.definition_label),
        definition_type: normalizeString(entry.definition_type) || "single_line",
        id: normalizeString(entry.id) || crypto.randomUUID(),
        target,
        value_template: normalizeString(entry.value_template),
      } satisfies TeamleaderCustomFieldMapping;
    })
    .filter((entry): entry is TeamleaderCustomFieldMapping => Boolean(entry));
}

export function parseTeamleaderSharedConfig(value: Json | unknown): TeamleaderSharedConfig {
  const record = isRecord(value) ? value : {};
  return {
    access_token: normalizeString(record.access_token),
    account_email: normalizeString(record.account_email),
    account_name: normalizeString(record.account_name),
    account_uuid: normalizeString(record.account_uuid),
    client_id: normalizeString(record.client_id),
    client_secret: normalizeString(record.client_secret),
    conflict_account_uuid: normalizeString(record.conflict_account_uuid),
    conflict_detected_at: normalizeString(record.conflict_detected_at),
    conflict_partner_id: normalizeString(record.conflict_partner_id),
    conflict_partner_name: normalizeString(record.conflict_partner_name),
    conflict_partner_product: normalizeString(record.conflict_partner_product),
    connected_at: normalizeString(record.connected_at),
    health_status: normalizeHealthStatus(record.health_status),
    last_token_check_at: normalizeString(record.last_token_check_at),
    last_token_error: normalizeString(record.last_token_error),
    last_token_error_at: normalizeString(record.last_token_error_at),
    last_token_refresh_at: normalizeString(record.last_token_refresh_at),
    oauth_state: normalizeString(record.oauth_state),
    oauth_state_created_at: normalizeString(record.oauth_state_created_at),
    reauth_required_at: normalizeString(record.reauth_required_at),
    refresh_token: normalizeString(record.refresh_token),
    token_expires_at: normalizeString(record.token_expires_at),
    user_uuid: normalizeString(record.user_uuid),
  };
}

export function parseTeamleaderDeliveryConfig(value: Json | unknown): TeamleaderDeliveryConfig {
  const record = isRecord(value) ? value : {};
  return {
    custom_field_mappings: normalizeCustomFieldMappings(record.custom_field_mappings),
    deal_title_template: normalizeString(record.deal_title_template),
    department_id: normalizeString(record.department_id),
    enabled: record.enabled === true,
    phase_id: normalizeString(record.phase_id),
    remarks_template: normalizeString(record.remarks_template),
    responsible_user_id: normalizeString(record.responsible_user_id),
    scopes: normalizeScopes(record.scopes),
    source_id: normalizeString(record.source_id),
    source_label: normalizeString(record.source_label),
  };
}

export function resolveTeamleaderSharedConfig(
  partnerConnectionConfig: Json | unknown,
  legacyProductConfig?: Json | unknown,
): TeamleaderSharedConfig {
  const partnerConfig = parseTeamleaderSharedConfig(partnerConnectionConfig);
  const hasPartnerConnection = SHARED_KEYS.some((key) => partnerConfig[key].trim().length > 0);

  if (hasPartnerConnection) {
    return partnerConfig;
  }

  return parseTeamleaderSharedConfig(legacyProductConfig);
}

export function serializeTeamleaderSharedConfig(config: TeamleaderSharedConfig): Json {
  return Object.fromEntries(
    SHARED_KEYS
      .map((key) => [key, config[key].trim() || null])
      .filter(([, value]) => value !== null),
  );
}

export function serializeTeamleaderDeliveryConfig(config: TeamleaderDeliveryConfig): Json {
  return {
    custom_field_mappings: config.custom_field_mappings,
    deal_title_template: config.deal_title_template.trim() || null,
    department_id: config.department_id || null,
    enabled: config.enabled,
    phase_id: config.phase_id || null,
    remarks_template: config.remarks_template.trim() || null,
    responsible_user_id: config.responsible_user_id || null,
    scopes: normalizeScopes(config.scopes),
    source_id: config.source_id || null,
    source_label: config.source_label.trim() || null,
  };
}

export function getTeamleaderConnectionSummary(
  partnerConnectionConfig: Json | unknown,
  legacyProductConfig?: Json | unknown,
) {
  const connection = resolveTeamleaderSharedConfig(partnerConnectionConfig, legacyProductConfig);
  return {
    accountEmail: connection.account_email || null,
    accountName: connection.account_name || null,
    conflictAccountUuid: connection.conflict_account_uuid || null,
    conflictDetectedAt: connection.conflict_detected_at || null,
    conflictPartnerId: connection.conflict_partner_id || null,
    conflictPartnerName: connection.conflict_partner_name || null,
    conflictPartnerProduct: connection.conflict_partner_product || null,
    connectedAt: connection.connected_at || null,
    healthStatus: connection.health_status || null,
    lastTokenError: connection.last_token_error || null,
    reauthRequiredAt: connection.reauth_required_at || null,
    hasCredentials: Boolean(connection.client_id && connection.client_secret),
    hasToken: Boolean(connection.access_token),
  };
}
