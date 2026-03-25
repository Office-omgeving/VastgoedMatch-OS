import { describe, expect, it } from "vitest";
import {
  buildDistributionBillingUpdate,
  distributionSupportsNonQualifiedFields,
  formatDistributionBillingErrorMessage,
  isDistributionBillingMigrationMissing,
  isDistributionNonQualified,
} from "@/lib/distribution-billing";

describe("distribution billing helpers", () => {
  it("detects whether a fetched distribution supports the non-qualified fields", () => {
    expect(
      distributionSupportsNonQualifiedFields({
        id: "1",
        is_non_qualified: false,
        non_qualified_reason: null,
        non_qualified_at: null,
        non_qualified_by: null,
      }),
    ).toBe(true);

    expect(
      distributionSupportsNonQualifiedFields({
        id: "1",
      }),
    ).toBe(false);
  });

  it("builds the payload to mark a distribution as non-qualified", () => {
    expect(
      buildDistributionBillingUpdate({
        marked: true,
        now: "2026-03-25T10:00:00.000Z",
        reason: "Project past niet",
        userId: "user-1",
      }),
    ).toEqual({
      is_non_qualified: true,
      non_qualified_reason: "Project past niet",
      non_qualified_at: "2026-03-25T10:00:00.000Z",
      non_qualified_by: "user-1",
    });
  });

  it("builds the payload to reset a distribution back to billable", () => {
    expect(
      buildDistributionBillingUpdate({
        marked: false,
        now: "2026-03-25T10:00:00.000Z",
        reason: "oude reden",
        userId: "user-1",
      }),
    ).toEqual({
      is_non_qualified: false,
      non_qualified_reason: null,
      non_qualified_at: null,
      non_qualified_by: null,
    });
  });

  it("detects migration errors from the PostgREST schema cache", () => {
    const message = "Could not find the 'is_non_qualified' column of 'distributions' in the schema cache";

    expect(isDistributionBillingMigrationMissing(message)).toBe(true);
    expect(formatDistributionBillingErrorMessage(message)).toContain("nog niet live in de database");
  });

  it("maps the non-qualified state safely", () => {
    expect(isDistributionNonQualified({ is_non_qualified: true } as never)).toBe(true);
    expect(isDistributionNonQualified({ is_non_qualified: false } as never)).toBe(false);
    expect(isDistributionNonQualified(undefined)).toBe(false);
  });
});
