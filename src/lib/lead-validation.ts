/**
 * Lead validation utilities for phone (BE/NL), email, and postcode formats.
 * Used in manual form, CSV import, and shared with edge functions.
 */

// Common disposable email domains
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "tempmail.com", "throwaway.email",
  "yopmail.com", "sharklasers.com", "guerrillamailblock.com", "grr.la",
  "dispostable.com", "trashmail.com", "10minutemail.com", "temp-mail.org",
  "fakeinbox.com", "mailnesia.com", "maildrop.cc", "discard.email",
]);

export interface ValidationError {
  field: string;
  message: string;
}

export function normalizePhone(phone: string): string {
  let p = phone.replace(/[\s\-\(\)\.]/g, "");
  // Belgian prefix
  if (p.startsWith("+32")) p = "0" + p.slice(3);
  if (p.startsWith("0032")) p = "0" + p.slice(4);
  // Dutch prefix
  if (p.startsWith("+31")) p = "0" + p.slice(3);
  if (p.startsWith("0031")) p = "0" + p.slice(4);
  return p;
}

/**
 * Validates a Belgian or Dutch phone number.
 * BE mobile: 04xx (10 digits), BE landline: 0x (9-10 digits)
 * NL mobile: 06 (10 digits), NL landline: 0x (10 digits)
 */
export function validatePhone(phone: string | null | undefined): string | null {
  if (!phone || phone.trim() === "") return null; // Empty is OK (not required)

  const normalized = normalizePhone(phone);

  // Must start with 0 and contain only digits
  if (!/^0\d+$/.test(normalized)) {
    return "Ongeldig telefoonnummer: moet beginnen met 0 of landcode (+31/+32)";
  }

  // Belgian mobile: 04xx xxx xxx (10 digits)
  if (normalized.startsWith("04") && normalized.length === 10) return null;

  // Belgian landline: 02-09 (9 digits, except 04x)
  if (/^0[2-9]/.test(normalized) && !normalized.startsWith("04") && (normalized.length === 9 || normalized.length === 10)) return null;

  // Dutch mobile: 06 (10 digits)
  if (normalized.startsWith("06") && normalized.length === 10) return null;

  // Dutch landline: 0xx (10 digits)
  if (/^0[1-9]\d/.test(normalized) && normalized.length === 10) return null;

  return `Ongeldig telefoonnummer: "${phone}" is geen geldig BE/NL nummer (verwacht 9-10 cijfers)`;
}

/**
 * Validates email format and checks for disposable domains.
 */
export function validateEmail(email: string | null | undefined): string | null {
  if (!email || email.trim() === "") return null; // Empty is OK

  const trimmed = email.trim().toLowerCase();

  // Basic format check
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(trimmed)) {
    return "Ongeldig e-mailadres formaat";
  }

  // Disposable domain check
  const domain = trimmed.split("@")[1];
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return `Wegwerp e-mailadres niet toegestaan (${domain})`;
  }

  return null;
}

/**
 * Validates Belgian (4 digits) or Dutch (4 digits + 2 letters) postcode.
 */
export function validatePostcode(postcode: string | null | undefined): string | null {
  if (!postcode || postcode.trim() === "") return "Postcode is verplicht";

  const trimmed = postcode.trim().toUpperCase().replace(/\s/g, "");

  // Belgian: exactly 4 digits (1000-9999)
  if (/^\d{4}$/.test(trimmed)) {
    const num = parseInt(trimmed);
    if (num >= 1000 && num <= 9999) return null;
    return "Ongeldige Belgische postcode (1000-9999)";
  }

  // Dutch: 4 digits + 2 letters (1000AA-9999ZZ)
  if (/^\d{4}[A-Z]{2}$/.test(trimmed)) {
    const num = parseInt(trimmed.slice(0, 4));
    if (num >= 1000 && num <= 9999) return null;
    return "Ongeldige Nederlandse postcode";
  }

  return "Ongeldige postcode: gebruik BE (1234) of NL (1234AB) formaat";
}

/**
 * Validates all lead fields. Returns array of errors (empty = valid).
 */
export function validateLead(lead: {
  phone?: string | null;
  email?: string | null;
  postcode?: string | null;
}): ValidationError[] {
  const errors: ValidationError[] = [];

  const phoneError = validatePhone(lead.phone);
  if (phoneError) errors.push({ field: "phone", message: phoneError });

  const emailError = validateEmail(lead.email);
  if (emailError) errors.push({ field: "email", message: emailError });

  const postcodeError = validatePostcode(lead.postcode);
  if (postcodeError) errors.push({ field: "postcode", message: postcodeError });

  return errors;
}
