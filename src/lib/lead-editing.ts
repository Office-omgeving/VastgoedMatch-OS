const STREET_ADDRESS_KEYS = ["straatnaam_en_nummer", "adres", "address", "street_address", "street"] as const;
const CITY_KEYS = ["city", "stad", "gemeente", "woonplaats", "town"] as const;

type HousingDataRecord = Record<string, unknown>;

function isHousingDataRecord(value: unknown): value is HousingDataRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function toHousingDataRecord(value: unknown): HousingDataRecord {
  if (!isHousingDataRecord(value)) return {};
  return { ...value };
}

function toEditableString(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value) || isHousingDataRecord(value)) {
    return JSON.stringify(value);
  }
  return "";
}

function getLeadHousingValue(housingData: unknown, keys: readonly string[]) {
  const record = toHousingDataRecord(housingData);

  for (const key of keys) {
    const normalized = toEditableString(record[key]);
    if (normalized) return normalized;
  }

  return "";
}

export function getLeadStreetAddress(housingData: unknown) {
  return getLeadHousingValue(housingData, STREET_ADDRESS_KEYS);
}

export function getLeadCity(housingData: unknown) {
  return getLeadHousingValue(housingData, CITY_KEYS);
}

export function isManagedHousingKey(key: string) {
  return [...STREET_ADDRESS_KEYS, ...CITY_KEYS].includes(key as typeof STREET_ADDRESS_KEYS[number] | typeof CITY_KEYS[number]);
}

export function getEditableHousingEntries(housingData: unknown) {
  return Object.entries(toHousingDataRecord(housingData))
    .filter(([key]) => !isManagedHousingKey(key))
    .map(([key, value]) => ({
      key,
      value: toEditableString(value),
    }));
}

function parseEditableHousingValue(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}

export function buildHousingDataFromEntries(entries: Array<{ key: string; value: string }>) {
  return entries.reduce<HousingDataRecord>((acc, entry) => {
    const key = entry.key.trim();
    if (!key || isManagedHousingKey(key)) return acc;
    acc[key] = parseEditableHousingValue(entry.value);
    return acc;
  }, {});
}

export function upsertLeadHousingValue(
  housingData: unknown,
  {
    aliasKeys,
    canonicalKey,
    value,
  }: {
    aliasKeys: readonly string[];
    canonicalKey: string;
    value: string;
  },
) {
  const nextRecord = toHousingDataRecord(housingData);

  for (const key of aliasKeys) {
    delete nextRecord[key];
  }

  const normalized = value.trim();
  if (normalized) {
    nextRecord[canonicalKey] = normalized;
  }

  return Object.keys(nextRecord).length ? nextRecord : null;
}

export function upsertLeadStreetAddress(housingData: unknown, value: string) {
  return upsertLeadHousingValue(housingData, {
    aliasKeys: STREET_ADDRESS_KEYS,
    canonicalKey: "straatnaam_en_nummer",
    value,
  });
}

export function upsertLeadCity(housingData: unknown, value: string) {
  return upsertLeadHousingValue(housingData, {
    aliasKeys: CITY_KEYS,
    canonicalKey: "city",
    value,
  });
}

export function splitLeadName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (!parts.length) {
    return { firstName: null, lastName: null };
  }

  if (parts.length === 1) {
    return { firstName: parts[0], lastName: null };
  }

  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}
