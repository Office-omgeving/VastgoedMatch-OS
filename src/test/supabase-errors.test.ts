import { describe, expect, it } from "vitest";
import { isMissingColumnError } from "@/lib/supabase-errors";

describe("isMissingColumnError", () => {
  it("detects missing column errors from PostgREST schema cache", () => {
    expect(
      isMissingColumnError(
        "Could not find the 'product' column of 'partner_regions' in the schema cache",
        "product",
        "partner_regions",
      ),
    ).toBe(true);
  });

  it("ignores unrelated errors", () => {
    expect(isMissingColumnError("duplicate key value violates unique constraint", "product", "partner_regions")).toBe(false);
  });
});
