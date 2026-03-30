type LeadAddressSource = {
  postcode: string | null | undefined;
  housing_data?: unknown;
};

type AddressWebhookBody = Record<string, unknown>;

export type LeadAddress = {
  city: string;
  display: string;
  houseNumber: string | null;
  normalizedCity: string;
  normalizedPostcode: string;
  normalizedStreet: string;
  postcode: string;
  searchTerms: string[];
  streetAddress: string;
  streetName: string;
};

export type ParsedSingleLineAddress = {
  city: string | null;
  postcode: string | null;
  streetAddress: string | null;
};

export type ResolvedWebhookAddress = ParsedSingleLineAddress & {
  rawAddress: string | null;
};

const STREET_ADDRESS_KEYS = ["straatnaam_en_nummer", "adres", "address", "street_address", "street"] as const;
const CITY_KEYS = ["city", "stad", "gemeente", "woonplaats", "town"] as const;

type HousingDataRecord = Record<string, unknown>;

function isHousingDataRecord(value: unknown): value is HousingDataRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isAddressWebhookBody(value: unknown): value is AddressWebhookBody {
  return !!value && typeof value === "object" && !Array.isArray(value);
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
  const record = isHousingDataRecord(housingData) ? housingData : {};

  for (const key of keys) {
    const normalized = toEditableString(record[key]);
    if (normalized) return normalized;
  }

  return "";
}

function getLeadStreetAddress(housingData: unknown) {
  return getLeadHousingValue(housingData, STREET_ADDRESS_KEYS);
}

function getLeadCity(housingData: unknown) {
  return getLeadHousingValue(housingData, CITY_KEYS);
}

