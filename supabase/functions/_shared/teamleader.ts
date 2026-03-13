type JsonRecord = Record<string, unknown>;

export type TeamleaderConfig = {
  access_token?: string | null;
  account_email?: string | null;
  account_name?: string | null;
  client_id?: string | null;
  client_secret?: string | null;
  connected_at?: string | null;
  department_id?: string | null;
  deal_title_template?: string | null;
  enabled?: boolean;
  oauth_state?: string | null;
  oauth_state_created_at?: string | null;
  phase_id?: string | null;
  remarks_template?: string | null;
  refresh_token?: string | null;
  responsible_user_id?: string | null;
  scopes?: string[] | null;
  source_id?: string | null;
  source_label?: string | null;
  token_expires_at?: string | null;
};

export type TeamleaderOption = {
  id: string;
  name: string;
};

export type TeamleaderMetadata = {
  account: {
    email: string | null;
    name: string | null;
  };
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
  tracking_data?: unknown;
};

export type TeamleaderDeliveryResult = {
  contact_id: string;
  deal_id: string;
  response: unknown;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function compactObject<T extends JsonRecord>(input: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined && value !== null && value !== "")
  ) as Partial<T>;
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
  return {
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
    tracking_data: formatStructuredBlock(lead.tracking_data) ?? "",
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
    client_id: typeof value.client_id === "string" ? value.client_id : null,
    client_secret: typeof value.client_secret === "string" ? value.client_secret : null,
    connected_at: typeof value.connected_at === "string" ? value.connected_at : null,
    department_id: typeof value.department_id === "string" ? value.department_id : null,
    deal_title_template: typeof value.deal_title_template === "string" ? value.deal_title_template : null,
    enabled: value.enabled === true,
    oauth_state: typeof value.oauth_state === "string" ? value.oauth_state : null,
    oauth_state_created_at: typeof value.oauth_state_created_at === "string" ? value.oauth_state_created_at : null,
    phase_id: typeof value.phase_id === "string" ? value.phase_id : null,
    remarks_template: normalizeRemarksTemplate(typeof value.remarks_template === "string" ? value.remarks_template : null),
    refresh_token: typeof value.refresh_token === "string" ? value.refresh_token : null,
    responsible_user_id: typeof value.responsible_user_id === "string" ? value.responsible_user_id : null,
    scopes: Array.isArray(value.scopes) ? value.scopes.filter((entry): entry is string => typeof entry === "string") : null,
    source_id: typeof value.source_id === "string" ? value.source_id : null,
    source_label: typeof value.source_label === "string" ? value.source_label : null,
    token_expires_at: typeof value.token_expires_at === "string" ? value.token_expires_at : null,
  };
}

export function serializeTeamleaderConfig(config: TeamleaderConfig) {
  return compactObject({
    access_token: config.access_token ?? null,
    account_email: config.account_email ?? null,
    account_name: config.account_name ?? null,
    client_id: config.client_id ?? null,
    client_secret: config.client_secret ?? null,
    connected_at: config.connected_at ?? null,
    department_id: config.department_id ?? null,
    deal_title_template: config.deal_title_template ?? null,
    enabled: config.enabled ?? false,
    oauth_state: config.oauth_state ?? null,
    oauth_state_created_at: config.oauth_state_created_at ?? null,
    phase_id: config.phase_id ?? null,
    remarks_template: config.remarks_template ?? null,
    refresh_token: config.refresh_token ?? null,
    responsible_user_id: config.responsible_user_id ?? null,
    scopes: config.scopes ?? ["contacts", "deals"],
    source_id: config.source_id ?? null,
    source_label: config.source_label ?? null,
    token_expires_at: config.token_expires_at ?? null,
  });
}

export function buildTeamleaderAuthorizeUrl(config: TeamleaderConfig, state: string) {
  if (!config.client_id) {
    throw new Error("Teamleader client ID ontbreekt");
  }

  const url = new URL("https://focus.teamleader.eu/oauth2/authorize");
  url.searchParams.set("client_id", config.client_id);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", getTeamleaderRedirectUri());
  url.searchParams.set("scope", (config.scopes?.length ? config.scopes : ["contacts", "deals"]).join(" "));
  url.searchParams.set("state", state);
  return url.toString();
}

