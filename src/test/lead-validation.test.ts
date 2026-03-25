import { describe, expect, it } from "vitest";

import { normalizePhone, validatePhone } from "@/lib/lead-validation";

describe("lead phone validation", () => {
  it("normalizes BE/NL international numbers to local format", () => {
    expect(normalizePhone("+32470123456")).toBe("0470123456");
    expect(normalizePhone("0031612345678")).toBe("0612345678");
  });

  it("accepts valid Belgian fixed and mobile numbers", () => {
    expect(validatePhone("0470123456")).toBeNull();
    expect(validatePhone("+32470123456")).toBeNull();
    expect(validatePhone("050250200")).toBeNull();
    expect(validatePhone("011211232")).toBeNull();
  });

  it("accepts valid Dutch fixed and mobile numbers", () => {
    expect(validatePhone("0612345678")).toBeNull();
    expect(validatePhone("+31612345678")).toBeNull();
    expect(validatePhone("0101234567")).toBeNull();
  });

  it("rejects BE/NL numbers that are too short or too long", () => {
    expect(validatePhone("+324701234")).toContain("Ongeldig telefoonnummer");
    expect(validatePhone("+324701234567")).toContain("Ongeldig telefoonnummer");
    expect(validatePhone("+325025020")).toContain("Ongeldig telefoonnummer");
    expect(validatePhone("+32502502000")).toContain("Ongeldig telefoonnummer");
    expect(validatePhone("+3161234567")).toContain("Ongeldig telefoonnummer");
    expect(validatePhone("+316123456789")).toContain("Ongeldig telefoonnummer");
    expect(validatePhone("+32112112")).toContain("Ongeldig telefoonnummer");
    expect(validatePhone("+32112112322")).toContain("Ongeldig telefoonnummer");
  });
});
