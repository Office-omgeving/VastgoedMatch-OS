import { describe, expect, it } from "vitest";

import {
  getPartnerStatusBlockReason,
  partnerCanReceiveLeads,
} from "../../supabase/functions/_shared/partner-status.ts";

describe("partnerCanReceiveLeads", () => {
  it("laat alleen actieve partners leads ontvangen", () => {
    expect(partnerCanReceiveLeads("active")).toBe(true);
    expect(partnerCanReceiveLeads("paused")).toBe(false);
    expect(partnerCanReceiveLeads("blocked")).toBe(false);
    expect(partnerCanReceiveLeads(undefined)).toBe(false);
  });

  it("geeft een duidelijke blokkeerreden voor niet-actieve partners", () => {
    expect(getPartnerStatusBlockReason("paused")).toContain("gepauzeerd");
    expect(getPartnerStatusBlockReason("blocked")).toContain("geblokkeerd");
    expect(getPartnerStatusBlockReason(undefined)).toContain("niet actief");
  });
});
