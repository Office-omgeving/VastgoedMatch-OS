import { describe, expect, it } from "vitest";
import {
  formatLeadQualityLineStatus,
  formatLeadQualityLineType,
  formatLeadQualityResult,
  getLeadQualityStatusMeta,
} from "@/lib/lead-quality";

describe("lead-quality helpers", () => {
  it("maps statuses to readable badges", () => {
    expect(getLeadQualityStatusMeta("passed")).toMatchObject({ label: "Goedgekeurd", variant: "default" });
    expect(getLeadQualityStatusMeta("failed")).toMatchObject({ label: "Geblokkeerd", variant: "destructive" });
    expect(getLeadQualityStatusMeta("unknown")).toMatchObject({ label: "Nog te screenen", variant: "outline" });
  });

  it("formats Twilio line statuses and line types", () => {
    expect(formatLeadQualityLineStatus("in_use")).toBe("In gebruik");
    expect(formatLeadQualityLineStatus("active")).toBe("Actief");
    expect(formatLeadQualityLineType("fixed_voip")).toBe("VoIP (vast)");
    expect(formatLeadQualityLineType("landline")).toBe("Vast nummer");
  });

  it("formats screening result labels", () => {
    expect(formatLeadQualityResult("openai_plausible")).toBe("OpenAI: plausibel");
    expect(formatLeadQualityResult("openai_review")).toBe("OpenAI: review nodig");
    expect(formatLeadQualityResult("openai_unavailable")).toBe("OpenAI niet beschikbaar");
    expect(formatLeadQualityResult("missing")).toBe("Ontbreekt");
    expect(formatLeadQualityResult("suspicious_pattern")).toBe("Verdacht nummerpatroon");
    expect(formatLeadQualityResult("sequence_pattern")).toBe("Eenvoudige cijferreeks");
  });
});
