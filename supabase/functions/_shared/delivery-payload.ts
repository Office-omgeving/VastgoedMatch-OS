export type DeliveryLeadPayload = {
  id: string;
  name: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  postcode: string | null;
  product: string | null;
  housing_data: Record<string, unknown> | null;
  campaign_source: string | null;
  external_lead_id: string | null;
  source_payload: Record<string, unknown> | null;
  tracking_data: Record<string, unknown> | null;
  lead_source_id: string | null;
};

type DeliveryLeadInput = Partial<DeliveryLeadPayload>;

type ProductSample = {
  housing_data: Record<string, unknown>;
  source_payload: Record<string, unknown>;
  tracking_data: Record<string, unknown>;
};

const PRODUCT_SAMPLES: Record<string, ProductSample> = {
  gevelwerken: {
    housing_data: {
      straatnaam_en_nummer: "Gevelstraat 24",
      city: "Antwerpen",
      "Hoeveel gevels wil je laten renoveren": "2",
      "Op welke termijn wil je de werken laten uitvoeren": "Binnen 3 maanden",
      "Gaat het om een herstelling, onderhoud of renovatie": "Renovatie",
    },
    source_payload: {
      adres: "Gevelstraat 24",
      city: "Antwerpen",
      aantal_gevels: "2",
      type_werken: "renovatie",
    },
    tracking_data: {
      utm_campaign: "gevel-test",
      platform: "webhook_test",
    },
  },
  dakwerken: {
    housing_data: {
      straatnaam_en_nummer: "Daklaan 11",
      city: "Mechelen",
      "Wat wil je laten uitvoeren": "Dakrenovatie",
      "Gaat het om een hellend of plat dak": "Hellend dak",
    },
    source_payload: {
      adres: "Daklaan 11",
      city: "Mechelen",
      dak_type: "hellend",
      type_werken: "renovatie",
    },
    tracking_data: {
      utm_campaign: "dak-test",
      platform: "webhook_test",
    },
  },
  ramen_en_deuren: {
    housing_data: {
      straatnaam_en_nummer: "Raamweg 5",
      city: "Gent",
      "Wat wil je laten vervangen": "Ramen",
      "Hoeveel ramen of deuren gaat het om": "6",
    },
    source_payload: {
      adres: "Raamweg 5",
      city: "Gent",
      aantal_openingen: "6",
    },
    tracking_data: {
      utm_campaign: "ramen-test",
      platform: "webhook_test",
    },
  },
  thuisbatterijen_zonnepanelen: {
    housing_data: {
      straatnaam_en_nummer: "Zonnestraat 8",
      city: "Leuven",
      "Wat is je huidige verbruik": "3500 kWh",
      "Op Welke Termijn Zou Je Een Thuisbatterij Laten Installeren": "Binnen 3 maanden",
    },
    source_payload: {
      adres: "Zonnestraat 8",
      city: "Leuven",
      verbruik: "3500 kWh",
    },
    tracking_data: {
      utm_campaign: "thuisbatterij-test",
      platform: "webhook_test",
    },
  },
  vastgoed: {
    housing_data: {
      straatnaam_en_nummer: "Markt 2",
      city: "Brugge",
      "Type pand": "Appartement",
      "Doel": "Verkoop",
    },
    source_payload: {
      adres: "Markt 2",
      city: "Brugge",
      pand_type: "Appartement",
    },
    tracking_data: {
      utm_campaign: "vastgoed-test",
      platform: "webhook_test",
    },
  },
  vochtbestrijding: {
    housing_data: {
      straatnaam_en_nummer: "Voorbeeldstraat 14",
      city: "Gent",
      "Waar zit het vochtprobleem": "Kelder",
      "Wat is het meest zichtbare symptoom": "Vochtplekken",
    },
    source_payload: {
      adres: "Voorbeeldstraat 14",
      city: "Gent",
      custom_field: "Waarde uit test webhook",
    },
    tracking_data: {
      utm_campaign: "vocht-test",
      platform: "webhook_test",
    },
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

export function getProductDisplayName(product: string | null | undefined) {
  if (!product) return "Onbekende sector";
  return product
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function buildDeliveryLeadPayload(lead: DeliveryLeadInput): DeliveryLeadPayload {
  return {
    id: getString(lead.id) ?? crypto.randomUUID(),
    name: getString(lead.name) ?? "Webhook Test Lead",
    first_name: getString(lead.first_name),
    last_name: getString(lead.last_name),
    email: getString(lead.email),
    phone: getString(lead.phone),
    postcode: getString(lead.postcode),
    product: getString(lead.product),
    housing_data: isRecord(lead.housing_data) ? lead.housing_data : null,
    campaign_source: getString(lead.campaign_source),
    external_lead_id: getString(lead.external_lead_id),
    source_payload: isRecord(lead.source_payload) ? lead.source_payload : null,
    tracking_data: isRecord(lead.tracking_data) ? lead.tracking_data : null,
    lead_source_id: getString(lead.lead_source_id),
  };
}

export function buildExampleDeliveryLeadPayload(product: string | null | undefined): DeliveryLeadPayload {
  const resolvedProduct = getString(product) ?? "vochtbestrijding";
  const productName = getProductDisplayName(resolvedProduct);
  const sample = PRODUCT_SAMPLES[resolvedProduct] ?? PRODUCT_SAMPLES.vochtbestrijding;
  const slug = resolvedProduct.replace(/[^a-z0-9]+/gi, "-").toLowerCase();

  return buildDeliveryLeadPayload({
    id: `webhook-test-${crypto.randomUUID()}`,
    name: `Webhook Test ${productName}`,
    first_name: "Webhook",
    last_name: `Test ${productName}`,
    email: `webhook-test+${slug}@greenflow.local`,
    phone: "0470123456",
    postcode: "2000",
    product: resolvedProduct,
    housing_data: sample.housing_data,
    campaign_source: `Webhook test ${productName}`,
    external_lead_id: `webhook_test_${slug}_${Date.now()}`,
    source_payload: sample.source_payload,
    tracking_data: sample.tracking_data,
    lead_source_id: null,
  });
}
