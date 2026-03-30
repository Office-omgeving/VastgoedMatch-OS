import { describe, expect, it } from "vitest";

import {
  buildScreeningEvidenceBasePath,
  buildScreeningEvidencePaths,
  SCREENING_EVIDENCE_BUCKET,
} from "@/lib/screening-evidence";

describe("screening evidence helpers", () => {
  it("uses the dedicated vastgoedmatch evidence bucket", () => {
    expect(SCREENING_EVIDENCE_BUCKET).toBe("vastgoedmatch-os-screening-evidence");
  });

  it("builds stable storage paths for a match", () => {
    const paths = buildScreeningEvidencePaths({
      matchId: "Match ABC",
      partnerId: "Partner XYZ",
      runId: "Run 123",
    });

    expect(buildScreeningEvidenceBasePath({
      matchId: "Match ABC",
      partnerId: "Partner XYZ",
      runId: "Run 123",
    })).toBe("partner-xyz/run-123/match-abc");
    expect(paths.fullPagePath).toBe("partner-xyz/run-123/match-abc/full-page.png");
    expect(paths.focusPath).toBe("partner-xyz/run-123/match-abc/focus.png");
  });
});
