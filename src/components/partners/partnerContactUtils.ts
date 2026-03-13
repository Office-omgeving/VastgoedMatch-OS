import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export const partnerContactSchema = z.object({
  name: z.string().trim().max(200),
  email: z.union([z.literal(""), z.string().trim().email("Ongeldig emailadres").max(255)]),
  phone: z.string().trim().max(50),
});

export type PartnerContactFormValues = z.infer<typeof partnerContactSchema>;

export type PartnerWithContacts = Tables<"partners"> & {
  partner_contacts?: Tables<"partner_contacts">[] | null;
};

export const emptyPartnerContact = (): PartnerContactFormValues => ({
  name: "",
  email: "",
  phone: "",
});

export function hasPartnerContactValues(contact: PartnerContactFormValues) {
  return Boolean(contact.name.trim() || contact.email.trim() || contact.phone.trim());
}

export function normalizePartnerContacts(contacts: PartnerContactFormValues[]) {
  return contacts
    .map((contact) => ({
      name: contact.name.trim(),
      email: contact.email.trim(),
      phone: contact.phone.trim(),
    }))
    .filter(hasPartnerContactValues);
}

export function getPrimaryPartnerContact(contacts: PartnerContactFormValues[]) {
  return normalizePartnerContacts(contacts)[0] ?? null;
}

export function buildPartnerFormContacts(partner?: Partial<PartnerWithContacts> | null): PartnerContactFormValues[] {
  const contacts = [...(partner?.partner_contacts ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((contact) => ({
      name: contact.name ?? "",
      email: contact.email ?? "",
      phone: contact.phone ?? "",
    }));

  if (contacts.length > 0) {
    return contacts;
  }

  const legacyContact = {
    name: partner?.contact_name ?? "",
    email: partner?.contact_email ?? "",
    phone: partner?.contact_phone ?? "",
  };

  return hasPartnerContactValues(legacyContact) ? [legacyContact] : [emptyPartnerContact()];
}

export function isPartnerContactsFeatureMissing(error: { code?: string; message?: string; details?: string | null } | null | undefined) {
  if (!error) return false;

  const haystack = `${error.code ?? ""} ${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return (
    haystack.includes("replace_partner_contacts") ||
    haystack.includes("partner_contacts") ||
    haystack.includes("schema cache") ||
    haystack.includes("could not find the function") ||
    haystack.includes("could not find a relationship") ||
    haystack.includes("does not exist")
  );
}

export async function replacePartnerContacts(partnerId: string, contacts: PartnerContactFormValues[]) {
  const normalizedContacts = normalizePartnerContacts(contacts);
  const { error } = await supabase.rpc("replace_partner_contacts", {
    _partner_id: partnerId,
    _contacts: normalizedContacts,
  });

  if (error && !isPartnerContactsFeatureMissing(error)) {
    throw error;
  }
}
