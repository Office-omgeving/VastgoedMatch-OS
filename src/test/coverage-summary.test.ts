import { describe, expect, it } from "vitest";
import {
  buildCoverageRows,
  buildProvinceCoverageRows,
  getCoverageCountsForPostcode,
  listCoverageProducts,
  type CoveragePartnerSummary,
} from "@/lib/coverage-summary";

function buildPartner(overrides: Partial<CoveragePartnerSummary>): CoveragePartnerSummary {
  return {
    id: "partner-1",
    name: "Partner 1",
    products: [{ product: "dakwerken" }],
    regions: [{ isBlacklisted: false, postcodePrefix: "10", product: "dakwerken" }],
    ...overrides,
  };
}

describe("coverage-summary", () => {
  it("telt actieve partners per product voor een postcode met blacklist-overrides", () => {
    const partners = [
      buildPartner({
        id: "partner-1",
        products: [{ product: "dakwerken" }, { product: "gevelwerken" }],
        regions: [{ isBlacklisted: false, postcodePrefix: "10", product: null }],
      }),
      buildPartner({
        id: "partner-2",
        products: [{ product: "dakwerken" }],
        regions: [
          { isBlacklisted: false, postcodePrefix: "10", product: "dakwerken" },
          { isBlacklisted: true, postcodePrefix: "1000", product: "dakwerken" },
        ],
      }),
    ];

    const result = getCoverageCountsForPostcode(partners, "1000", listCoverageProducts(partners));

    expect(result.normalizedPostcode).toBe("1000");
    expect(result.totalPartners).toBe(1);
    expect(result.productCounts).toEqual([
      { partnerCount: 1, product: "dakwerken" },
      { partnerCount: 1, product: "gevelwerken" },
    ]);
  });

  it("bouwt regio-rijen op basis van effectieve dekking in plaats van ruwe rows", () => {
    const partners = [
      buildPartner({
        id: "partner-1",
        products: [{ product: "dakwerken" }, { product: "gevelwerken" }],
        regions: [{ isBlacklisted: false, postcodePrefix: "10", product: null }],
      }),
      buildPartner({
        id: "partner-2",
        products: [{ product: "dakwerken" }, { product: "dakwerken" }],
        regions: [
          { isBlacklisted: false, postcodePrefix: "10", product: "dakwerken" },
          { isBlacklisted: true, postcodePrefix: "1000", product: "dakwerken" },
        ],
      }),
      buildPartner({
        id: "partner-3",
        products: [{ product: "vastgoed" }],
        regions: [{ isBlacklisted: true, postcodePrefix: "30", product: "vastgoed" }],
      }),
    ];

    const rows = buildCoverageRows(partners, listCoverageProducts(partners));

    expect(rows).toEqual([
      {
        postcodePrefix: "10",
        productCounts: [
          { partnerCount: 2, product: "dakwerken" },
          { partnerCount: 1, product: "gevelwerken" },
        ],
        totalPartners: 2,
      },
      {
        postcodePrefix: "1000",
        productCounts: [
          { partnerCount: 1, product: "dakwerken" },
          { partnerCount: 1, product: "gevelwerken" },
        ],
        totalPartners: 1,
      },
    ]);
  });

  it("groepeert de dekking per provincie en sector voor het hoofd-overzicht", () => {
    const partners = [
      buildPartner({
        id: "partner-1",
        name: "Dak Partner Antwerpen",
        products: [{ product: "dakwerken" }, { product: "gevelwerken" }],
        regions: [{ isBlacklisted: false, postcodePrefix: "2", product: null }],
      }),
      buildPartner({
        id: "partner-2",
        name: "Dak Partner Oost",
        products: [{ product: "dakwerken" }],
        regions: [{ isBlacklisted: false, postcodePrefix: "9", product: "dakwerken" }],
      }),
      buildPartner({
        id: "partner-3",
        name: "Geblokkeerde Partner",
        products: [{ product: "dakwerken" }],
        regions: [
          { isBlacklisted: false, postcodePrefix: "2", product: "dakwerken" },
          { isBlacklisted: true, postcodePrefix: "2", product: "dakwerken" },
        ],
      }),
    ];

    const rows = buildProvinceCoverageRows(partners, listCoverageProducts(partners));

    expect(rows).toEqual([
      {
        product: "dakwerken",
        provinceCounts: [
          {
            partnerCount: 1,
            partners: [{ id: "partner-1", name: "Dak Partner Antwerpen" }],
            provinceKey: "antwerpen",
            provinceLabel: "Antwerpen",
          },
          {
            partnerCount: 1,
            partners: [{ id: "partner-2", name: "Dak Partner Oost" }],
            provinceKey: "oost-vlaanderen",
            provinceLabel: "Oost-Vlaanderen",
          },
        ],
        totalPartners: 2,
      },
      {
        product: "gevelwerken",
        provinceCounts: [
          {
            partnerCount: 1,
            partners: [{ id: "partner-1", name: "Dak Partner Antwerpen" }],
            provinceKey: "antwerpen",
            provinceLabel: "Antwerpen",
          },
        ],
        totalPartners: 1,
      },
    ]);
  });
});
