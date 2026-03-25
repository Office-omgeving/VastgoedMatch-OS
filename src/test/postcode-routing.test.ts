import { describe, expect, it } from "vitest";

import { getCoverageState, normalizeRoutingPostcode, type RoutingRegion } from "@/lib/postcode-routing";

type ProductType = "dakwerken" | "gevelwerken";

function buildRegion(overrides: Partial<RoutingRegion<ProductType>>): RoutingRegion<ProductType> {
  return {
    isBlacklisted: false,
    postcodePrefix: "1000",
    product: "dakwerken",
    ...overrides,
  };
}

describe("normalizeRoutingPostcode", () => {
  it("normaliseert BE- en NL-formaten naar de eerste vier tekens voor routering", () => {
    expect(normalizeRoutingPostcode(" 1000 ")).toBe("1000");
    expect(normalizeRoutingPostcode("1234 ab")).toBe("1234");
    expect(normalizeRoutingPostcode("1234AB")).toBe("1234");
  });
});

describe("getCoverageState", () => {
  it("matcht wanneer een whitelist-prefix voor het juiste product past", () => {
    const coverage = getCoverageState({
      leadPostcode: "1000",
      leadProduct: "dakwerken",
      regions: [buildRegion({ postcodePrefix: "10" })],
    });

    expect(coverage.matches).toBe(true);
    expect(coverage.whitelisted).toBe(true);
    expect(coverage.blacklisted).toBe(false);
  });

  it("laat een blacklist-prefix primeren op een whitelist-prefix", () => {
    const coverage = getCoverageState({
      leadPostcode: "1000",
      leadProduct: "dakwerken",
      regions: [
        buildRegion({ postcodePrefix: "10" }),
        buildRegion({ postcodePrefix: "1000", isBlacklisted: true }),
      ],
    });

    expect(coverage.whitelisted).toBe(true);
    expect(coverage.blacklisted).toBe(true);
    expect(coverage.matches).toBe(false);
  });

  it("negeert regio's van andere producten", () => {
    const coverage = getCoverageState({
      leadPostcode: "1000",
      leadProduct: "dakwerken",
      regions: [buildRegion({ postcodePrefix: "10", product: "gevelwerken" })],
    });

    expect(coverage.matches).toBe(false);
  });

  it("laat legacy partnerbrede regio's met product null nog steeds meetellen", () => {
    const coverage = getCoverageState({
      leadPostcode: "2000",
      leadProduct: "dakwerken",
      regions: [buildRegion({ postcodePrefix: "20", product: null })],
    });

    expect(coverage.matches).toBe(true);
  });

  it("matcht niet zonder passende whitelist", () => {
    const coverage = getCoverageState({
      leadPostcode: "3000",
      leadProduct: "dakwerken",
      regions: [buildRegion({ postcodePrefix: "20" })],
    });

    expect(coverage.matches).toBe(false);
    expect(coverage.whitelisted).toBe(false);
    expect(coverage.blacklisted).toBe(false);
  });
});
