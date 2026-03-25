import { describe, expect, it } from "vitest";

import {
  buildHousingDataFromEntries,
  getEditableHousingEntries,
  getLeadCity,
  getLeadStreetAddress,
  splitLeadName,
  upsertLeadCity,
  upsertLeadStreetAddress,
} from "@/lib/lead-editing";

describe("lead-editing helpers", () => {
  it("leest straat en stad uit bekende aliasvelden", () => {
    const housingData = {
      address: "Kerkstraat 2",
      gemeente: "Edegem",
      validation_errors: ["postcode mismatch"],
    };

    expect(getLeadStreetAddress(housingData)).toBe("Kerkstraat 2");
    expect(getLeadCity(housingData)).toBe("Edegem");
  });

  it("normaliseert straat en stad naar canonieke keys", () => {
    const housingData = {
      address: "Oude straat 1",
      stad: "Oude stad",
      other_field: "blijft staan",
    };

    const withStreet = upsertLeadStreetAddress(housingData, "Nieuwe straat 5");
    const withCity = upsertLeadCity(withStreet, "2650");

    expect(withCity).toEqual({
      straatnaam_en_nummer: "Nieuwe straat 5",
      city: "2650",
      other_field: "blijft staan",
    });
  });

  it("verwijdert aliasvelden wanneer een waarde leeg gemaakt wordt", () => {
    const housingData = {
      straatnaam_en_nummer: "Markt 1",
      town: "Gent",
      note: "behouden",
    };

    const withoutStreet = upsertLeadStreetAddress(housingData, "");
    const withoutCity = upsertLeadCity(withoutStreet, "");

    expect(withoutCity).toEqual({ note: "behouden" });
  });

  it("maakt alleen vrije woningvelden bewerkbaar en bewaart JSON-waarden", () => {
    const housingData = {
      city: "Kortrijk",
      straatnaam_en_nummer: "Spoorwegstraat 6",
      validation_errors: ["postcode mismatch"],
      extra: { nested: true },
    };

    expect(getEditableHousingEntries(housingData)).toEqual([
      { key: "validation_errors", value: "[\"postcode mismatch\"]" },
      { key: "extra", value: "{\"nested\":true}" },
    ]);

    expect(buildHousingDataFromEntries([
      { key: "validation_errors", value: "[\"postcode mismatch\"]" },
      { key: "Ben Je De Eigenaar Van Het Pand", value: "mezelf" },
      { key: "city", value: "mag genegeerd worden" },
    ])).toEqual({
      validation_errors: ["postcode mismatch"],
      "Ben Je De Eigenaar Van Het Pand": "mezelf",
    });
  });

  it("splitst een volledige naam naar voor- en achternaam", () => {
    expect(splitLeadName("Michel Thibaut")).toEqual({ firstName: "Michel", lastName: "Thibaut" });
    expect(splitLeadName("Michel")).toEqual({ firstName: "Michel", lastName: null });
    expect(splitLeadName("   ")).toEqual({ firstName: null, lastName: null });
  });
});