async function requestToken(payload: JsonRecord) {
  const response = await fetch("https://focus.teamleader.eu/oauth2/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      isRecord(body) && typeof body.error_description === "string"
        ? body.error_description
        : isRecord(body) && typeof body.error === "string"
          ? body.error
          : `Token request failed (${response.status})`
    );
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

  return {
    ...config,
    access_token: typeof record.access_token === "string" ? record.access_token : config.access_token ?? null,
    refresh_token: typeof record.refresh_token === "string" ? record.refresh_token : config.refresh_token ?? null,
    token_expires_at: Number.isFinite(expiresIn) && expiresIn > 0
      ? new Date(Date.now() + expiresIn * 1000).toISOString()
      : config.token_expires_at ?? null,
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

export async function fetchTeamleaderMetadata(accessToken: string): Promise<TeamleaderMetadata> {
  const [accountPayload, phasesPayload, sourcesPayload, departmentsPayload, usersPayload] = await Promise.all([
    teamleaderApiCall({ accessToken, path: "/users.me", body: {} }),
    teamleaderApiCall({ accessToken, path: "/dealPhases.list", body: {} }),
    teamleaderApiCall({ accessToken, path: "/dealSources.list", body: {} }),
    teamleaderApiCall({ accessToken, path: "/departments.list", body: { filter: { status: ["active"] } } }),
    teamleaderApiCall({ accessToken, path: "/users.list", body: { filter: { status: ["active"] } } }),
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
  const derivedName = splitName(lead.name);
  const firstName = lead.first_name?.trim() || derivedName.firstName;
  const lastName = lead.last_name?.trim() || derivedName.lastName;
  const summary = buildLeadSummary(lead);
  const remarksTemplate = normalizeRemarksTemplate(config.remarks_template) ?? DEFAULT_REMARKS_TEMPLATE;
  const remarks = renderMultilineTemplate(
    remarksTemplate,
    buildTeamleaderTemplateValues(lead, config, partnerName),
  ) || summary;
  const titleTemplate = config.deal_title_template?.trim() || "{{product}} lead - {{name}} - {{postcode}}";
  const title = renderTemplate(titleTemplate, {
    campaign_source: lead.campaign_source ?? "",
    lead_source: config.source_label ?? lead.campaign_source ?? "",
    name: lead.name,
    partner: partnerName,
    postcode: lead.postcode,
    product: lead.product,
  }) || `${lead.product} lead - ${lead.name}`;

  const contactPayload = compactObject({
    first_name: firstName,
    last_name: lastName,
    emails: lead.email ? [{ type: "primary", email: lead.email }] : undefined,
    telephones: lead.phone ? [{ type: "mobile", number: lead.phone }] : undefined,
    remarks,
  });

  const contactResponse = await teamleaderApiCall({
    accessToken,
    path: "/contacts.add",
    body: contactPayload,
  });
  const contactId = extractId(contactResponse);

  if (!contactId) {
    throw new Error("Teamleader contact kon niet worden aangemaakt");
  }

  const dealPayload = compactObject({
    title,
    summary: remarks,
    source_id: config.source_id ?? undefined,
    department_id: config.department_id ?? undefined,
    responsible_user_id: config.responsible_user_id ?? undefined,
    phase_id: config.phase_id ?? undefined,
    lead: {
      customer: {
        type: "contact",
        id: contactId,
      },
    },
  });

  const dealResponse = await teamleaderApiCall({
    accessToken,
    path: "/deals.create",
    body: dealPayload,
  });
  const dealId = extractId(dealResponse);

  if (!dealId) {
    throw new Error("Teamleader deal kon niet worden aangemaakt");
  }

  return {
    contact_id: contactId,
    deal_id: dealId,
    response: {
      contact: contactResponse,
      deal: dealResponse,
    },
  };
}
