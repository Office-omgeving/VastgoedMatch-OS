import { z } from "zod";
import { partnerContactSchema } from "./partnerContactUtils";

export const partnerFormSchema = z.object({
  name: z.string().trim().min(1, "Naam is verplicht").max(200),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  contacts: z.array(partnerContactSchema).min(1),
});

export type PartnerFormValues = z.infer<typeof partnerFormSchema>;