function removeDiacritics(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeAddressText(value: string | null | undefined) {
  if (!value) return "";

  return removeDiacritics(value)
    .toLowerCase()
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizePostcode(value: string | null | undefined) {
  return normalizeAddressText(value).replace(/\s/g, "");
}

function stripCountrySuffix(value: string) {
  return value.replace(/\s*,\s*(belgie|belgium|be|nederland|netherlands|nl)\s*$/i, "").trim();
}

function normalizeInlinePostcode(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function parseSingleLineAddress(value: string | null | undefined): ParsedSingleLineAddress | null {
  const normalized = stripCountrySuffix(value?.trim() ?? "");
  if (!normalized) return null;

  const postcodePattern = "(\\d{4}[A-Za-z]{0,2}|\\d{4}\\s?[A-Za-z]{2})";
  const streetPostcodeCity = new RegExp(`^(.*?)[,\\s]+${postcodePattern}\\s+([^,]+)$`, "i");
  const streetCityPostcode = new RegExp(`^(.*?)[,\\s]+([^,]+?)\\s+${postcodePattern}$`, "i");

  const postcodeCityMatch = normalized.match(streetPostcodeCity);
  if (postcodeCityMatch) {
    return {
      streetAddress: postcodeCityMatch[1]?.replace(/[,\s]+$/, "").trim() || null,
      postcode: normalizeInlinePostcode(postcodeCityMatch[2] ?? ""),
      city: postcodeCityMatch[3]?.trim() || null,
    };
  }

  const cityPostcodeMatch = normalized.match(streetCityPostcode);
  if (cityPostcodeMatch) {
    return {
      streetAddress: cityPostcodeMatch[1]?.replace(/[,\s]+$/, "").trim() || null,
      city: cityPostcodeMatch[2]?.trim() || null,
      postcode: normalizeInlinePostcode(cityPostcodeMatch[3] ?? ""),
    };
  }

  return null;
}

function getNestedWebhookString(target: AddressWebhookBody, path: string[]) {
  let current: unknown = target;

  for (const segment of path) {
    if (!isAddressWebhookBody(current)) return null;
    current = current[segment];
  }

  return toEditableString(current) || null;
}

export function resolveWebhookAddressParts(body: AddressWebhookBody): ResolvedWebhookAddress {
  const rawAddress =
    toEditableString(body.full_address) ||
    toEditableString(body.fullAddress) ||
    toEditableString(body.adres) ||
    toEditableString(body.address) ||
    getNestedWebhookString(body, ["customData", "full_address"]) ||
    getNestedWebhookString(body, ["customData", "fullAddress"]) ||
    getNestedWebhookString(body, ["customData", "adres"]) ||
    getNestedWebhookString(body, ["customData", "address"]) ||
    getNestedWebhookString(body, ["location", "fullAddress"]) ||
    getNestedWebhookString(body, ["location", "full_address"]) ||
    getNestedWebhookString(body, ["location", "address"]) ||
    null;

  const parsed = parseSingleLineAddress(rawAddress);

  return {
    rawAddress,
    streetAddress:
      parsed?.streetAddress ||
      rawAddress ||
      null,
    city:
      toEditableString(body.city) ||
      toEditableString(body.gemeente) ||
      toEditableString(body.stad) ||
      getNestedWebhookString(body, ["customData", "city"]) ||
      getNestedWebhookString(body, ["customData", "gemeente"]) ||
      getNestedWebhookString(body, ["customData", "stad"]) ||
      parsed?.city ||
      getNestedWebhookString(body, ["location", "city"]) ||
      null,
    postcode:
      toEditableString(body.postcode) ||
      toEditableString(body.zipcode) ||
      toEditableString(body.postal_code) ||
      toEditableString(body.postalCode) ||
      getNestedWebhookString(body, ["customData", "postcode"]) ||
      getNestedWebhookString(body, ["customData", "postalCode"]) ||
      getNestedWebhookString(body, ["customData", "postal_code"]) ||
      getNestedWebhookString(body, ["customData", "zipcode"]) ||
      getNestedWebhookString(body, ["customData", "zipCode"]) ||
      parsed?.postcode ||
      getNestedWebhookString(body, ["location", "postalCode"]) ||
      getNestedWebhookString(body, ["location", "postal_code"]) ||
      getNestedWebhookString(body, ["location", "zipcode"]) ||
      getNestedWebhookString(body, ["location", "zipCode"]) ||
      null,
  };
}

export function splitStreetAddress(value: string | null | undefined) {
  const normalized = value?.trim() ?? "";
  if (!normalized) {
    return { houseNumber: null, streetName: "" };
  }

  const match = normalized.match(/^(.*?)(\d+[a-zA-Z0-9\-/]*)$/);
  if (!match) {
    return {
      houseNumber: null,
      streetName: normalized.trim(),
    };
  }

  return {
    houseNumber: match[2].trim(),
    streetName: match[1].replace(/[,\s-]+$/, "").trim(),
  };
}

export function extractLeadAddress(source: LeadAddressSource): LeadAddress | null {
  const streetAddress = getLeadStreetAddress(source.housing_data).trim();
  const city = getLeadCity(source.housing_data).trim();
  const postcode = (source.postcode ?? "").trim();

  if (!streetAddress || !postcode) return null;

  const { houseNumber, streetName } = splitStreetAddress(streetAddress);
  const normalizedStreet = normalizeAddressText(streetAddress);
  const normalizedCity = normalizeAddressText(city);
  const normalizedPostcode = normalizePostcode(postcode);
  const searchTerms = Array.from(
    new Set(
      [
        [normalizedStreet, normalizedPostcode, normalizedCity].filter(Boolean).join(" "),
        [normalizedStreet, normalizedPostcode].filter(Boolean).join(" "),
        [normalizeAddressText(streetName), houseNumber ? normalizeAddressText(houseNumber) : "", normalizedCity]
          .filter(Boolean)
          .join(" "),
        [normalizeAddressText(streetName), houseNumber ? normalizeAddressText(houseNumber) : "", normalizedPostcode]
          .filter(Boolean)
          .join(" "),
      ].filter((term) => term.length > 0),
    ),
  );

  const display = [streetAddress, [postcode, city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return {
    city,
    display,
    houseNumber,
    normalizedCity,
    normalizedPostcode,
    normalizedStreet,
    postcode,
    searchTerms,
    streetAddress,
    streetName,
  };
}

export function decodeHtmlEntities(value: string) {
  return value
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

export function stripHtmlToText(value: string) {
  return decodeHtmlEntities(
    value
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export type AddressMatch = {
  excerpt: string;
  matchedAddress: string;
  score: number;
};

function buildExcerpt(sourceText: string, matchTerm: string) {
  const loweredSource = sourceText.toLowerCase();
  const loweredTerm = matchTerm.toLowerCase();
  const matchIndex = loweredSource.indexOf(loweredTerm);

  if (matchIndex === -1) {
    return sourceText.slice(0, 240);
  }

  const start = Math.max(0, matchIndex - 80);
  const end = Math.min(sourceText.length, matchIndex + loweredTerm.length + 120);
  return sourceText.slice(start, end).trim();
}

export function findLeadAddressMatch(pageText: string, address: LeadAddress): AddressMatch | null {
  const plainText = pageText.trim();
  if (!plainText) return null;

  const normalizedText = normalizeAddressText(plainText);
  if (!normalizedText) return null;

  const exactTerm = address.searchTerms[0];
  if (exactTerm && normalizedText.includes(exactTerm)) {
    return {
      excerpt: buildExcerpt(plainText, address.streetAddress),
      matchedAddress: address.display,
      score: 100,
    };
  }

  const hasStreet = normalizedText.includes(address.normalizedStreet);
  const hasPostcode = normalizedText.includes(address.normalizedPostcode);
  const hasCity = !address.normalizedCity || normalizedText.includes(address.normalizedCity);
  const hasStreetName = !!address.streetName && normalizedText.includes(normalizeAddressText(address.streetName));
  const hasHouseNumber = !address.houseNumber || normalizedText.includes(normalizeAddressText(address.houseNumber));

  if ((hasStreet && hasPostcode) || (hasStreetName && hasHouseNumber && hasPostcode && hasCity)) {
    return {
      excerpt: buildExcerpt(plainText, address.streetName || address.streetAddress),
      matchedAddress: address.display,
      score: hasStreet && hasPostcode && hasCity ? 92 : 84,
    };
  }

  return null;
}
