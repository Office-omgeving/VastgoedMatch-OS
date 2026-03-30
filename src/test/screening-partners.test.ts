import { describe, expect, it } from "vitest";
import { buildScreeningPartnerOptions, type ScreeningPartnerRow } from "@/lib/screening-partners";

function buildPartner(overrides: Partial<ScreeningPartnerRow>): ScreeningPartnerRow {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    name: overrides.name ?? "Partner",
    partner_products: overrides.partner_products ?? null,
    status: overrides.status ?? "active",
  };
}

describe("buildScreeningPartnerOptions", () => {
  it("houdt partners zonder vastgoed-sector beschikbaar in de lijst", () => {
    const options = buildScreeningPartnerOptions([
      buildPartner({
        name: "Algemene Partner",
        partner_products: [{ product: "dakwerken" }],
      }),
    ]);

    expect(options).toEqual([
      expect.objectContaining({
        helperLabel: "nog geen vastgoed-sector gekoppeld",
        name: "Algemene Partner",
      }),
    ]);
  });

  it("zet vastgoedpartners bovenaan", () => {
    const options = buildScreeningPartnerOptions([
      buildPartner({
        name: "Beta",
        partner_products: [{ product: "dakwerken" }],
      }),
      buildPartner({
        name: "Alpha Vastgoed",
        partner_products: [{ product: "vastgoed" }],
      }),
    ]);

    expect(options.map((option) => option.name)).toEqual(["Alpha Vastgoed", "Beta"]);
  });
});
