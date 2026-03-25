import { describe, expect, it } from "vitest";
import { mergePartnerRegionRows, resolvePartnerRegions, type PartnerRegionRow } from "@/lib/partner-regions";

function buildRegion(overrides: Partial<PartnerRegionRow>): PartnerRegionRow {
  return {
    id: "region-1",
    partner_id: "partner-1",
    postcode_prefix: "1000",
    is_blacklisted: false,
    created_at: "2026-03-14T00:00:00.000Z",
    product: "gevelwerken",
    ...overrides,
  };
}

describe("resolvePartnerRegions", () => {
  it("filters regio's per gekozen sector zodra alles productspecifiek is", () => {
    const result = resolvePartnerRegions({
      forceLegacyMode: false,
      legacyMode: false,
      regionRows: [
        buildRegion({ id: "gevel-1", product: "gevelwerken", postcode_prefix: "1000" }),
        buildRegion({ id: "dak-1", product: "dakwerken", postcode_prefix: "2000" }),
      ],
      selectedProduct: "gevelwerken",
    });

    expect(result.usePartnerWideRegions).toBe(false);
    expect(result.selectedRegions.map((region) => region.id)).toEqual(["gevel-1"]);
  });

  it("valt terug op partnerbrede weergave als regio's zonder product terugkomen", () => {
    const result = resolvePartnerRegions({
      forceLegacyMode: false,
      legacyMode: false,
      regionRows: [
        buildRegion({ id: "legacy-1", product: null, postcode_prefix: "3000" }),
        buildRegion({ id: "legacy-2", product: null, postcode_prefix: "4000", is_blacklisted: true }),
      ],
      selectedProduct: "gevelwerken",
    });

    expect(result.usePartnerWideRegions).toBe(true);
    expect(result.activeRegions.map((region) => region.id)).toEqual(["legacy-1"]);
    expect(result.blacklistedRegions.map((region) => region.id)).toEqual(["legacy-2"]);
  });
});

describe("mergePartnerRegionRows", () => {
  it("merges inserted rows into the existing cache without duplicating ids", () => {
    const merged = mergePartnerRegionRows(
      [
        buildRegion({ id: "existing-1", postcode_prefix: "4000" }),
        buildRegion({ id: "replace-me", postcode_prefix: "2000", is_blacklisted: false }),
      ],
      [
        buildRegion({ id: "replace-me", postcode_prefix: "2000", is_blacklisted: true }),
        buildRegion({ id: "new-1", postcode_prefix: "1000" }),
      ],
    );

    expect(merged.map((region) => region.id)).toEqual(["new-1", "replace-me", "existing-1"]);
    expect(merged.find((region) => region.id === "replace-me")?.is_blacklisted).toBe(true);
  });
});
